import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import type {
  HubAlertSettings,
  HubApiKeyPublic,
  HubConnectedProject,
  HubNotification,
  ScanSnapshot,
} from '../../src/shared/types.ts';
import type { BillingCycle, PlanTier, ReportingMode } from '../../src/shared/plans.ts';
import { getUpstashConfig, secondsUntilNextUtcDay, sha256Hex, todayUtcKey } from '../config.ts';

let redisClient: Redis | null = null;
let cachedKey: string | null = null;
const limiters = new Map<string, Ratelimit>();

const FREE_TTL_SECONDS = 3 * 24 * 60 * 60; // 3-day Free plan retention
const MAX_FREE_NOTIFICATIONS = 50;
const MAX_FREE_REPORTS = 30;

export function getUpstashRedis(): Redis | null {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  const sig = `${cfg.url}:${cfg.token.slice(0, 8)}`;
  if (!redisClient || cachedKey !== sig) {
    redisClient = new Redis({ url: cfg.url, token: cfg.token });
    cachedKey = sig;
    limiters.clear();
  }
  return redisClient;
}

export interface UpstashPlanRecord {
  tier: PlanTier;
  billingCycle: BillingCycle;
  reportingMode: ReportingMode;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';
  billingProvider: 'none' | 'polar' | 'razorpay' | 'simulated' | 'manual' | 'coupon';
  updatedAt: string;
}

export interface UpstashApiKeyRecord {
  id: string;
  ownerId: string;
  ownerEmail: string;
  label: string;
  prefix: string;
  hash: string;
  createdAt: string;
  lastUsedAt: string | null;
  revoked: boolean;
}

export interface UpstashReportRecord {
  id: string;
  ownerId: string;
  tier: PlanTier;
  reportingMode: ReportingMode;
  adapter: string;
  projectName: string;
  packageVersion: string;
  totalDeps: number;
  vulnCount: number;
  hiddenDepCount: number;
  riskScore: number;
  framework: 'nextjs' | 'node' | 'vite' | 'unknown';
  receivedAt: string;
}

// =========================================================
// Shared Ephemeral State (OAuth, CLI Device Login, SSE Tickets, Cache)
// =========================================================
export async function redisSetJson(key: string, value: unknown, ttlSeconds?: number): Promise<boolean> {
  const redis = getUpstashRedis();
  if (!redis) return false;
  if (ttlSeconds && ttlSeconds > 0) {
    await redis.set(key, JSON.stringify(value), { ex: Math.floor(ttlSeconds) });
  } else {
    await redis.set(key, JSON.stringify(value));
  }
  return true;
}

export async function redisGetJson<T>(key: string): Promise<T | null> {
  const redis = getUpstashRedis();
  if (!redis) return null;
  const raw = await redis.get<unknown>(key);
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  return raw as T;
}

export async function redisGetDelJson<T>(key: string): Promise<T | null> {
  const redis = getUpstashRedis();
  if (!redis) return null;
  const raw = await redis.getdel<unknown>(key);
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  return raw as T;
}

export async function redisDel(key: string): Promise<boolean> {
  const redis = getUpstashRedis();
  if (!redis) return false;
  await redis.del(key);
  return true;
}

// =========================================================
// Rate Limiting (Sliding Window via @upstash/ratelimit)
// =========================================================
export async function checkUpstashRateLimit(input: {
  bucket: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
}): Promise<{ allowed: boolean; remaining: number; resetAt: number } | null> {
  const redis = getUpstashRedis();
  if (!redis) return null;
  const cacheKey = `${input.bucket}:${input.limit}:${input.windowSeconds}`;
  let limiter = limiters.get(cacheKey);
  if (!limiter) {
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(input.limit, `${input.windowSeconds} s`),
      prefix: `nw:rl:${input.bucket}`,
      analytics: false,
    });
    limiters.set(cacheKey, limiter);
  }
  const res = await limiter.limit(input.identifier);
  return { allowed: res.success, remaining: res.remaining, resetAt: res.reset };
}

// =========================================================
// Daily Usage Counters (UTC-day auto-expiring)
// =========================================================
export async function redisGetDailyUsage(ownerId: string, metric: 'ai_calls' | 'reports'): Promise<number | null> {
  const redis = getUpstashRedis();
  if (!redis) return null;
  const val = await redis.get<number>(`nw:usage:${ownerId}:${metric}:${todayUtcKey()}`);
  return Number(val || 0);
}

export async function redisIncrementDailyUsage(ownerId: string, metric: 'ai_calls' | 'reports'): Promise<number | null> {
  const redis = getUpstashRedis();
  if (!redis) return null;
  const key = `nw:usage:${ownerId}:${metric}:${todayUtcKey()}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, secondsUntilNextUtcDay());
  }
  return count;
}

export async function redisDecrementDailyUsage(ownerId: string, metric: 'ai_calls' | 'reports'): Promise<void> {
  const redis = getUpstashRedis();
  if (!redis) return;
  const key = `nw:usage:${ownerId}:${metric}:${todayUtcKey()}`;
  const val = await redis.decr(key);
  if (val < 0) await redis.set(key, 0, { ex: secondsUntilNextUtcDay() });
}

// =========================================================
// Identity Linking Map (Shared across Free & Pro)
// =========================================================
export async function redisGetIdentityUser(provider: 'credentials' | 'github', providerUid: string): Promise<string | null> {
  const redis = getUpstashRedis();
  if (!redis) return null;
  const val = await redis.get<string>(`nw:ident:${provider}:${providerUid}`);
  return val || null;
}

export async function redisGetUserByVerifiedEmail(email: string): Promise<string | null> {
  const redis = getUpstashRedis();
  if (!redis || !email) return null;
  const val = await redis.get<string>(`nw:email:${sha256Hex(email.trim().toLowerCase())}`);
  return val || null;
}

export async function redisLinkIdentity(input: {
  provider: 'credentials' | 'github';
  providerUid: string;
  userId: string;
  email: string;
  emailVerified: boolean;
}): Promise<void> {
  const redis = getUpstashRedis();
  if (!redis) return;
  await redis.set(`nw:ident:${input.provider}:${input.providerUid}`, input.userId);
  if (input.email && input.emailVerified) {
    await redis.set(`nw:email:${sha256Hex(input.email.trim().toLowerCase())}`, input.userId);
  }
}

// =========================================================
// Plan Cache / Free-Tier Plan Storage
// =========================================================
export async function redisGetPlan(ownerId: string): Promise<UpstashPlanRecord | null> {
  return redisGetJson<UpstashPlanRecord>(`nw:plan:${ownerId}`);
}

export async function redisSetPlan(ownerId: string, plan: UpstashPlanRecord): Promise<void> {
  await redisSetJson(`nw:plan:${ownerId}`, plan);
}

// =========================================================
// Free-Tier API Keys (Hash index, no global 200 cap)
// =========================================================
export async function redisSaveApiKey(rec: UpstashApiKeyRecord): Promise<void> {
  const redis = getUpstashRedis();
  if (!redis) return;
  await redis.set(`nw:apikey:hash:${rec.hash}`, JSON.stringify(rec));
  await redis.hset(`nw:u:${rec.ownerId}:keys`, { [rec.id]: JSON.stringify(rec) });
}

export async function redisFindApiKeyByHash(keyHash: string): Promise<UpstashApiKeyRecord | null> {
  const rec = await redisGetJson<UpstashApiKeyRecord>(`nw:apikey:hash:${keyHash}`);
  if (!rec || rec.revoked) return null;
  return rec;
}

export async function redisTouchApiKey(rec: UpstashApiKeyRecord): Promise<void> {
  const updated = { ...rec, lastUsedAt: new Date().toISOString() };
  await redisSaveApiKey(updated);
}

export async function redisListApiKeys(ownerId: string): Promise<HubApiKeyPublic[]> {
  const redis = getUpstashRedis();
  if (!redis) return [];
  const rawMap = await redis.hgetall<Record<string, unknown>>(`nw:u:${ownerId}:keys`);
  if (!rawMap) return [];
  const out: UpstashApiKeyRecord[] = [];
  for (const val of Object.values(rawMap)) {
    const parsed = typeof val === 'string' ? (JSON.parse(val) as UpstashApiKeyRecord) : (val as UpstashApiKeyRecord);
    if (parsed?.id) out.push(parsed);
  }
  return out
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((k) => ({
      id: k.id,
      label: k.label,
      prefix: k.prefix,
      createdAt: k.createdAt,
      lastUsedAt: k.lastUsedAt,
      revoked: k.revoked,
    }));
}

export async function redisListRawApiKeys(ownerId: string): Promise<UpstashApiKeyRecord[]> {
  const redis = getUpstashRedis();
  if (!redis) return [];
  const rawMap = await redis.hgetall<Record<string, unknown>>(`nw:u:${ownerId}:keys`);
  if (!rawMap) return [];
  const out: UpstashApiKeyRecord[] = [];
  for (const val of Object.values(rawMap)) {
    const parsed = typeof val === 'string' ? (JSON.parse(val) as UpstashApiKeyRecord) : (val as UpstashApiKeyRecord);
    if (parsed?.id) out.push(parsed);
  }
  return out;
}

export async function redisRevokeApiKey(ownerId: string, keyId: string): Promise<boolean> {
  const redis = getUpstashRedis();
  if (!redis) return false;
  const raw = await redis.hget<unknown>(`nw:u:${ownerId}:keys`, keyId);
  if (!raw) return false;
  const rec = typeof raw === 'string' ? (JSON.parse(raw) as UpstashApiKeyRecord) : (raw as UpstashApiKeyRecord);
  rec.revoked = true;
  await redis.hset(`nw:u:${ownerId}:keys`, { [keyId]: JSON.stringify(rec) });
  await redis.del(`nw:apikey:hash:${rec.hash}`);
  return true;
}

// =========================================================
// Free-Tier Alert Settings
// =========================================================
export async function redisGetAlertSettings(ownerId: string, fallbackEmail: string): Promise<HubAlertSettings> {
  const stored = await redisGetJson<HubAlertSettings>(`nw:u:${ownerId}:settings`);
  return (
    stored || {
      alertEmail: fallbackEmail,
      emailAlertsEnabled: true,
      popupAlertsEnabled: true,
      minAlertSeverity: 'HIGH',
    }
  );
}

export async function redisSaveAlertSettings(ownerId: string, settings: HubAlertSettings): Promise<void> {
  await redisSetJson(`nw:u:${ownerId}:settings`, settings);
}

// =========================================================
// Free-Tier Projects & Snapshots (3-day TTL)
// =========================================================
export async function redisUpsertProjectAndSnapshot(input: {
  ownerId: string;
  projectKey: string;
  project: HubConnectedProject;
  snapshot: ScanSnapshot;
}): Promise<void> {
  const redis = getUpstashRedis();
  if (!redis) return;
  await redis.hset(`nw:u:${input.ownerId}:projects`, {
    [input.projectKey]: JSON.stringify(input.project),
  });
  await redis.set(`nw:u:${input.ownerId}:snap:${input.snapshot.id}`, JSON.stringify(input.snapshot), {
    ex: FREE_TTL_SECONDS,
  });
  const score = Date.parse(input.snapshot.scannedAt) || Date.now();
  await redis.zadd(`nw:u:${input.ownerId}:snap_ids`, { score, member: input.snapshot.id });
  // Keep latest 15 snapshots indexed for Free users
  const count = await redis.zcard(`nw:u:${input.ownerId}:snap_ids`);
  if (count > 15) {
    await redis.zremrangebyrank(`nw:u:${input.ownerId}:snap_ids`, 0, count - 16);
  }
}

export async function redisListProjectsWithKeys(
  ownerId: string
): Promise<Array<{ projectKey: string; project: HubConnectedProject }>> {
  const redis = getUpstashRedis();
  if (!redis) return [];
  const rawMap = await redis.hgetall<Record<string, unknown>>(`nw:u:${ownerId}:projects`);
  if (!rawMap) return [];
  const out: Array<{ projectKey: string; project: HubConnectedProject }> = [];
  for (const [projectKey, val] of Object.entries(rawMap)) {
    const p = typeof val === 'string' ? (JSON.parse(val) as HubConnectedProject) : (val as HubConnectedProject);
    if (p?.id) out.push({ projectKey, project: p });
  }
  return out.sort((a, b) => b.project.lastSyncedAt.localeCompare(a.project.lastSyncedAt));
}

export async function redisListProjects(ownerId: string): Promise<HubConnectedProject[]> {
  return (await redisListProjectsWithKeys(ownerId)).map((entry) => entry.project);
}

export async function redisHasProject(ownerId: string, projectKey: string): Promise<boolean> {
  const redis = getUpstashRedis();
  if (!redis) return false;
  const exists = await redis.hexists(`nw:u:${ownerId}:projects`, projectKey);
  return exists === 1;
}

export async function redisDeleteProject(ownerId: string, projectId: string): Promise<boolean> {
  const redis = getUpstashRedis();
  if (!redis) return false;
  const rawMap = await redis.hgetall<Record<string, unknown>>(`nw:u:${ownerId}:projects`);
  if (!rawMap) return false;
  for (const [key, val] of Object.entries(rawMap)) {
    const p = typeof val === 'string' ? (JSON.parse(val) as HubConnectedProject) : (val as HubConnectedProject);
    if (p?.id === projectId) {
      await redis.hdel(`nw:u:${ownerId}:projects`, key);
      if (p.snapshotId) {
        await redis.del(`nw:u:${ownerId}:snap:${p.snapshotId}`);
        await redis.zrem(`nw:u:${ownerId}:snap_ids`, p.snapshotId);
      }
      return true;
    }
  }
  return false;
}

export async function redisListSnapshots(ownerId: string, limit = 12): Promise<ScanSnapshot[]> {
  const redis = getUpstashRedis();
  if (!redis) return [];
  const ids = await redis.zrange<string[]>(`nw:u:${ownerId}:snap_ids`, 0, limit - 1, { rev: true });
  if (!ids || ids.length === 0) return [];
  const keys = ids.map((id) => `nw:u:${ownerId}:snap:${id}`);
  const raws = await redis.mget<unknown[]>(...keys);
  const out: ScanSnapshot[] = [];
  for (let i = 0; i < ids.length; i++) {
    const item = raws[i];
    if (!item) {
      // Clean up expired TTL reference
      await redis.zrem(`nw:u:${ownerId}:snap_ids`, ids[i]);
      continue;
    }
    const snap = typeof item === 'string' ? (JSON.parse(item) as ScanSnapshot) : (item as ScanSnapshot);
    if (snap?.id) out.push(snap);
  }
  return out;
}

export async function redisGetSnapshotById(ownerId: string, snapshotId: string): Promise<ScanSnapshot | null> {
  return redisGetJson<ScanSnapshot>(`nw:u:${ownerId}:snap:${snapshotId}`);
}

// =========================================================
// Free-Tier Notifications (Per-user ring buffer, 3-day TTL)
// =========================================================
export async function redisInsertNotification(n: HubNotification): Promise<void> {
  const redis = getUpstashRedis();
  if (!redis) return;
  const key = `nw:u:${n.ownerId}:notifs`;
  await redis.lpush(key, JSON.stringify(n));
  await redis.ltrim(key, 0, MAX_FREE_NOTIFICATIONS - 1);
  await redis.expire(key, FREE_TTL_SECONDS);
}

export async function redisListNotifications(ownerId: string): Promise<HubNotification[]> {
  const redis = getUpstashRedis();
  if (!redis) return [];
  const items = await redis.lrange<unknown>(`nw:u:${ownerId}:notifs`, 0, MAX_FREE_NOTIFICATIONS - 1);
  if (!items) return [];
  return items.map((item) => (typeof item === 'string' ? (JSON.parse(item) as HubNotification) : (item as HubNotification)));
}

export async function redisMarkNotificationsRead(ownerId: string, notificationId: string | 'all'): Promise<number> {
  const redis = getUpstashRedis();
  if (!redis) return 0;
  const list = await redisListNotifications(ownerId);
  let changed = 0;
  const updated = list.map((n) => {
    if ((notificationId === 'all' || n.id === notificationId) && !n.read) {
      changed++;
      return { ...n, read: true };
    }
    return n;
  });
  if (changed > 0) {
    const key = `nw:u:${ownerId}:notifs`;
    await redis.del(key);
    for (let i = updated.length - 1; i >= 0; i--) {
      await redis.lpush(key, JSON.stringify(updated[i]));
    }
    await redis.expire(key, FREE_TTL_SECONDS);
  }
  return changed;
}

// =========================================================
// Free-Tier Dependency Reports (3-day TTL)
// =========================================================
export async function redisInsertReport(rec: UpstashReportRecord): Promise<void> {
  const redis = getUpstashRedis();
  if (!redis) return;
  const key = `nw:u:${rec.ownerId}:reports`;
  await redis.lpush(key, JSON.stringify(rec));
  await redis.ltrim(key, 0, MAX_FREE_REPORTS - 1);
  await redis.expire(key, FREE_TTL_SECONDS);
}

export async function redisListReports(ownerId: string): Promise<UpstashReportRecord[]> {
  const redis = getUpstashRedis();
  if (!redis) return [];
  const items = await redis.lrange<unknown>(`nw:u:${ownerId}:reports`, 0, MAX_FREE_REPORTS - 1);
  if (!items) return [];
  return items.map((item) => (typeof item === 'string' ? (JSON.parse(item) as UpstashReportRecord) : (item as UpstashReportRecord)));
}
