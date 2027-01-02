import crypto from 'node:crypto';
import {
  REPORTING_ADAPTER_META,
  checkQuota,
  getPlanDefinition,
  type PlanTier,
  type ReportingMode,
} from '../src/shared/plans.ts';
import { isNeonConfigured, isSelfHostMode, isUpstashConfigured, todayUtcKey } from './config.ts';
import {
  neonGetDailyUsage,
  neonIncrementDailyUsage,
  neonInsertReport,
  neonListReports,
} from './storage/neon.ts';
import {
  redisGetDailyUsage,
  redisIncrementDailyUsage,
  redisInsertReport,
  redisListReports,
} from './storage/upstash.ts';

export interface ValidatedReportPayload {
  projectName: string;
  packageVersion: string;
  totalDeps: number;
  vulnCount: number;
  hiddenDepCount: number;
  riskScore: number;
  framework: 'nextjs' | 'node' | 'vite' | 'unknown';
}

export interface StoredReport extends ValidatedReportPayload {
  id: string;
  ownerId: string;
  tier: PlanTier;
  reportingMode: ReportingMode;
  adapter: string;
  persistedExternally: boolean;
  receivedAt: string;
}

const MAX_REPORTS_PER_OWNER = 30;
const REPORT_DEDUPE_WINDOW_MS = 5 * 60 * 1000;
const reportsByOwner = new Map<string, StoredReport[]>();
const dailyCountByOwner = new Map<string, { day: string; count: number }>();
const lastReportByOwner = new Map<string, { sig: string; at: number; report: StoredReport }>();

export function getEnvAdapterStatus() {
  return {
    deploymentMode: isSelfHostMode() ? 'selfhost' : 'saas',
    selfhost: { configured: true, envVars: [] as string[] },
    upstashConfigured: isUpstashConfigured(),
    neonConfigured: isNeonConfigured(),
  };
}

export function validateReportPayload(raw: unknown):
  | { ok: true; data: ValidatedReportPayload }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Report body must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  const projectName = typeof obj.projectName === 'string' ? obj.projectName.trim().slice(0, 100) : '';
  if (!projectName) {
    return { ok: false, error: 'projectName is required.' };
  }
  const packageVersion =
    typeof obj.packageVersion === 'string' && obj.packageVersion.trim()
      ? obj.packageVersion.trim().slice(0, 40)
      : '1.0.0';
  const toBoundedInt = (val: unknown, max: number) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(max, Math.floor(n));
  };
  const fw = obj.framework;
  const framework: ValidatedReportPayload['framework'] =
    fw === 'nextjs' || fw === 'node' || fw === 'vite' ? fw : 'unknown';

  return {
    ok: true,
    data: {
      projectName,
      packageVersion,
      totalDeps: toBoundedInt(obj.totalDeps, 50000),
      vulnCount: toBoundedInt(obj.vulnCount, 10000),
      hiddenDepCount: toBoundedInt(obj.hiddenDepCount, 10000),
      riskScore: toBoundedInt(obj.riskScore, 100),
      framework,
    },
  };
}

export async function getDailyReportCount(ownerId: string, tier: PlanTier = 'free'): Promise<number> {
  if (!isSelfHostMode() && tier === 'pro' && isNeonConfigured()) {
    try {
      return await neonGetDailyUsage(ownerId, 'reports');
    } catch {
      // fall through
    }
  }
  if (!isSelfHostMode() && isUpstashConfigured()) {
    try {
      const val = await redisGetDailyUsage(ownerId, 'reports');
      if (val !== null) return val;
    } catch {
      // fall through
    }
  }
  const entry = dailyCountByOwner.get(ownerId);
  if (!entry || entry.day !== todayUtcKey()) return 0;
  return entry.count;
}

export async function getRecentReports(ownerId: string, tier: PlanTier = 'free'): Promise<StoredReport[]> {
  if (!isSelfHostMode() && tier === 'pro' && isNeonConfigured()) {
    try {
      const rows = await neonListReports(ownerId, MAX_REPORTS_PER_OWNER);
      return rows.map((r) => ({ ...r, persistedExternally: true }));
    } catch {
      // fall through
    }
  }
  if (!isSelfHostMode() && tier === 'free' && isUpstashConfigured()) {
    try {
      const rows = await redisListReports(ownerId);
      return rows.map((r) => ({ ...r, persistedExternally: true }));
    } catch {
      // fall through
    }
  }
  return reportsByOwner.get(ownerId) || [];
}

/**
 * Ingests a dependency report using the caller's plan-derived storage backend:
 * - Pro (SaaS) -> NeonDB Postgres (90-day retention)
 * - Free (SaaS) -> Upstash Redis (3-day TTL)
 * - Self-Host -> Local memory ring buffer
 * Note: reportingMode is strictly derived from tier so Free callers cannot target NeonDB.
 */
export async function ingestReport(input: {
  ownerId: string;
  tier: PlanTier;
  rawPayload: unknown;
}) {
  const validated = validateReportPayload(input.rawPayload);
  if ('error' in validated) {
    return { ok: false as const, status: 400, error: validated.error };
  }

  const planDef = getPlanDefinition(input.tier);
  const reportingMode: ReportingMode = isSelfHostMode() ? 'selfhost' : planDef.defaultReportingMode;

  const reportSig = [
    validated.data.projectName,
    validated.data.packageVersion,
    validated.data.totalDeps,
    validated.data.vulnCount,
    validated.data.hiddenDepCount,
    validated.data.riskScore,
    validated.data.framework,
  ].join('|');
  const prevDup = lastReportByOwner.get(input.ownerId);
  if (prevDup && prevDup.sig === reportSig && Date.now() - prevDup.at < REPORT_DEDUPE_WINDOW_MS) {
    const currentDailyDup = await getDailyReportCount(input.ownerId, input.tier);
    return {
      ok: true as const,
      status: 200,
      response: {
        accepted: true,
        deduplicated: true,
        persistedExternally: prevDup.report.persistedExternally,
        note: 'Identical report received within the last 5 minutes; deduplicated to protect free-tier quota.',
        requiredEnvVars: REPORTING_ADAPTER_META[reportingMode].envVars,
        report: prevDup.report,
        quota: checkQuota({
          tier: input.tier,
          resource: 'dailyReports',
          currentCount: currentDailyDup,
        }),
      },
    };
  }

  const currentDaily = await getDailyReportCount(input.ownerId, input.tier);
  const quota = checkQuota({
    tier: input.tier,
    resource: 'dailyReports',
    currentCount: currentDaily,
  });

  if (!quota.allowed) {
    return {
      ok: false as const,
      status: 429,
      error: `Daily report limit reached (${quota.limit}/day on ${input.tier} plan). Upgrade to Pro for 1,000 reports/day.`,
      quota,
    };
  }

  let nextCount = currentDaily + 1;
  let persistedExternally = false;
  let adapter = 'selfhost-local';

  const recordBase = {
    id: `rpt_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: input.ownerId,
    tier: input.tier,
    reportingMode,
    receivedAt: new Date().toISOString(),
    ...validated.data,
  };

  if (reportingMode === 'neon' && isNeonConfigured()) {
    adapter = 'neondb-postgres';
    await neonInsertReport({ ...recordBase, adapter }, planDef.limits.retentionDays);
    nextCount = await neonIncrementDailyUsage(input.ownerId, 'reports');
    persistedExternally = true;
  } else if (reportingMode === 'upstash' && isUpstashConfigured()) {
    adapter = 'upstash-redis';
    await redisInsertReport({ ...recordBase, adapter });
    const count = await redisIncrementDailyUsage(input.ownerId, 'reports');
    if (count !== null) nextCount = count;
    persistedExternally = true;
  } else {
    adapter =
      reportingMode === 'neon'
        ? 'neondb-postgres-fallback-local'
        : reportingMode === 'upstash'
          ? 'upstash-redis-fallback-local'
          : 'selfhost-local';
    dailyCountByOwner.set(input.ownerId, { day: todayUtcKey(), count: nextCount });
  }

  const record: StoredReport = {
    ...recordBase,
    adapter,
    persistedExternally,
  };
  lastReportByOwner.set(input.ownerId, { sig: reportSig, at: Date.now(), report: record });
  if (lastReportByOwner.size > 500) {
    const oldest = lastReportByOwner.keys().next().value;
    if (oldest) lastReportByOwner.delete(oldest);
  }

  if (!persistedExternally) {
    const prev = reportsByOwner.get(input.ownerId) || [];
    reportsByOwner.set(input.ownerId, [record, ...prev].slice(0, MAX_REPORTS_PER_OWNER));
  }

  const adapterMeta = REPORTING_ADAPTER_META[reportingMode];
  const note = persistedExternally
    ? reportingMode === 'neon'
      ? `Persisted durably in NeonDB Postgres (${planDef.limits.retentionDays}-day retention).`
      : 'Persisted in Upstash Redis with 3-day automatic TTL.'
    : reportingMode === 'neon'
      ? 'NEON_DATABASE_URL is not configured yet — stored in local fallback buffer.'
      : reportingMode === 'upstash'
        ? 'UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are not configured yet — stored in local fallback buffer.'
        : 'Self-host mode recorded report in local memory ring buffer.';

  return {
    ok: true as const,
    status: persistedExternally ? 201 : 202,
    response: {
      accepted: true,
      persistedExternally,
      note,
      requiredEnvVars: adapterMeta.envVars,
      report: record,
      quota: checkQuota({
        tier: input.tier,
        resource: 'dailyReports',
        currentCount: nextCount,
      }),
    },
  };
}
