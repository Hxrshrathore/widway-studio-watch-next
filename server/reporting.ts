import crypto from 'node:crypto';
import {
  REPORTING_ADAPTER_META,
  checkQuota,
  type PlanTier,
  type ReportingMode,
} from '../src/shared/plans.ts';

export interface ValidatedReportPayload {
  projectName: string;
  packageVersion: string;
  totalDeps: number;
  vulnCount: number;
  hiddenDepCount: number;
  riskScore: number;
  framework: 'nextjs' | 'node' | 'vite' | 'unknown';
}

export interface StoredDummyReport extends ValidatedReportPayload {
  id: string;
  ownerId: string;
  tier: PlanTier;
  reportingMode: ReportingMode;
  adapter: string;
  dummy: true;
  receivedAt: string;
}

const MAX_REPORTS_PER_OWNER = 30;
const reportsByOwner = new Map<string, StoredDummyReport[]>();
const dailyCountByOwner = new Map<string, { day: string; count: number }>();

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getEnvAdapterStatus() {
  return {
    selfhost: { configured: true, envVars: [] as string[] },
    upstashConfigured: Boolean(
      process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
    ),
    neonConfigured: Boolean(process.env.NEON_DATABASE_URL?.trim()),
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

export function getDailyReportCount(ownerId: string): number {
  const entry = dailyCountByOwner.get(ownerId);
  if (!entry || entry.day !== todayKey()) return 0;
  return entry.count;
}

export function getRecentReports(ownerId: string): StoredDummyReport[] {
  return reportsByOwner.get(ownerId) || [];
}

export function ingestDummyReport(input: {
  ownerId: string;
  tier: PlanTier;
  reportingMode: ReportingMode;
  rawPayload: unknown;
}) {
  const validated = validateReportPayload(input.rawPayload);
  if (!validated.ok) {
    return { ok: false as const, status: 400, error: validated.error };
  }

  const currentDaily = getDailyReportCount(input.ownerId);
  const quota = checkQuota({
    tier: input.tier,
    resource: 'dailyReports',
    currentCount: currentDaily,
  });

  if (!quota.allowed) {
    return {
      ok: false as const,
      status: 429,
      error: `Daily report limit reached (${quota.limit}/day on ${input.tier} plan). Upgrade to Pro for 10,000 reports/day.`,
      quota,
    };
  }

  const day = todayKey();
  dailyCountByOwner.set(input.ownerId, { day, count: currentDaily + 1 });

  const adapterMeta = REPORTING_ADAPTER_META[input.reportingMode];
  const record: StoredDummyReport = {
    id: `rpt_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: input.ownerId,
    tier: input.tier,
    reportingMode: input.reportingMode,
    adapter:
      input.reportingMode === 'dummy-neon'
        ? 'neondb-postgres-dummy'
        : input.reportingMode === 'dummy-upstash'
          ? 'upstash-redis-dummy'
          : 'selfhost-local-dummy',
    dummy: true,
    receivedAt: new Date().toISOString(),
    ...validated.data,
  };

  const prev = reportsByOwner.get(input.ownerId) || [];
  reportsByOwner.set(input.ownerId, [record, ...prev].slice(0, MAX_REPORTS_PER_OWNER));

  return {
    ok: true as const,
    status: 202,
    response: {
      accepted: true,
      dummy: true,
      persistedExternally: false,
      note:
        input.reportingMode === 'dummy-neon'
          ? 'Dummy reporting endpoint accepted payload. Wire NEON_DATABASE_URL to persist Pro reports in NeonDB Postgres.'
          : input.reportingMode === 'dummy-upstash'
            ? 'Dummy reporting endpoint accepted payload. Wire UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN to queue Free reports in Upstash Redis.'
            : 'Self-host default mode recorded report in local memory ring buffer (no external database connected).',
      requiredEnvVars: adapterMeta.envVars,
      report: record,
      quota: checkQuota({
        tier: input.tier,
        resource: 'dailyReports',
        currentCount: currentDaily + 1,
      }),
    },
  };
}
