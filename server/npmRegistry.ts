import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import semver from 'semver';
import { isNeonConfigured, isSelfHostMode } from './config.ts';
import {
  neonCountRegistryPackagesByOwner,
  neonDeleteRegistryPackage,
  neonGetRegistryPackage,
  neonGetRegistryTarball,
  neonListRegistryPackages,
  neonUpsertRegistryPackageAndTarball,
  type NeonRegistryPackageRow,
} from './storage/neon.ts';
import { buildPackageTarball } from './tarball.ts';

const REGISTRY_DIR = path.resolve(process.cwd(), '.cache');
const TARBALL_DIR = path.join(REGISTRY_DIR, 'registry-tarballs');
const REGISTRY_INDEX_FILE = path.join(REGISTRY_DIR, 'widway_npm_registry.json');
const MAX_TARBALL_BYTES = 3 * 1024 * 1024; // 3 MB safety limit (fits Vercel 4.5 MB JSON body cap)
export const BUILTIN_PKG_NAME = 'next-depwatcher';
export const DEPRECATED_LEGACY_PKG_NAME = '@wideway-studio/next-watch';
export const DEPRECATED_LEGACY_LAST_VERSION = '1.1.0';
export const DEPRECATION_MESSAGE =
  'Deprecated: @wideway-studio/next-watch has moved to unscoped next-depwatcher (v2.0.0). Run: npm uninstall @wideway-studio/next-watch && npm install -D next-depwatcher';

function useNeonRegistry(): boolean {
  return !isSelfHostMode() && isNeonConfigured();
}

function rowToStoredPackage(row: NeonRegistryPackageRow): StoredRegistryPackage {
  return {
    name: row.name,
    ownerId: row.ownerId,
    ownerLabel: row.ownerLabel,
    source: 'published',
    description: row.description,
    license: row.license,
    keywords: row.keywords,
    readme: row.readme,
    distTags: row.distTags,
    versions: row.versions as unknown as Record<string, StoredVersionMeta>,
    time: row.time,
  };
}

const PACKAGE_NAME_RE = /^(?:@[a-z0-9][a-z0-9._-]{0,63}\/)?[a-z0-9][a-z0-9._-]{0,127}$/;

export interface StoredVersionMeta {
  name: string;
  version: string;
  description: string;
  license: string;
  type?: string;
  main?: string;
  types?: string;
  exports?: unknown;
  bin?: Record<string, string>;
  keywords?: string[];
  engines?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
  publishedAt: string;
  shasum: string;
  integrity: string;
  size: number;
  tarballFileId: string | null; // null means built dynamically (built-in package)
  filename: string;
  deprecated?: string;
}

export interface StoredRegistryPackage {
  name: string;
  ownerId: string;
  ownerLabel: string;
  source: 'builtin' | 'published';
  description: string;
  license: string;
  keywords: string[];
  readme: string;
  distTags: Record<string, string>;
  versions: Record<string, StoredVersionMeta>;
  time: Record<string, string>;
  deprecated?: string;
  replacedBy?: string;
}

interface RegistryStore {
  packages: Record<string, StoredRegistryPackage>;
}

export function validatePackageName(name: string): { valid: boolean; normalized: string; error?: string } {
  if (typeof name !== 'string') return { valid: false, normalized: '', error: 'Package name is required.' };
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 214) {
    return { valid: false, normalized: '', error: 'Package name must be 1–214 characters.' };
  }
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('\0')) {
    return { valid: false, normalized: '', error: 'Package name contains illegal path characters.' };
  }
  if (!PACKAGE_NAME_RE.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: 'Package name must be lowercase npm format (e.g. my-pkg or @scope/my-pkg).',
    };
  }
  return { valid: true, normalized: trimmed };
}

export function sanitizeTarballFilename(pkgName: string, version: string): string {
  const shortName = pkgName.startsWith('@') ? pkgName.split('/')[1] || pkgName : pkgName;
  const safeShort = shortName.replace(/[^a-z0-9._-]/gi, '');
  const safeVer = version.replace(/[^a-z0-9._+-]/gi, '');
  return `${safeShort}-${safeVer}.tgz`;
}

export function computeTarballFileId(pkgName: string, version: string): string {
  const hash = crypto.createHash('sha256').update(`${pkgName}@${version}`).digest('hex').slice(0, 24);
  return `${hash}.tgz`;
}

export function isValidRegistryTarballPath(baseDir: string, fileId: string): string | null {
  if (!/^[a-f0-9]{24}\.tgz$/i.test(fileId)) return null;
  const resolved = path.resolve(baseDir, fileId);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

export function buildTarballDownloadUrl(origin: string, pkgName: string, filename: string): string {
  const cleanOrigin = origin.replace(/\/$/, '');
  return `${cleanOrigin}/registry/${pkgName}/-/${filename}`;
}

function getBuiltinPublishedIso(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'packages/wid-way-next-watch/package.json');
    return fs.statSync(pkgPath).mtime.toISOString();
  } catch {
    return '2026-01-01T00:00:00.000Z';
  }
}

export function getBuiltinPackageRecord(): StoredRegistryPackage {
  const tb = buildPackageTarball();
  const nowIso = getBuiltinPublishedIso();
  const filename = sanitizeTarballFilename(BUILTIN_PKG_NAME, tb.version);
  return {
    name: BUILTIN_PKG_NAME,
    ownerId: 'system-next-depwatcher',
    ownerLabel: 'Hxrshrathore',
    source: 'builtin',
    description: 'Zero-script Next.js & npm hidden dependency watcher by Hxrshrathore.',
    license: 'MIT',
    keywords: ['nextjs', 'npm', 'security', 'dependencies', 'osv', 'hidden-deps', 'next-depwatcher'],
    readme:
      '# next-depwatcher\n\nZero-script Next.js & npm hidden dependency watcher maintained by Hxrshrathore (https://github.com/Hxrshrathore).\n\nInstall via `npm install -D next-depwatcher` or download directly from this registry.\n',
    distTags: { latest: tb.version },
    time: { created: nowIso, modified: nowIso, [tb.version]: nowIso },
    versions: {
      [tb.version]: {
        name: BUILTIN_PKG_NAME,
        version: tb.version,
        description: 'Zero-script Next.js & npm hidden dependency watcher by Hxrshrathore.',
        license: 'MIT',
        type: 'module',
        main: './index.mjs',
        types: './index.d.ts',
        bin: {
          'next-depwatcher': 'bin/widway.mjs',
          'next-watch': 'bin/widway.mjs',
          widway: 'bin/widway.mjs',
          'wid-way-watch': 'bin/widway.mjs',
        },
        keywords: ['nextjs', 'npm', 'security', 'dependencies', 'osv', 'hidden-deps', 'next-depwatcher'],
        engines: { node: '>=18' },
        publishedAt: nowIso,
        shasum: tb.shasum,
        integrity: tb.integrity,
        size: tb.size,
        tarballFileId: null,
        filename,
      },
    },
  };
}

export function getDeprecatedLegacyPackageRecord(): StoredRegistryPackage {
  const tb = buildPackageTarball();
  const nowIso = getBuiltinPublishedIso();
  const filename = sanitizeTarballFilename(DEPRECATED_LEGACY_PKG_NAME, DEPRECATED_LEGACY_LAST_VERSION);
  return {
    name: DEPRECATED_LEGACY_PKG_NAME,
    ownerId: 'system-next-depwatcher',
    ownerLabel: 'Hxrshrathore',
    source: 'builtin',
    description: `[DEPRECATED] Moved to unscoped ${BUILTIN_PKG_NAME} (v${tb.version}).`,
    license: 'MIT',
    keywords: ['deprecated', 'moved', BUILTIN_PKG_NAME, 'nextjs', 'npm'],
    readme:
      `# ${DEPRECATED_LEGACY_PKG_NAME} (Deprecated)\n\n` +
      `This scoped package has moved to unscoped **\`${BUILTIN_PKG_NAME}\`** (v2.0.0+) maintained by **Hxrshrathore**.\n\n` +
      '## Migrate Now\n\n```bash\n' +
      `npm uninstall ${DEPRECATED_LEGACY_PKG_NAME}\n` +
      `npm install --save-dev ${BUILTIN_PKG_NAME}\n` +
      '```\n\n' +
      'Replace `withWidway` with `withNextDepWatcher` imported from `next-depwatcher` (the old export remains as a deprecated alias in v2).\n',
    distTags: { latest: DEPRECATED_LEGACY_LAST_VERSION },
    time: { created: '2026-12-23T00:00:00.000Z', modified: nowIso, [DEPRECATED_LEGACY_LAST_VERSION]: nowIso },
    deprecated: DEPRECATION_MESSAGE,
    replacedBy: BUILTIN_PKG_NAME,
    versions: {
      [DEPRECATED_LEGACY_LAST_VERSION]: {
        name: DEPRECATED_LEGACY_PKG_NAME,
        version: DEPRECATED_LEGACY_LAST_VERSION,
        description: `[DEPRECATED] Moved to unscoped ${BUILTIN_PKG_NAME} (v${tb.version}).`,
        license: 'MIT',
        type: 'module',
        main: './index.mjs',
        types: './index.d.ts',
        bin: {
          'next-depwatcher': 'bin/widway.mjs',
          'next-watch': 'bin/widway.mjs',
          widway: 'bin/widway.mjs',
          'wid-way-watch': 'bin/widway.mjs',
        },
        keywords: ['deprecated', 'moved', BUILTIN_PKG_NAME],
        engines: { node: '>=18' },
        publishedAt: nowIso,
        shasum: tb.shasum,
        integrity: tb.integrity,
        size: tb.size,
        tarballFileId: null,
        filename,
        deprecated: DEPRECATION_MESSAGE,
      },
    },
  };
}

let loaded = false;
let registryStore: RegistryStore = { packages: {} };

function loadStore(): RegistryStore {
  if (loaded) return registryStore;
  loaded = true;
  try {
    if (fs.existsSync(REGISTRY_INDEX_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(REGISTRY_INDEX_FILE, 'utf8')) as Partial<RegistryStore>;
      if (parsed.packages && typeof parsed.packages === 'object') {
        registryStore = { packages: parsed.packages };
      }
    }
  } catch {
    registryStore = { packages: {} };
  }
  return registryStore;
}

function persistStore() {
  try {
    fs.mkdirSync(REGISTRY_DIR, { recursive: true });
    fs.writeFileSync(REGISTRY_INDEX_FILE, JSON.stringify(registryStore, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only runtimes
  }
}

export function getAllPackages(): StoredRegistryPackage[] {
  const store = loadStore();
  const builtin = getBuiltinPackageRecord();
  const map = new Map<string, StoredRegistryPackage>();
  map.set(builtin.name, builtin);
  for (const [name, pkg] of Object.entries(store.packages)) {
    if (name !== builtin.name) map.set(name, pkg);
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.source !== b.source) return a.source === 'builtin' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function getPackageRecord(pkgName: string): StoredRegistryPackage | null {
  const check = validatePackageName(pkgName);
  if (!check.valid) return null;
  if (check.normalized === BUILTIN_PKG_NAME) return getBuiltinPackageRecord();
  if (check.normalized === DEPRECATED_LEGACY_PKG_NAME) return getDeprecatedLegacyPackageRecord();
  const store = loadStore();
  return store.packages[check.normalized] || null;
}

export function countPublishedByOwner(ownerId: string): number {
  const store = loadStore();
  return Object.values(store.packages).filter((p) => p.ownerId === ownerId).length;
}

export function buildRegistryPackument(pkg: StoredRegistryPackage, origin: string) {
  const versionsOut: Record<string, unknown> = {};
  for (const [ver, meta] of Object.entries(pkg.versions)) {
    const tarballUrl = buildTarballDownloadUrl(origin, pkg.name, meta.filename);
    versionsOut[ver] = {
      name: meta.name,
      version: meta.version,
      description: meta.description,
      license: meta.license,
      ...(meta.type ? { type: meta.type } : {}),
      ...(meta.main ? { main: meta.main } : {}),
      ...(meta.types ? { types: meta.types } : {}),
      ...(meta.exports ? { exports: meta.exports } : {}),
      ...(meta.bin ? { bin: meta.bin } : {}),
      ...(meta.keywords ? { keywords: meta.keywords } : {}),
      ...(meta.engines ? { engines: meta.engines } : {}),
      ...(meta.dependencies ? { dependencies: meta.dependencies } : {}),
      ...(meta.devDependencies ? { devDependencies: meta.devDependencies } : {}),
      ...(meta.peerDependencies ? { peerDependencies: meta.peerDependencies } : {}),
      ...(meta.scripts ? { scripts: meta.scripts } : {}),
      ...(meta.deprecated ? { deprecated: meta.deprecated } : {}),
      dist: {
        shasum: meta.shasum,
        integrity: meta.integrity,
        tarball: tarballUrl,
        fileCount: pkg.source === 'builtin' ? buildPackageTarball().files.length : undefined,
        unpackedSize: pkg.source === 'builtin' ? buildPackageTarball().size : meta.size,
      },
    };
  }

  return {
    _id: pkg.name,
    _rev: `1-${Object.keys(pkg.versions).length}`,
    name: pkg.name,
    description: pkg.description,
    'dist-tags': pkg.distTags,
    versions: versionsOut,
    time: pkg.time,
    readme: pkg.readme,
    license: pkg.license,
    keywords: pkg.keywords,
    maintainers: [{ name: pkg.ownerLabel }],
    ...(pkg.deprecated ? { deprecated: pkg.deprecated } : {}),
    ...(pkg.replacedBy ? { replacedBy: pkg.replacedBy } : {}),
  };
}

export function getPackageTarballBuffer(
  pkgName: string,
  filename: string
): {
  buffer: Buffer;
  shasum: string;
  integrity: string;
  size: number;
  downloadName: string;
  deprecated?: string;
  replacedBy?: string;
} | null {
  const pkg = getPackageRecord(pkgName);
  if (!pkg) return null;

  if (pkg.source === 'builtin') {
    const tb = buildPackageTarball();
    const isLegacyAlias = pkg.name === DEPRECATED_LEGACY_PKG_NAME;
    const expectedShort = sanitizeTarballFilename(pkg.name, tb.version);
    const expectedLegacy = `next-watch-${DEPRECATED_LEGACY_LAST_VERSION}.tgz`;
    if (
      filename !== 'latest.tgz' &&
      filename !== expectedShort &&
      filename !== expectedLegacy &&
      filename !== `next-watch-${tb.version}.tgz` &&
      filename !== `next-depwatcher-${tb.version}.tgz`
    ) {
      return null;
    }
    return {
      buffer: tb.buffer,
      shasum: tb.shasum,
      integrity: tb.integrity,
      size: tb.size,
      downloadName: isLegacyAlias ? expectedLegacy : `next-depwatcher-${tb.version}.tgz`,
      ...(pkg.deprecated ? { deprecated: pkg.deprecated } : {}),
      ...(pkg.replacedBy ? { replacedBy: pkg.replacedBy } : {}),
    };
  }

  const verMeta = Object.values(pkg.versions).find((v) => v.filename === filename);
  if (!verMeta || !verMeta.tarballFileId) return null;
  const fullPath = isValidRegistryTarballPath(TARBALL_DIR, verMeta.tarballFileId);
  if (!fullPath || !fs.existsSync(fullPath)) return null;

  const buffer = fs.readFileSync(fullPath);
  return {
    buffer,
    shasum: verMeta.shasum,
    integrity: verMeta.integrity,
    size: buffer.length,
    downloadName: verMeta.filename,
  };
}

export function searchRegistryPackages(
  packages: StoredRegistryPackage[],
  query: string,
  size = 20
): Array<{
  package: {
    name: string;
    version: string;
    description: string;
    keywords: string[];
    date: string;
    publisher: { username: string };
    license: string;
  };
  score: { final: number; detail: { quality: number; popularity: number; maintenance: number } };
  searchScore: number;
}> {
  const q = query.trim().toLowerCase();
  const limit = Math.max(1, Math.min(50, Math.floor(size) || 20));
  const matches = packages
    .map((pkg) => {
      const latest = pkg.distTags.latest || Object.keys(pkg.versions)[0] || '0.0.0';
      const haystack = `${pkg.name} ${pkg.description} ${pkg.keywords.join(' ')}`.toLowerCase();
      let score = 0.5;
      if (!q) {
        score = pkg.source === 'builtin' ? 1.0 : 0.75;
      } else if (pkg.name.toLowerCase() === q) {
        score = 1.0;
      } else if (pkg.name.toLowerCase().includes(q)) {
        score = 0.9;
      } else if (haystack.includes(q)) {
        score = 0.7;
      } else {
        return null;
      }
      return {
        package: {
          name: pkg.name,
          version: latest,
          description: pkg.description,
          keywords: pkg.keywords,
          date: pkg.time.modified || pkg.time[latest] || new Date().toISOString(),
          publisher: { username: pkg.ownerLabel },
          license: pkg.license,
        },
        score: {
          final: score,
          detail: { quality: score, popularity: pkg.source === 'builtin' ? 0.9 : 0.5, maintenance: 0.95 },
        },
        searchScore: Math.round(score * 10000),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.searchScore - a.searchScore)
    .slice(0, limit);

  return matches;
}

export interface PublishInput {
  pkgName: string;
  ownerId: string;
  ownerLabel: string;
  payload: Record<string, unknown>;
}

export type PublishResult =
  | { ok: true; name: string; version: string; shasum: string; integrity: string; size: number }
  | { ok: false; status: number; error: string };

export function publishRegistryPackage({ pkgName, ownerId, ownerLabel, payload }: PublishInput): PublishResult {
  const check = validatePackageName(pkgName);
  if (!check.valid) return { ok: false, status: 400, error: check.error || 'Invalid package name.' };
  const normalizedName = check.normalized;

  if (normalizedName === BUILTIN_PKG_NAME || normalizedName === DEPRECATED_LEGACY_PKG_NAME) {
    return {
      ok: false,
      status: 403,
      error:
        normalizedName === DEPRECATED_LEGACY_PKG_NAME
          ? `${DEPRECATED_LEGACY_PKG_NAME} is deprecated and locked. Publish updates under ${BUILTIN_PKG_NAME}.`
          : `${BUILTIN_PKG_NAME} is managed directly by the next-depwatcher server and cannot be overwritten.`,
    };
  }

  const store = loadStore();
  const existing = store.packages[normalizedName];
  if (existing && existing.ownerId !== ownerId) {
    return { ok: false, status: 403, error: 'You do not have permission to publish to this package.' };
  }

  const versionsObj = payload.versions;
  if (!versionsObj || typeof versionsObj !== 'object' || Array.isArray(versionsObj)) {
    return { ok: false, status: 400, error: 'Publish payload must include a versions map.' };
  }
  const versionKeys = Object.keys(versionsObj as Record<string, unknown>);
  if (versionKeys.length !== 1) {
    return { ok: false, status: 400, error: 'Publish exactly one version per request.' };
  }
  const version = versionKeys[0];
  if (!semver.valid(version)) {
    return { ok: false, status: 400, error: `Invalid semver version "${version}".` };
  }
  if (existing?.versions[version]) {
    return { ok: false, status: 409, error: `Version ${normalizedName}@${version} is already published.` };
  }

  const attachments = payload._attachments;
  if (!attachments || typeof attachments !== 'object' || Array.isArray(attachments)) {
    return { ok: false, status: 400, error: 'Publish payload must include base64 _attachments tarball data.' };
  }
  const attachmentEntries = Object.entries(attachments as Record<string, unknown>);
  if (attachmentEntries.length === 0) {
    return { ok: false, status: 400, error: 'Missing tarball attachment.' };
  }
  const firstAttachment = attachmentEntries[0][1] as { data?: unknown } | undefined;
  if (!firstAttachment || typeof firstAttachment.data !== 'string' || !firstAttachment.data.trim()) {
    return { ok: false, status: 400, error: 'Tarball attachment must include base64 data.' };
  }

  const tgzBuffer = Buffer.from(firstAttachment.data, 'base64');
  if (tgzBuffer.length === 0 || tgzBuffer.length > MAX_TARBALL_BYTES) {
    return { ok: false, status: 413, error: `Tarball must be between 1 byte and ${MAX_TARBALL_BYTES / (1024 * 1024)} MB.` };
  }

  const shasum = crypto.createHash('sha1').update(tgzBuffer).digest('hex');
  const sha512 = crypto.createHash('sha512').update(tgzBuffer).digest('base64');
  const integrity = `sha512-${sha512}`;
  const fileId = computeTarballFileId(normalizedName, version);
  const targetPath = isValidRegistryTarballPath(TARBALL_DIR, fileId);
  if (!targetPath) {
    return { ok: false, status: 400, error: 'Unable to derive safe storage path for tarball.' };
  }

  fs.mkdirSync(TARBALL_DIR, { recursive: true });
  fs.writeFileSync(targetPath, tgzBuffer);

  const manifest = (versionsObj as Record<string, Record<string, unknown>>)[version] || {};
  const nowIso = new Date().toISOString();
  const distTagsIn =
    payload['dist-tags'] && typeof payload['dist-tags'] === 'object'
      ? (payload['dist-tags'] as Record<string, string>)
      : {};
  const licenseRaw = manifest.license;
  const license =
    typeof licenseRaw === 'string'
      ? licenseRaw.slice(0, 64)
      : licenseRaw && typeof (licenseRaw as { type?: string }).type === 'string'
        ? String((licenseRaw as { type: string }).type).slice(0, 64)
        : 'UNLICENSED';
  const description = typeof manifest.description === 'string' ? manifest.description.slice(0, 320) : '';
  const keywords = Array.isArray(manifest.keywords)
    ? manifest.keywords.filter((k): k is string => typeof k === 'string').slice(0, 20)
    : [];

  const verMeta: StoredVersionMeta = {
    name: normalizedName,
    version,
    description,
    license,
    type: typeof manifest.type === 'string' ? manifest.type : undefined,
    main: typeof manifest.main === 'string' ? manifest.main : undefined,
    types: typeof manifest.types === 'string' ? manifest.types : undefined,
    bin: manifest.bin && typeof manifest.bin === 'object' ? (manifest.bin as Record<string, string>) : undefined,
    keywords,
    engines: manifest.engines && typeof manifest.engines === 'object' ? (manifest.engines as Record<string, string>) : undefined,
    dependencies:
      manifest.dependencies && typeof manifest.dependencies === 'object'
        ? (manifest.dependencies as Record<string, string>)
        : undefined,
    peerDependencies:
      manifest.peerDependencies && typeof manifest.peerDependencies === 'object'
        ? (manifest.peerDependencies as Record<string, string>)
        : undefined,
    publishedAt: nowIso,
    shasum,
    integrity,
    size: tgzBuffer.length,
    tarballFileId: fileId,
    filename: sanitizeTarballFilename(normalizedName, version),
  };

  const nextPkg: StoredRegistryPackage = existing
    ? {
        ...existing,
        description: description || existing.description,
        license: license || existing.license,
        keywords: keywords.length ? keywords : existing.keywords,
        readme: typeof payload.readme === 'string' ? payload.readme.slice(0, 32000) : existing.readme,
        distTags: { ...existing.distTags, ...distTagsIn, latest: distTagsIn.latest || version },
        versions: { ...existing.versions, [version]: verMeta },
        time: { ...existing.time, modified: nowIso, [version]: nowIso },
      }
    : {
        name: normalizedName,
        ownerId,
        ownerLabel,
        source: 'published',
        description,
        license,
        keywords,
        readme: typeof payload.readme === 'string' ? payload.readme.slice(0, 32000) : '',
        distTags: { latest: version, ...distTagsIn },
        versions: { [version]: verMeta },
        time: { created: nowIso, modified: nowIso, [version]: nowIso },
      };

  store.packages[normalizedName] = nextPkg;
  persistStore();

  return { ok: true, name: normalizedName, version, shasum, integrity, size: tgzBuffer.length };
}

export function deleteRegistryPackage(pkgName: string, ownerId: string): { ok: boolean; status: number; error?: string } {
  const check = validatePackageName(pkgName);
  if (!check.valid) return { ok: false, status: 400, error: check.error };
  if (check.normalized === BUILTIN_PKG_NAME || check.normalized === DEPRECATED_LEGACY_PKG_NAME) {
    return { ok: false, status: 403, error: 'Built-in or deprecated legacy package cannot be deleted.' };
  }
  const store = loadStore();
  const existing = store.packages[check.normalized];
  if (!existing) return { ok: false, status: 404, error: 'Package not found.' };
  if (existing.ownerId !== ownerId) return { ok: false, status: 403, error: 'Only the package owner can unpublish.' };

  for (const ver of Object.values(existing.versions)) {
    if (!ver.tarballFileId) continue;
    const p = isValidRegistryTarballPath(TARBALL_DIR, ver.tarballFileId);
    if (p && fs.existsSync(p)) {
      try {
        fs.unlinkSync(p);
      } catch {
        // Ignore cleanup failure
      }
    }
  }
  delete store.packages[check.normalized];
  persistStore();
  return { ok: true, status: 200 };
}

// =========================================================
// Async Cloud-Durable Registry Operations (NeonDB -> Local fallback)
// =========================================================
export async function getAllPackagesAsync(): Promise<StoredRegistryPackage[]> {
  if (!useNeonRegistry()) return getAllPackages();
  const builtin = getBuiltinPackageRecord();
  const map = new Map<string, StoredRegistryPackage>();
  map.set(builtin.name, builtin);
  try {
    const rows = await neonListRegistryPackages();
    for (const row of rows) {
      if (row.name !== builtin.name) map.set(row.name, rowToStoredPackage(row));
    }
  } catch {
    return getAllPackages();
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.source !== b.source) return a.source === 'builtin' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export async function getPackageRecordAsync(pkgName: string): Promise<StoredRegistryPackage | null> {
  const check = validatePackageName(pkgName);
  if (!check.valid) return null;
  if (check.normalized === BUILTIN_PKG_NAME) return getBuiltinPackageRecord();
  if (check.normalized === DEPRECATED_LEGACY_PKG_NAME) return getDeprecatedLegacyPackageRecord();
  if (!useNeonRegistry()) return getPackageRecord(check.normalized);
  try {
    const row = await neonGetRegistryPackage(check.normalized);
    return row ? rowToStoredPackage(row) : null;
  } catch {
    return getPackageRecord(check.normalized);
  }
}

export async function countPublishedByOwnerAsync(ownerId: string): Promise<number> {
  if (!useNeonRegistry()) return countPublishedByOwner(ownerId);
  try {
    return await neonCountRegistryPackagesByOwner(ownerId);
  } catch {
    return countPublishedByOwner(ownerId);
  }
}

export async function getPackageTarballBufferAsync(
  pkgName: string,
  filename: string
): Promise<{
  buffer: Buffer;
  shasum: string;
  integrity: string;
  size: number;
  downloadName: string;
  deprecated?: string;
  replacedBy?: string;
} | null> {
  const pkg = await getPackageRecordAsync(pkgName);
  if (!pkg) return null;
  if (pkg.source === 'builtin') return getPackageTarballBuffer(pkgName, filename);
  if (!useNeonRegistry()) return getPackageTarballBuffer(pkgName, filename);

  const verMeta = Object.values(pkg.versions).find((v) => v.filename === filename);
  if (!verMeta || !verMeta.tarballFileId) return null;
  try {
    const tb = await neonGetRegistryTarball(verMeta.tarballFileId);
    if (!tb) return null;
    return { ...tb, downloadName: verMeta.filename };
  } catch {
    return getPackageTarballBuffer(pkgName, filename);
  }
}

export async function publishRegistryPackageAsync(input: PublishInput): Promise<PublishResult> {
  if (!useNeonRegistry()) return publishRegistryPackage(input);

  const check = validatePackageName(input.pkgName);
  if (!check.valid) return { ok: false, status: 400, error: check.error || 'Invalid package name.' };
  const normalizedName = check.normalized;
  if (normalizedName === BUILTIN_PKG_NAME || normalizedName === DEPRECATED_LEGACY_PKG_NAME) {
    return {
      ok: false,
      status: 403,
      error:
        normalizedName === DEPRECATED_LEGACY_PKG_NAME
          ? `${DEPRECATED_LEGACY_PKG_NAME} is deprecated and locked. Publish updates under ${BUILTIN_PKG_NAME}.`
          : `${BUILTIN_PKG_NAME} is managed directly by the next-depwatcher server and cannot be overwritten.`,
    };
  }

  const existingRow = await neonGetRegistryPackage(normalizedName);
  const existing = existingRow ? rowToStoredPackage(existingRow) : null;
  if (existing && existing.ownerId !== input.ownerId) {
    return { ok: false, status: 403, error: 'You do not have permission to publish to this package.' };
  }

  const versionsObj = input.payload.versions;
  if (!versionsObj || typeof versionsObj !== 'object' || Array.isArray(versionsObj)) {
    return { ok: false, status: 400, error: 'Publish payload must include a versions map.' };
  }
  const versionKeys = Object.keys(versionsObj as Record<string, unknown>);
  if (versionKeys.length !== 1) {
    return { ok: false, status: 400, error: 'Publish exactly one version per request.' };
  }
  const version = versionKeys[0];
  if (!semver.valid(version)) {
    return { ok: false, status: 400, error: `Invalid semver version "${version}".` };
  }
  if (existing?.versions[version]) {
    return { ok: false, status: 409, error: `Version ${normalizedName}@${version} is already published.` };
  }

  const attachments = input.payload._attachments;
  if (!attachments || typeof attachments !== 'object' || Array.isArray(attachments)) {
    return { ok: false, status: 400, error: 'Publish payload must include base64 _attachments tarball data.' };
  }
  const attachmentEntries = Object.entries(attachments as Record<string, unknown>);
  const firstAttachment = attachmentEntries[0]?.[1] as { data?: unknown } | undefined;
  if (!firstAttachment || typeof firstAttachment.data !== 'string' || !firstAttachment.data.trim()) {
    return { ok: false, status: 400, error: 'Tarball attachment must include base64 data.' };
  }
  const tgzBuffer = Buffer.from(firstAttachment.data, 'base64');
  if (tgzBuffer.length === 0 || tgzBuffer.length > MAX_TARBALL_BYTES) {
    return { ok: false, status: 413, error: `Tarball must be between 1 byte and ${MAX_TARBALL_BYTES / (1024 * 1024)} MB.` };
  }

  const shasum = crypto.createHash('sha1').update(tgzBuffer).digest('hex');
  const integrity = `sha512-${crypto.createHash('sha512').update(tgzBuffer).digest('base64')}`;
  const fileId = computeTarballFileId(normalizedName, version);
  const manifest = (versionsObj as Record<string, Record<string, unknown>>)[version] || {};
  const nowIso = new Date().toISOString();
  const distTagsIn =
    input.payload['dist-tags'] && typeof input.payload['dist-tags'] === 'object'
      ? (input.payload['dist-tags'] as Record<string, string>)
      : {};
  const licenseRaw = manifest.license;
  const license =
    typeof licenseRaw === 'string'
      ? licenseRaw.slice(0, 64)
      : licenseRaw && typeof (licenseRaw as { type?: string }).type === 'string'
        ? String((licenseRaw as { type: string }).type).slice(0, 64)
        : 'UNLICENSED';
  const description = typeof manifest.description === 'string' ? manifest.description.slice(0, 320) : '';
  const keywords = Array.isArray(manifest.keywords)
    ? manifest.keywords.filter((k): k is string => typeof k === 'string').slice(0, 20)
    : [];

  const verMeta: StoredVersionMeta = {
    name: normalizedName,
    version,
    description,
    license,
    type: typeof manifest.type === 'string' ? manifest.type : undefined,
    main: typeof manifest.main === 'string' ? manifest.main : undefined,
    types: typeof manifest.types === 'string' ? manifest.types : undefined,
    bin: manifest.bin && typeof manifest.bin === 'object' ? (manifest.bin as Record<string, string>) : undefined,
    keywords,
    engines: manifest.engines && typeof manifest.engines === 'object' ? (manifest.engines as Record<string, string>) : undefined,
    dependencies: manifest.dependencies && typeof manifest.dependencies === 'object' ? (manifest.dependencies as Record<string, string>) : undefined,
    peerDependencies: manifest.peerDependencies && typeof manifest.peerDependencies === 'object' ? (manifest.peerDependencies as Record<string, string>) : undefined,
    publishedAt: nowIso,
    shasum,
    integrity,
    size: tgzBuffer.length,
    tarballFileId: fileId,
    filename: sanitizeTarballFilename(normalizedName, version),
  };

  const nextRow: NeonRegistryPackageRow = existing
    ? {
        name: normalizedName,
        ownerId: existing.ownerId,
        ownerLabel: existing.ownerLabel,
        description: description || existing.description,
        license: license || existing.license,
        keywords: keywords.length ? keywords : existing.keywords,
        readme: typeof input.payload.readme === 'string' ? input.payload.readme.slice(0, 32000) : existing.readme,
        distTags: { ...existing.distTags, ...distTagsIn, latest: distTagsIn.latest || version },
        versions: { ...(existing.versions as unknown as Record<string, Record<string, unknown>>), [version]: verMeta as unknown as Record<string, unknown> },
        time: { ...existing.time, modified: nowIso, [version]: nowIso },
      }
    : {
        name: normalizedName,
        ownerId: input.ownerId,
        ownerLabel: input.ownerLabel,
        description,
        license,
        keywords,
        readme: typeof input.payload.readme === 'string' ? input.payload.readme.slice(0, 32000) : '',
        distTags: { latest: version, ...distTagsIn },
        versions: { [version]: verMeta as unknown as Record<string, unknown> },
        time: { created: nowIso, modified: nowIso, [version]: nowIso },
      };

  await neonUpsertRegistryPackageAndTarball({
    pkg: nextRow,
    tarball: { fileId, version, buffer: tgzBuffer, shasum, integrity, size: tgzBuffer.length },
  });

  return { ok: true, name: normalizedName, version, shasum, integrity, size: tgzBuffer.length };
}

export async function deleteRegistryPackageAsync(
  pkgName: string,
  ownerId: string
): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!useNeonRegistry()) return deleteRegistryPackage(pkgName, ownerId);
  const check = validatePackageName(pkgName);
  if (!check.valid) return { ok: false, status: 400, error: check.error };
  if (check.normalized === BUILTIN_PKG_NAME || check.normalized === DEPRECATED_LEGACY_PKG_NAME) {
    return { ok: false, status: 403, error: 'Built-in or deprecated legacy package cannot be deleted.' };
  }
  const existing = await neonGetRegistryPackage(check.normalized);
  if (!existing) return { ok: false, status: 404, error: 'Package not found.' };
  if (existing.ownerId !== ownerId) return { ok: false, status: 403, error: 'Only the package owner can unpublish.' };
  const deleted = await neonDeleteRegistryPackage(check.normalized, ownerId);
  return deleted ? { ok: true, status: 200 } : { ok: false, status: 404, error: 'Package not found.' };
}

function summarizePackages(pkgs: StoredRegistryPackage[]) {
  return pkgs.map((pkg) => {
    const latest = pkg.distTags.latest || Object.keys(pkg.versions)[0] || '0.0.0';
    const meta = pkg.versions[latest];
    return {
      name: pkg.name,
      latest,
      versionsCount: Object.keys(pkg.versions).length,
      versions: Object.keys(pkg.versions),
      distTags: pkg.distTags,
      description: pkg.description,
      license: pkg.license,
      keywords: pkg.keywords,
      source: pkg.source,
      ownerLabel: pkg.ownerLabel,
      modifiedAt: pkg.time.modified || pkg.time[latest] || '',
      size: meta?.size || 0,
      shasum: meta?.shasum || '',
      integrity: meta?.integrity || '',
      filename: meta?.filename || sanitizeTarballFilename(pkg.name, latest),
      ...(pkg.deprecated ? { deprecated: pkg.deprecated } : {}),
      ...(pkg.replacedBy ? { replacedBy: pkg.replacedBy } : {}),
    };
  });
}

export function listDeprecatedAliases() {
  return summarizePackages([getDeprecatedLegacyPackageRecord()]);
}

export function listRegistrySummary() {
  return summarizePackages(getAllPackages());
}

export async function listRegistrySummaryAsync() {
  return summarizePackages(await getAllPackagesAsync());
}
