import fs from 'node:fs';
import path from 'node:path';
import type { DependencyNode, ScanSnapshot, SeverityLevel, Vulnerability } from '../src/shared/types.ts';
import {
  buildEdgesAndSummary,
  calculateRiskScore,
  classifyLicense,
  computeOutdatedKind,
  determineSuggestedFix,
  highestSeverity,
} from '../src/shared/risk.ts';
import { parseProjectFiles } from '../src/shared/parser.ts';
import { redisGetJson, redisSetJson } from './storage/upstash.ts';

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'widway_registry_cache.json');
const NPM_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const OSV_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_NPM_CONCURRENCY = 4;
const OSV_BATCH_SIZE = 500;
const MAX_SCANNED_PACKAGES = 250; // Keeps live scans respectful of rate limits & responsive

const memCache = new Map<string, CacheEntry<unknown>>();
let cacheLoaded = false;

export const cacheStats = {
  hits: 0,
  misses: 0,
  networkRequests: 0,
  lastRateLimitAt: null as string | null,
};

function loadDiskCache() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) as Record<string, CacheEntry<unknown>>;
      const now = Date.now();
      for (const [k, v] of Object.entries(raw)) {
        if (v && typeof v.expiresAt === 'number' && v.expiresAt > now) {
          memCache.set(k, v);
        }
      }
    }
  } catch {
    // Ignore corrupt cache file
  }
}

let persistTimer: NodeJS.Timeout | null = null;
function schedulePersistCache() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      const out: Record<string, CacheEntry<unknown>> = {};
      const now = Date.now();
      for (const [k, v] of memCache.entries()) {
        if (v.expiresAt > now) out[k] = v;
      }
      fs.writeFileSync(CACHE_FILE, JSON.stringify(out), 'utf8');
    } catch {
      // Non-fatal
    }
  }, 500);
}

function getCached<T>(key: string): T | null {
  loadDiskCache();
  const entry = memCache.get(key) as CacheEntry<T> | undefined;
  if (!entry) {
    cacheStats.misses++;
    return null;
  }
  if (entry.expiresAt <= Date.now()) {
    memCache.delete(key);
    cacheStats.misses++;
    return null;
  }
  cacheStats.hits++;
  return entry.value;
}

function setCached<T>(key: string, value: T, ttlMs: number) {
  loadDiskCache();
  memCache.set(key, { expiresAt: Date.now() + ttlMs, value });
  schedulePersistCache();
}

export function getCacheHealth() {
  loadDiskCache();
  return {
    entries: memCache.size,
    hits: cacheStats.hits,
    misses: cacheStats.misses,
    networkRequests: cacheStats.networkRequests,
    npmTtlHours: NPM_TTL_MS / 3600000,
    osvTtlHours: OSV_TTL_MS / 3600000,
    lastRateLimitAt: cacheStats.lastRateLimitAt,
  };
}

async function fetchWithRetry(url: string, init: RequestInit, retries = 2, timeoutMs = 8000): Promise<Response> {
  let attempt = 0;
  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      cacheStats.networkRequests++;
      const res = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timer);
      if (res.status === 429) {
        cacheStats.lastRateLimitAt = new Date().toISOString();
      }
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        attempt++;
        const retryAfter = Number(res.headers.get('retry-after')) || 0;
        const delayMs = retryAfter > 0 ? Math.min(retryAfter * 1000, 3000) : 250 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      if (attempt < retries) {
        attempt++;
        await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt)));
        continue;
      }
      throw err;
    }
  }
}

interface NpmMeta {
  latestVersion: string | null;
  deprecated: string | null;
  license: string;
  description: string;
  homepage: string | null;
}

async function getCachedAsync<T>(key: string): Promise<T | null> {
  loadDiskCache();
  const entry = memCache.get(key) as CacheEntry<T> | undefined;
  if (entry) {
    if (entry.expiresAt > Date.now()) {
      cacheStats.hits++;
      return entry.value;
    }
    memCache.delete(key);
  }
  try {
    const remote = await redisGetJson<T>(`nw:rcache:${key}`);
    if (remote !== null) {
      memCache.set(key, { expiresAt: Date.now() + 60 * 60 * 1000, value: remote });
      cacheStats.hits++;
      return remote;
    }
  } catch {
    // Non-fatal L2 cache miss
  }
  cacheStats.misses++;
  return null;
}

function setCachedAsync<T>(key: string, value: T, ttlMs: number) {
  setCached(key, value, ttlMs);
  void redisSetJson(`nw:rcache:${key}`, value, Math.max(60, Math.floor(ttlMs / 1000))).catch(() => {});
}

async function fetchNpmMeta(name: string, version: string): Promise<{ meta: NpmMeta; fromCache: boolean; ok: boolean }> {
  const key = `npm:${name}@${version}`;
  const cached = await getCachedAsync<NpmMeta>(key);
  if (cached) {
    return { meta: cached, fromCache: true, ok: true };
  }

  const encodedName = name.startsWith('@')
    ? `@${encodeURIComponent(name.slice(1).split('/')[0])}%2F${encodeURIComponent(name.slice(1).split('/')[1] || '')}`
    : encodeURIComponent(name);

  try {
    // Use abbreviated install metadata header to minimize bandwidth and respect registry limits
    const [abbrRes, verRes] = await Promise.all([
      fetchWithRetry(`https://registry.npmjs.org/${encodedName}`, {
        headers: {
          Accept: 'application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8',
          'User-Agent': 'wid-way-dependency-studio/1.0',
        },
      }),
      fetchWithRetry(`https://registry.npmjs.org/${encodedName}/${encodeURIComponent(version)}`, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'wid-way-dependency-studio/1.0',
        },
      }).catch(() => null),
    ]);

    let latestVersion: string | null = null;
    let deprecated: string | null = null;
    let license = 'UNKNOWN';
    let description = '';
    let homepage: string | null = null;

    if (abbrRes.ok) {
      const abbr = (await abbrRes.json()) as {
        'dist-tags'?: Record<string, string>;
        versions?: Record<string, { deprecated?: string }>;
      };
      latestVersion = abbr['dist-tags']?.latest || null;
      const verInfo = abbr.versions?.[version];
      if (verInfo?.deprecated) deprecated = String(verInfo.deprecated);
    }

    if (verRes && verRes.ok) {
      const vj = (await verRes.json()) as {
        license?: string | { type?: string };
        description?: string;
        homepage?: string;
        deprecated?: string;
      };
      if (typeof vj.license === 'string') license = vj.license;
      else if (vj.license && typeof vj.license.type === 'string') license = vj.license.type;
      if (typeof vj.description === 'string') description = vj.description.slice(0, 320);
      if (typeof vj.homepage === 'string' && /^https?:\/\//i.test(vj.homepage)) homepage = vj.homepage;
      if (!deprecated && typeof vj.deprecated === 'string') deprecated = vj.deprecated;
    }

    const meta: NpmMeta = { latestVersion, deprecated, license, description, homepage };
    setCachedAsync(key, meta, NPM_TTL_MS);
    return { meta, fromCache: false, ok: abbrRes.ok || Boolean(verRes?.ok) };
  } catch {
    return {
      meta: {
        latestVersion: null,
        deprecated: null,
        license: 'UNKNOWN',
        description: '',
        homepage: null,
      },
      fromCache: false,
      ok: false,
    };
  }
}

/**
 * Computes the FIRST CVSS v3.0 / v3.1 Base Score from a vector string.
 * Returns null if the string is not a supported CVSS v3 vector.
 */
export function parseCvssV3Score(raw: string): number | null {
  const trimmed = raw.trim();
  const numeric = Number(trimmed);
  if (trimmed !== '' && Number.isFinite(numeric) && numeric >= 0 && numeric <= 10) {
    return Math.round(numeric * 10) / 10;
  }
  if (!/^CVSS:3\.[01]\//i.test(trimmed)) return null;

  const metrics: Record<string, string> = {};
  for (const part of trimmed.split('/').slice(1)) {
    const [k, v] = part.split(':');
    if (k && v) metrics[k.toUpperCase()] = v.toUpperCase();
  }

  const avMap: Record<string, number> = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 };
  const acMap: Record<string, number> = { L: 0.77, H: 0.44 };
  const uiMap: Record<string, number> = { N: 0.85, R: 0.62 };
  const ciaMap: Record<string, number> = { N: 0, L: 0.22, H: 0.56 };

  const av = avMap[metrics.AV];
  const ac = acMap[metrics.AC];
  const scope = metrics.S;
  const ui = uiMap[metrics.UI];
  const c = ciaMap[metrics.C];
  const i = ciaMap[metrics.I];
  const a = ciaMap[metrics.A];
  const prMap: Record<string, number> =
    scope === 'C'
      ? { N: 0.85, L: 0.68, H: 0.5 }
      : { N: 0.85, L: 0.62, H: 0.27 };
  const pr = prMap[metrics.PR];

  if (
    av === undefined ||
    ac === undefined ||
    pr === undefined ||
    ui === undefined ||
    (scope !== 'U' && scope !== 'C') ||
    c === undefined ||
    i === undefined ||
    a === undefined
  ) {
    return null;
  }

  const iss = 1 - (1 - c) * (1 - i) * (1 - a);
  if (iss <= 0) return 0;

  const impact =
    scope === 'U'
      ? 6.42 * iss
      : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);
  if (impact <= 0) return 0;

  const exploitability = 8.22 * av * ac * pr * ui;
  const rawScore =
    scope === 'U'
      ? Math.min(impact + exploitability, 10)
      : Math.min(1.08 * (impact + exploitability), 10);

  // FIRST CVSS v3.1 Roundup function
  const intInput = Math.round(rawScore * 100000);
  return intInput % 10000 === 0 ? intInput / 100000 : (Math.floor(intInput / 10000) + 1) / 10;
}

export function mapOsvSeverity(vuln: Record<string, unknown>): { severity: SeverityLevel; cvssScore: number | null; cvssVector: string | null } {
  const dbSpec = vuln.database_specific as { severity?: string } | undefined;
  const sevArr = Array.isArray(vuln.severity) ? (vuln.severity as Array<{ type?: string; score?: string }>) : [];
  let cvssScore: number | null = null;
  let cvssVector: string | null = null;

  for (const s of sevArr) {
    if (s.type === 'CVSS_V3' && typeof s.score === 'string') {
      cvssVector = s.score;
      const parsed = parseCvssV3Score(s.score);
      if (parsed !== null) {
        cvssScore = parsed;
      }
    }
  }

  const label = String(dbSpec?.severity || '').toUpperCase();
  if (label === 'CRITICAL') return { severity: 'CRITICAL', cvssScore: cvssScore ?? 9.2, cvssVector };
  if (label === 'HIGH') return { severity: 'HIGH', cvssScore: cvssScore ?? 7.5, cvssVector };
  if (label === 'MODERATE' || label === 'MEDIUM') return { severity: 'MODERATE', cvssScore: cvssScore ?? 5.5, cvssVector };
  if (label === 'LOW') return { severity: 'LOW', cvssScore: cvssScore ?? 3.1, cvssVector };

  if (cvssScore !== null) {
    if (cvssScore >= 9.0) return { severity: 'CRITICAL', cvssScore, cvssVector };
    if (cvssScore >= 7.0) return { severity: 'HIGH', cvssScore, cvssVector };
    if (cvssScore >= 4.0) return { severity: 'MODERATE', cvssScore, cvssVector };
    return { severity: 'LOW', cvssScore, cvssVector };
  }

  return { severity: 'MODERATE', cvssScore: null, cvssVector };
}

function extractAffectedAndFix(vuln: Record<string, unknown>, pkgName: string): { affectedRange: string; fixedVersion: string | null } {
  const affectedList = Array.isArray(vuln.affected) ? (vuln.affected as Array<Record<string, unknown>>) : [];
  for (const aff of affectedList) {
    const pkg = aff.package as { name?: string; ecosystem?: string } | undefined;
    if (pkg?.name && pkg.name !== pkgName) continue;
    const ranges = Array.isArray(aff.ranges) ? (aff.ranges as Array<{ type?: string; events?: Array<Record<string, string>> }>) : [];
    for (const range of ranges) {
      const events = Array.isArray(range.events) ? range.events : [];
      const intro = events.find((e) => e.introduced)?.introduced || '0';
      const fixed = events.find((e) => e.fixed)?.fixed || null;
      return {
        affectedRange: fixed ? `>=${intro} <${fixed}` : `>=${intro}`,
        fixedVersion: fixed,
      };
    }
  }
  return { affectedRange: 'Affected version matched', fixedVersion: null };
}

async function fetchOsvVulnDetail(id: string): Promise<Record<string, unknown> | null> {
  const key = `osv:vuln:${id}`;
  const cached = await getCachedAsync<Record<string, unknown>>(key);
  if (cached) return cached;
  try {
    const res = await fetchWithRetry(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'wid-way-dependency-studio/1.0' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    setCachedAsync(key, data, OSV_TTL_MS);
    return data;
  } catch {
    return null;
  }
}

async function queryOsvBatch(
  packages: Array<{ id: string; name: string; version: string }>
): Promise<{ vulnsByPkgId: Map<string, Vulnerability[]>; ok: boolean; cacheHits: number }> {
  const vulnsByPkgId = new Map<string, Vulnerability[]>();
  const toQuery: Array<{ id: string; name: string; version: string }> = [];
  let localCacheHits = 0;

  await runPool(packages, 12, async (pkg) => {
    const cached = await getCachedAsync<Vulnerability[]>(`osv:pkg:${pkg.id}`);
    if (cached) {
      vulnsByPkgId.set(pkg.id, cached);
      localCacheHits++;
    } else {
      toQuery.push(pkg);
    }
  });

  let anyNetworkOk = toQuery.length === 0;
  for (let i = 0; i < toQuery.length; i += OSV_BATCH_SIZE) {
    const chunk = toQuery.slice(i, i + OSV_BATCH_SIZE);
    try {
      const res = await fetchWithRetry(
        'https://api.osv.dev/v1/querybatch',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'wid-way-dependency-studio/1.0',
          },
          body: JSON.stringify({
            queries: chunk.map((p) => ({
              package: { name: p.name, ecosystem: 'npm' },
              version: p.version,
            })),
          }),
        },
        2,
        10000
      );

      if (!res.ok) continue;
      anyNetworkOk = true;
      const payload = (await res.json()) as {
        results?: Array<{ vulns?: Array<{ id: string; modified?: string }> }>;
      };
      const results = payload.results || [];

      // Deduplicate advisory IDs across packages and hydrate concurrently
      const uniqueVulnIds = Array.from(
        new Set(
          chunk.flatMap((_, j) => (results[j]?.vulns || []).slice(0, 5).map((h) => h.id))
        )
      );
      const detailById = new Map<string, Record<string, unknown>>();
      await runPool(uniqueVulnIds, 6, async (id) => {
        const detail = await fetchOsvVulnDetail(id);
        if (detail) detailById.set(id, detail);
      });

      for (let j = 0; j < chunk.length; j++) {
        const pkg = chunk[j];
        const hits = results[j]?.vulns || [];
        const hydrated: Vulnerability[] = [];

        for (const h of hits.slice(0, 5)) {
          const detail = detailById.get(h.id);
          if (!detail) continue;
          const { severity, cvssScore, cvssVector } = mapOsvSeverity(detail);
          const { affectedRange, fixedVersion } = extractAffectedAndFix(detail, pkg.name);
          const refs = Array.isArray(detail.references) ? (detail.references as Array<{ url?: string }>) : [];
          const refUrl = refs.find((r) => typeof r.url === 'string' && /^https?:\/\//i.test(r.url))?.url || `https://osv.dev/vulnerability/${encodeURIComponent(h.id)}`;

          hydrated.push({
            id: h.id,
            aliases: Array.isArray(detail.aliases) ? detail.aliases.map(String) : [],
            summary: typeof detail.summary === 'string' ? detail.summary.slice(0, 280) : `Advisory ${h.id} affects ${pkg.name}@${pkg.version}`,
            details: typeof detail.details === 'string' ? detail.details.slice(0, 1200) : '',
            severity,
            cvssScore,
            cvssVector,
            affectedRange,
            fixedVersion,
            publishedAt: typeof detail.published === 'string' ? detail.published.slice(0, 10) : null,
            modifiedAt: typeof detail.modified === 'string' ? detail.modified.slice(0, 10) : (h.modified?.slice(0, 10) || null),
            referenceUrl: refUrl,
            source: 'OSV',
          });
        }

        setCachedAsync(`osv:pkg:${pkg.id}`, hydrated, OSV_TTL_MS);
        vulnsByPkgId.set(pkg.id, hydrated);
      }
    } catch {
      // Mark empty on failed chunk without aborting entire scan
    }
  }

  return { vulnsByPkgId, ok: anyNetworkOk, cacheHits: localCacheHits };
}

async function runPool<T, R>(items: T[], concurrency: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const myIdx = idx++;
      results[myIdx] = await worker(items[myIdx]);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function runLiveDependencyScan(input: {
  packageJsonText: string;
  lockfileText?: string | null;
  lockfileName?: string | null;
  label?: string;
  sourceType: ScanSnapshot['sourceType'];
  sourceRef: string;
}): Promise<ScanSnapshot> {
  const start = Date.now();
  const netBefore = cacheStats.networkRequests;
  const parsed = parseProjectFiles(input.packageJsonText, input.lockfileText, input.lockfileName);
  const warnings = [...parsed.warnings];

  let scanPackages = parsed.packages;
  if (scanPackages.length > MAX_SCANNED_PACKAGES) {
    warnings.push(
      `Lockfile contains ${scanPackages.length} packages; scanning the first ${MAX_SCANNED_PACKAGES} (prioritizing direct dependencies) to respect registry rate limits.`
    );
    scanPackages = [
      ...scanPackages.filter((p) => p.direct),
      ...scanPackages.filter((p) => !p.direct),
    ].slice(0, MAX_SCANNED_PACKAGES);
  }

  const [osvResult, npmResults] = await Promise.all([
    queryOsvBatch(scanPackages),
    runPool(scanPackages, MAX_NPM_CONCURRENCY, (p) => fetchNpmMeta(p.name, p.version)),
  ]);

  let npmOkCount = 0;
  let totalCacheHits = osvResult.cacheHits;

  const nodes: DependencyNode[] = scanPackages.map((pkg, idx) => {
    const npmEntry = npmResults[idx];
    if (npmEntry.ok) npmOkCount++;
    if (npmEntry.fromCache) totalCacheHits++;

    const vulns = osvResult.vulnsByPkgId.get(pkg.id) || [];
    const sev = highestSeverity(vulns);
    const latestVersion = npmEntry.meta.latestVersion;
    const outdatedKind = computeOutdatedKind(pkg.version, latestVersion);
    const rawLicense = npmEntry.meta.license !== 'UNKNOWN' ? npmEntry.meta.license : (pkg.license || 'UNKNOWN');
    const licenseCategory = classifyLicense(rawLicense);
    const { suggestedFixVersion, fixType } = determineSuggestedFix(pkg.version, latestVersion, vulns, pkg.direct);
    const risk = calculateRiskScore({
      vulnerabilities: vulns,
      direct: pkg.direct,
      depth: pkg.depth,
      scope: pkg.scope,
      outdatedKind,
      deprecated: npmEntry.meta.deprecated,
      licenseCategory,
      suggestedFixVersion,
      fixType,
    });

    return {
      id: pkg.id,
      name: pkg.name,
      version: pkg.version,
      requestedRange: pkg.requestedRange,
      scope: pkg.scope,
      direct: pkg.direct,
      depth: pkg.depth,
      paths: pkg.paths,
      dependencies: pkg.dependencies,
      dependents: pkg.dependents,
      latestVersion,
      outdatedKind,
      deprecated: npmEntry.meta.deprecated,
      license: rawLicense,
      licenseCategory,
      description: npmEntry.meta.description || 'No description returned from npm registry.',
      homepage: npmEntry.meta.homepage || `https://www.npmjs.com/package/${encodeURIComponent(pkg.name)}`,
      vulnerabilities: vulns,
      highestSeverity: sev,
      suggestedFixVersion,
      fixType,
      risk,
    };
  });

  if (!osvResult.ok) {
    warnings.push('OSV vulnerability API was unreachable from this container; dependency tree is displayed without live advisory hydration.');
  }
  if (scanPackages.length > 0 && npmOkCount === 0) {
    warnings.push('npm registry metadata was unreachable; outdated versions and license checks may be incomplete.');
  }

  const { edges, summary } = buildEdgesAndSummary(nodes);
  const netDelta = cacheStats.networkRequests - netBefore;

  return {
    id: `scan-${Date.now()}`,
    label: input.label || `${parsed.projectName} — Live Scan`,
    projectName: parsed.projectName,
    projectVersion: parsed.projectVersion,
    lockfileFormat: parsed.lockfileFormat,
    sourceType: input.sourceType,
    sourceRef: input.sourceRef,
    dataSource: osvResult.ok && npmOkCount > 0 ? 'live-npm-osv' : 'partial-cache',
    scannedAt: new Date().toISOString(),
    scanDurationMs: Date.now() - start,
    cacheHits: totalCacheHits,
    networkRequests: netDelta,
    warnings,
    nodes,
    edges,
    summary,
  };
}
