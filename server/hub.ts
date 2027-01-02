import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  HubAlertSettings,
  HubApiKeyPublic,
  HubConnectedProject,
  HubNotification,
  ScanSnapshot,
} from '../src/shared/types.ts';
import {
  DEFAULT_BILLING_CYCLE,
  getPlanDefinition,
  normalizeBillingCycle,
  normalizePlanTier,
  normalizeReportingMode,
  type BillingCycle,
  type PlanTier,
  type ReportingMode,
} from '../src/shared/plans.ts';
import {
  deriveProjectId,
  deriveProjectKey,
  getDefaultPlanForDeployment,
  getDefaultReportingModeForDeployment,
  isNeonConfigured,
  isPreviewAuthAllowed,
  isSelfHostMode,
  isUpstashConfigured,
  sha256Hex,
  timingSafeHexEqual,
  todayUtcKey,
} from './config.ts';
import {
  neonDecrementDailyUsage,
  neonDeleteProject,
  neonEnsureUser,
  neonFindApiKeyByHash,
  neonFindUserByIdentity,
  neonFindUserByVerifiedEmail,
  neonGetAlertSettings,
  neonGetDailyUsage,
  neonGetSnapshotById,
  neonGetSubscription,
  neonHasProject,
  neonIncrementDailyUsage,
  neonInsertApiKey,
  neonInsertNotification,
  neonListApiKeys,
  neonListNotifications,
  neonListProjects,
  neonListSnapshots,
  neonMarkNotificationsRead,
  neonRevokeApiKey,
  neonSaveAlertSettings,
  neonTouchApiKey,
  neonUpsertIdentity,
  neonUpsertProjectAndSnapshot,
  neonUpsertSubscription,
  type NeonSubscriptionRecord,
} from './storage/neon.ts';
import {
  redisDecrementDailyUsage,
  redisDel,
  redisFindApiKeyByHash,
  redisGetAlertSettings,
  redisGetDailyUsage,
  redisGetDelJson,
  redisGetIdentityUser,
  redisGetJson,
  redisGetPlan,
  redisGetSnapshotById,
  redisGetUserByVerifiedEmail,
  redisHasProject,
  redisIncrementDailyUsage,
  redisInsertNotification,
  redisLinkIdentity,
  redisListApiKeys,
  redisListNotifications,
  redisListProjects,
  redisListProjectsWithKeys,
  redisListRawApiKeys,
  redisListSnapshots,
  redisMarkNotificationsRead,
  redisRevokeApiKey,
  redisSaveAlertSettings,
  redisSaveApiKey,
  redisSetJson,
  redisSetPlan,
  redisTouchApiKey,
  redisUpsertProjectAndSnapshot,
  redisDeleteProject,
} from './storage/upstash.ts';

export interface StoredUserPlan {
  tier: PlanTier;
  billingCycle: BillingCycle;
  reportingMode: ReportingMode;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';
  billingProvider: 'none' | 'polar' | 'razorpay' | 'simulated' | 'manual' | 'coupon';
  currentPeriodEnd: string | null;
  storageBackend: 'selfhost-local' | 'upstash' | 'neon';
  updatedAt: string;
}

interface StoredApiKey {
  id: string;
  ownerId: string;
  ownerEmail: string;
  label: string;
  prefix: string;
  hash: string; // SHA-256 hex (raw key is NEVER persisted)
  createdAt: string;
  lastUsedAt: string | null;
  revoked: boolean;
}

interface StoredDeviceSession {
  deviceCode: string;
  userCode: string;
  ownerId: string | null;
  ownerEmail: string | null;
  status: 'pending' | 'approved' | 'consumed' | 'expired';
  createdAt: number;
  expiresAt: number;
  issuedKeyOnce: string | null;
  issuedKeyPrefix: string | null;
}

interface LocalHubStore {
  apiKeys: StoredApiKey[];
  notifications: HubNotification[];
  settingsByOwner: Record<string, HubAlertSettings>;
  projectsByOwner: Record<string, HubConnectedProject[]>;
  projectKeyById: Record<string, string>;
  snapshotsById: Record<string, { ownerId: string; projectId: string; scannedAt: string; snapshot: ScanSnapshot }>;
  planByOwner: Record<string, StoredUserPlan>;
  aiUsageByOwner: Record<string, { date: string; count: number }>;
  identities: Record<string, string>;
  verifiedEmailOwners: Record<string, string>;
}

const STORE_DIR = path.resolve(process.cwd(), '.cache');
const STORE_PATH = path.join(STORE_DIR, 'widway_hub.json');
const DEVICE_TTL_SECONDS = 10 * 60;
const SSE_TICKET_TTL_SECONDS = 60;
const MAX_LOCAL_KEYS_PER_OWNER = 100;
const MAX_LOCAL_NOTIFS_PER_OWNER = 60;
const MAX_LOCAL_SNAPSHOTS_PER_OWNER = 40;

const deviceSessions = new Map<string, StoredDeviceSession>();
const deviceUserCodes = new Map<string, string>(); // userCode -> deviceCode
const sseTickets = new Map<string, { uid: string; email: string; authType: VerifiedCaller['authType']; expiresAt: number }>();
type SseListener = (event: string, payload: unknown) => void;

const sseListeners = new Map<string, Set<SseListener>>();

function loadLocalStore(): LocalHubStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<LocalHubStore>;
      return {
        apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        settingsByOwner: parsed.settingsByOwner && typeof parsed.settingsByOwner === 'object' ? parsed.settingsByOwner : {},
        projectsByOwner: parsed.projectsByOwner && typeof parsed.projectsByOwner === 'object' ? parsed.projectsByOwner : {},
        projectKeyById: parsed.projectKeyById && typeof parsed.projectKeyById === 'object' ? parsed.projectKeyById : {},
        snapshotsById: parsed.snapshotsById && typeof parsed.snapshotsById === 'object' ? parsed.snapshotsById : {},
        planByOwner: parsed.planByOwner && typeof parsed.planByOwner === 'object' ? parsed.planByOwner : {},
        aiUsageByOwner: parsed.aiUsageByOwner && typeof parsed.aiUsageByOwner === 'object' ? parsed.aiUsageByOwner : {},
        identities: parsed.identities && typeof parsed.identities === 'object' ? parsed.identities : {},
        verifiedEmailOwners:
          parsed.verifiedEmailOwners && typeof parsed.verifiedEmailOwners === 'object' ? parsed.verifiedEmailOwners : {},
      };
    }
  } catch {
    // Initialize fresh store if corrupt
  }
  return {
    apiKeys: [],
    notifications: [],
    settingsByOwner: {},
    projectsByOwner: {},
    projectKeyById: {},
    snapshotsById: {},
    planByOwner: {},
    aiUsageByOwner: {},
    identities: {},
    verifiedEmailOwners: {},
  };
}

let store: LocalHubStore = loadLocalStore();

function persistLocalStore() {
  try {
    fs.mkdirSync(STORE_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only runtimes
  }
}

function hashKey(rawKey: string): string {
  return sha256Hex(rawKey);
}

function useCloudStorage(): boolean {
  return !isSelfHostMode();
}

function shouldUseNeonForTier(tier: PlanTier): boolean {
  return useCloudStorage() && tier === 'pro' && isNeonConfigured();
}

function shouldUseUpstashForTier(tier: PlanTier): boolean {
  return useCloudStorage() && tier === 'free' && isUpstashConfigured();
}

function resolveStorageBackendForTier(tier: PlanTier): StoredUserPlan['storageBackend'] {
  if (shouldUseNeonForTier(tier)) return 'neon';
  if (shouldUseUpstashForTier(tier)) return 'upstash';
  return 'selfhost-local';
}

export interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified?: boolean;
  authType: 'nextauth' | 'apikey' | 'preview' | 'github';
}

/**
 * Links NextAuth email/password and GitHub OAuth accounts that share the same
 * verified email into one unified user ID across NeonDB, Upstash, and self-host mode.
 */
export async function resolveUnifiedUserId(input: {
  provider: 'credentials' | 'github';
  providerUid: string;
  fallbackUid: string;
  email: string;
  emailVerified: boolean;
  metadata?: Record<string, unknown>;
}): Promise<string> {
  const identKey = `${input.provider}:${input.providerUid}`;
  const cleanEmail = input.email.trim().toLowerCase();

  // 1. Check NeonDB identity map if available
  if (useCloudStorage() && isNeonConfigured()) {
    try {
      const existing = await neonFindUserByIdentity(input.provider, input.providerUid);
      if (existing) {
        return existing;
      }
      if (input.emailVerified && cleanEmail) {
        const matchedOwner = await neonFindUserByVerifiedEmail(cleanEmail);
        const userId = matchedOwner || input.fallbackUid;
        await neonUpsertIdentity({
          provider: input.provider,
          providerUid: input.providerUid,
          userId,
          email: cleanEmail,
          emailVerified: true,
          metadata: input.metadata,
        });
        await redisLinkIdentity({
          provider: input.provider,
          providerUid: input.providerUid,
          userId,
          email: cleanEmail,
          emailVerified: true,
        });
        return userId;
      }
    } catch {
      // Fall through to Upstash/local lookup on transient DB issues
    }
  }

  // 2. Check Upstash identity map if available
  if (useCloudStorage() && isUpstashConfigured()) {
    try {
      const existing = await redisGetIdentityUser(input.provider, input.providerUid);
      if (existing) return existing;
      let userId = input.fallbackUid;
      if (input.emailVerified && cleanEmail) {
        const matched = await redisGetUserByVerifiedEmail(cleanEmail);
        if (matched) userId = matched;
      }
      await redisLinkIdentity({
        provider: input.provider,
        providerUid: input.providerUid,
        userId,
        email: cleanEmail,
        emailVerified: input.emailVerified,
      });
      return userId;
    } catch {
      // Fall through to local store
    }
  }

  // 3. Local store fallback
  if (store.identities[identKey]) return store.identities[identKey];
  let userId = input.fallbackUid;
  if (input.emailVerified && cleanEmail && store.verifiedEmailOwners[cleanEmail]) {
    userId = store.verifiedEmailOwners[cleanEmail];
  }
  store.identities[identKey] = userId;
  if (input.emailVerified && cleanEmail && !store.verifiedEmailOwners[cleanEmail]) {
    store.verifiedEmailOwners[cleanEmail] = userId;
  }
  persistLocalStore();
  return userId;
}

/**
 * Verifies Authorization Bearer tokens strictly:
 * 1. API keys starting with "wdw_live_" checked against SHA-256 hashes (NeonDB -> Upstash -> local)
 * 2. Explicit X-Widway-Preview-User: preview-local allowed ONLY in self-host mode or ALLOW_PREVIEW_AUTH=true
 * (NextAuth session cookies and GitHub OAuth cookies are verified in server/http.ts.)
 */
export async function verifyCaller(
  authHeader: string | undefined,
  previewHeader: string | undefined
): Promise<VerifiedCaller | null> {
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.startsWith('wdw_live_')) {
      const incomingHash = hashKey(token);

      if (useCloudStorage() && isNeonConfigured()) {
        try {
          const neonKey = await neonFindApiKeyByHash(incomingHash);
          if (neonKey) {
            // Ensure downgraded accounts cannot authenticate via orphaned Pro Neon keys
            const sub = await neonGetSubscription(neonKey.ownerId).catch(() => null);
            if (!sub || sub.tier === 'pro') {
              void neonTouchApiKey(neonKey.id).catch(() => {});
              return { uid: neonKey.ownerId, email: neonKey.ownerEmail, authType: 'apikey', emailVerified: true };
            }
            return null;
          }
        } catch {
          // Check next store
        }
      }

      if (useCloudStorage() && isUpstashConfigured()) {
        try {
          const redisKey = await redisFindApiKeyByHash(incomingHash);
          if (redisKey) {
            void redisTouchApiKey(redisKey).catch(() => {});
            return { uid: redisKey.ownerId, email: redisKey.ownerEmail, authType: 'apikey', emailVerified: true };
          }
        } catch {
          // Check local fallback
        }
      }

      const found = store.apiKeys.find((k) => !k.revoked && timingSafeHexEqual(k.hash, incomingHash));
      if (found) {
        found.lastUsedAt = new Date().toISOString();
        persistLocalStore();
        return { uid: found.ownerId, email: found.ownerEmail, authType: 'apikey', emailVerified: true };
      }
      return null;
    }

    return null;
  }

  if (previewHeader === 'preview-local' && isPreviewAuthAllowed()) {
    return { uid: 'preview-local', email: 'preview@local.next-depwatcher.dev', emailVerified: true, authType: 'preview' };
  }

  return null;
}

// =========================================================
// Plan & Subscription Routing (Free -> Upstash, Pro -> NeonDB, Self-Host -> Local)
// =========================================================
function buildDefaultPlan(): StoredUserPlan {
  const defaultTier = getDefaultPlanForDeployment();
  const defaultMode = getDefaultReportingModeForDeployment();
  return {
    tier: defaultTier,
    billingCycle: DEFAULT_BILLING_CYCLE,
    reportingMode: defaultMode,
    status: 'active',
    billingProvider: 'none',
    currentPeriodEnd: null,
    storageBackend: resolveStorageBackendForTier(defaultTier),
    updatedAt: new Date().toISOString(),
  };
}

function mapNeonSubToPlan(sub: NeonSubscriptionRecord): StoredUserPlan {
  const tier = normalizePlanTier(sub.tier, getDefaultPlanForDeployment());
  return {
    tier,
    billingCycle: normalizeBillingCycle(sub.billingCycle),
    reportingMode: normalizeReportingMode(sub.reportingMode, tier),
    status: sub.status,
    billingProvider: sub.billingProvider,
    currentPeriodEnd: sub.currentPeriodEnd,
    storageBackend: resolveStorageBackendForTier(tier),
    updatedAt: sub.updatedAt,
  };
}

export async function getUserPlan(ownerId: string): Promise<StoredUserPlan> {
  if (isSelfHostMode()) {
    const existing = store.planByOwner[ownerId];
    if (existing) return { ...existing, storageBackend: 'selfhost-local' };
    return buildDefaultPlan();
  }

  if (isNeonConfigured()) {
    try {
      const sub = await neonGetSubscription(ownerId);
      if (sub) return mapNeonSubToPlan(sub);
    } catch {
      // Fall through to Upstash/local
    }
  }

  if (isUpstashConfigured()) {
    try {
      const cached = await redisGetPlan(ownerId);
      if (cached) {
        const tier = normalizePlanTier(cached.tier, 'free');
        return {
          tier,
          billingCycle: normalizeBillingCycle(cached.billingCycle),
          reportingMode: normalizeReportingMode(cached.reportingMode, tier),
          status: cached.status || 'active',
          billingProvider: cached.billingProvider || 'none',
          currentPeriodEnd: null,
          storageBackend: resolveStorageBackendForTier(tier),
          updatedAt: cached.updatedAt || new Date().toISOString(),
        };
      }
    } catch {
      // Fall through to local
    }
  }

  const local = store.planByOwner[ownerId];
  if (local) {
    const tier = normalizePlanTier(local.tier, 'free');
    return {
      ...local,
      tier,
      reportingMode: normalizeReportingMode(local.reportingMode, tier),
      storageBackend: resolveStorageBackendForTier(tier),
    };
  }
  return buildDefaultPlan();
}

export async function updateUserPlan(
  ownerId: string,
  patch: {
    tier?: unknown;
    billingCycle?: unknown;
    status?: StoredUserPlan['status'];
    billingProvider?: StoredUserPlan['billingProvider'];
    providerCustomerId?: string | null;
    providerSubscriptionId?: string | null;
    currentPeriodEnd?: string | null;
    email?: string;
  }
): Promise<StoredUserPlan> {
  const curr = await getUserPlan(ownerId);
  const nextTier = patch.tier !== undefined ? normalizePlanTier(patch.tier, curr.tier) : curr.tier;
  const nextCycle = patch.billingCycle !== undefined ? normalizeBillingCycle(patch.billingCycle) : curr.billingCycle;
  const nextMode = getPlanDefinition(nextTier).defaultReportingMode;
  const nextStatus = patch.status || curr.status || 'active';
  const nextProvider = patch.billingProvider || curr.billingProvider || 'none';
  const now = new Date().toISOString();

  const updated: StoredUserPlan = {
    tier: nextTier,
    billingCycle: nextCycle,
    reportingMode: nextMode,
    status: nextStatus,
    billingProvider: nextProvider,
    currentPeriodEnd: patch.currentPeriodEnd !== undefined ? patch.currentPeriodEnd : curr.currentPeriodEnd,
    storageBackend: resolveStorageBackendForTier(nextTier),
    updatedAt: now,
  };

  // Automatic data migration when upgrading from Free (Upstash) -> Pro (NeonDB)
  if (curr.tier === 'free' && nextTier === 'pro' && useCloudStorage() && isNeonConfigured()) {
    await migrateUserFromUpstashToNeon(ownerId, patch.email || `${ownerId}@next-depwatcher.local`).catch((err) => {
      console.error('Upstash -> NeonDB migration warning:', err instanceof Error ? err.message : err);
    });
  }

  if (useCloudStorage() && isNeonConfigured()) {
    try {
      await neonUpsertSubscription({
        userId: ownerId,
        email: patch.email,
        tier: nextTier,
        billingCycle: nextCycle,
        status: nextStatus,
        reportingMode: nextMode,
        billingProvider: nextProvider,
        providerCustomerId: patch.providerCustomerId,
        providerSubscriptionId: patch.providerSubscriptionId,
        currentPeriodEnd: updated.currentPeriodEnd,
      });
    } catch (err) {
      console.error('Failed to persist subscription to NeonDB:', err instanceof Error ? err.message : err);
    }
  }

  if (useCloudStorage() && isUpstashConfigured()) {
    try {
      await redisSetPlan(ownerId, {
        tier: nextTier,
        billingCycle: nextCycle,
        reportingMode: nextMode,
        status: nextStatus,
        billingProvider: nextProvider,
        updatedAt: now,
      });
    } catch {
      // Non-fatal cache update
    }
  }

  store.planByOwner[ownerId] = updated;
  persistLocalStore();
  return updated;
}

/**
 * Copies a Free user's Upstash Redis workspace (keys, settings, projects, snapshots, alerts)
 * into NeonDB Postgres when upgrading to Pro so zero data is lost.
 */
export async function migrateUserFromUpstashToNeon(ownerId: string, ownerEmail: string): Promise<{
  projectsMigrated: number;
  snapshotsMigrated: number;
  keysMigrated: number;
  notificationsMigrated: number;
}> {
  if (!isUpstashConfigured() || !isNeonConfigured()) {
    return { projectsMigrated: 0, snapshotsMigrated: 0, keysMigrated: 0, notificationsMigrated: 0 };
  }
  await neonEnsureUser({ userId: ownerId, email: ownerEmail });

  const [keys, settings, projectsWithKeys, snapshots, notifications] = await Promise.all([
    redisListRawApiKeys(ownerId),
    redisGetAlertSettings(ownerId, ownerEmail),
    redisListProjectsWithKeys(ownerId),
    redisListSnapshots(ownerId, 15),
    redisListNotifications(ownerId),
  ]);

  for (const k of keys) {
    await neonInsertApiKey(k);
  }
  await neonSaveAlertSettings(ownerId, settings, ownerEmail);

  const snapMap = new Map(snapshots.map((s) => [s.id, s]));
  let snapshotsMigrated = 0;
  for (const { projectKey, project: p } of projectsWithKeys) {
    const snap = snapMap.get(p.snapshotId);
    if (!snap) continue;
    await neonUpsertProjectAndSnapshot({
      ownerId,
      ownerEmail,
      projectKey: projectKey || deriveProjectKey({ projectName: p.projectName }),
      project: p,
      snapshot: snap,
      retentionDays: 90,
    });
    snapshotsMigrated++;
  }

  for (const n of notifications) {
    await neonInsertNotification(n);
  }

  return {
    projectsMigrated: projectsWithKeys.length,
    snapshotsMigrated,
    keysMigrated: keys.length,
    notificationsMigrated: notifications.length,
  };
}

// =========================================================
// API Keys (Per-owner, SHA-256 hashed, NO global eviction)
// =========================================================
export async function createApiKey(ownerId: string, ownerEmail: string, label: string): Promise<{
  rawKey: string;
  publicRecord: HubApiKeyPublic;
}> {
  const random = crypto.randomBytes(24).toString('base64url');
  const rawKey = `wdw_live_${random}`;
  const prefix = `${rawKey.slice(0, 14)}…${rawKey.slice(-4)}`;
  const now = new Date().toISOString();
  const id = `key_${crypto.randomBytes(8).toString('hex')}`;
  const record: StoredApiKey = {
    id,
    ownerId,
    ownerEmail,
    label: label.trim().slice(0, 80) || 'CLI Token',
    prefix,
    hash: hashKey(rawKey),
    createdAt: now,
    lastUsedAt: null,
    revoked: false,
  };

  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) {
    await neonInsertApiKey(record);
  } else if (shouldUseUpstashForTier(plan.tier)) {
    await redisSaveApiKey(record);
  } else {
    store.apiKeys.unshift(record);
    // Prune strictly per owner instead of globally across all users
    const ownerKeys = store.apiKeys.filter((k) => k.ownerId === ownerId);
    if (ownerKeys.length > MAX_LOCAL_KEYS_PER_OWNER) {
      const keepIds = new Set(ownerKeys.slice(0, MAX_LOCAL_KEYS_PER_OWNER).map((k) => k.id));
      store.apiKeys = store.apiKeys.filter((k) => k.ownerId !== ownerId || keepIds.has(k.id));
    }
    persistLocalStore();
  }

  return {
    rawKey,
    publicRecord: {
      id: record.id,
      label: record.label,
      prefix: record.prefix,
      createdAt: record.createdAt,
      lastUsedAt: record.lastUsedAt,
      revoked: record.revoked,
    },
  };
}

export async function listApiKeys(ownerId: string): Promise<HubApiKeyPublic[]> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) return neonListApiKeys(ownerId);
  if (shouldUseUpstashForTier(plan.tier)) return redisListApiKeys(ownerId);
  return store.apiKeys
    .filter((k) => k.ownerId === ownerId)
    .map((k) => ({
      id: k.id,
      label: k.label,
      prefix: k.prefix,
      createdAt: k.createdAt,
      lastUsedAt: k.lastUsedAt,
      revoked: k.revoked,
    }));
}

export async function revokeApiKey(ownerId: string, keyId: string): Promise<boolean> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) return neonRevokeApiKey(ownerId, keyId);
  if (shouldUseUpstashForTier(plan.tier)) return redisRevokeApiKey(ownerId, keyId);
  const found = store.apiKeys.find((k) => k.id === keyId && k.ownerId === ownerId);
  if (!found) return false;
  found.revoked = true;
  persistLocalStore();
  return true;
}

// =========================================================
// CLI Device Login Flow (Upstash Redis TTL + Memory Fallback)
// =========================================================
function pruneExpiredDeviceSessions() {
  const now = Date.now();
  for (const [code, session] of deviceSessions.entries()) {
    if (now > session.expiresAt) {
      deviceSessions.delete(code);
      deviceUserCodes.delete(session.userCode);
    }
  }
}

export async function startDeviceLogin() {
  const deviceCode = crypto.randomBytes(18).toString('hex');
  const userCode = `WDW-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const now = Date.now();
  const session: StoredDeviceSession = {
    deviceCode,
    userCode,
    ownerId: null,
    ownerEmail: null,
    status: 'pending',
    createdAt: now,
    expiresAt: now + DEVICE_TTL_SECONDS * 1000,
    issuedKeyOnce: null,
    issuedKeyPrefix: null,
  };

  const saved =
    (await redisSetJson(`nw:dev:${deviceCode}`, session, DEVICE_TTL_SECONDS)) &&
    (await redisSetJson(`nw:devcode:${userCode}`, { deviceCode }, DEVICE_TTL_SECONDS));

  if (!saved) {
    pruneExpiredDeviceSessions();
    deviceSessions.set(deviceCode, session);
    deviceUserCodes.set(userCode, deviceCode);
  }

  return {
    deviceCode,
    userCode,
    expiresInSeconds: DEVICE_TTL_SECONDS,
    intervalSeconds: 3,
  };
}

export async function approveDeviceLogin(
  userCode: string,
  ownerId: string,
  ownerEmail: string
): Promise<{ ok: boolean; prefix?: string; error?: string }> {
  const normalized = userCode.trim().toUpperCase();
  const now = Date.now();

  let session: StoredDeviceSession | null = null;
  let fromRedis = false;

  const codeRef = await redisGetJson<{ deviceCode: string }>(`nw:devcode:${normalized}`);
  if (codeRef?.deviceCode) {
    session = await redisGetJson<StoredDeviceSession>(`nw:dev:${codeRef.deviceCode}`);
    fromRedis = Boolean(session);
  }

  if (!session) {
    pruneExpiredDeviceSessions();
    const mappedCode = deviceUserCodes.get(normalized);
    if (mappedCode) session = deviceSessions.get(mappedCode) || null;
  }

  if (!session) {
    return { ok: false, error: 'Device code not found. Double-check the code printed by `next-depwatcher login`.' };
  }
  if (now > session.expiresAt) {
    return { ok: false, error: 'This CLI device code has expired. Re-run `next-depwatcher login`.' };
  }
  if (session.status !== 'pending') {
    return { ok: false, error: 'This device code has already been authorized.' };
  }

  const { rawKey, publicRecord } = await createApiKey(ownerId, ownerEmail, `CLI Login (${normalized})`);
  session.ownerId = ownerId;
  session.ownerEmail = ownerEmail;
  session.status = 'approved';
  session.issuedKeyOnce = rawKey;
  session.issuedKeyPrefix = publicRecord.prefix;

  if (fromRedis) {
    const remainingSec = Math.max(30, Math.ceil((session.expiresAt - now) / 1000));
    await redisSetJson(`nw:dev:${session.deviceCode}`, session, remainingSec);
    await redisDel(`nw:devcode:${normalized}`);
  }

  return { ok: true, prefix: publicRecord.prefix };
}

export async function pollDeviceLogin(deviceCode: string): Promise<{
  status: 'pending' | 'approved' | 'expired' | 'not_found';
  apiKey?: string;
  email?: string;
  prefix?: string;
}> {
  let s = await redisGetJson<StoredDeviceSession>(`nw:dev:${deviceCode}`);
  const fromRedis = Boolean(s);
  if (!s) {
    pruneExpiredDeviceSessions();
    s = deviceSessions.get(deviceCode) || null;
  }
  if (!s) return { status: 'not_found' };
  if (Date.now() > s.expiresAt) {
    if (fromRedis) await redisDel(`nw:dev:${deviceCode}`);
    deviceSessions.delete(deviceCode);
    deviceUserCodes.delete(s.userCode);
    return { status: 'expired' };
  }
  if (s.status === 'approved' && s.issuedKeyOnce) {
    const apiKey = s.issuedKeyOnce;
    const email = s.ownerEmail || undefined;
    const prefix = s.issuedKeyPrefix || undefined;
    if (fromRedis) {
      await redisDel(`nw:dev:${deviceCode}`);
    } else {
      deviceSessions.delete(deviceCode);
      deviceUserCodes.delete(s.userCode);
    }
    return { status: 'approved', apiKey, email, prefix };
  }
  return { status: s.status === 'consumed' ? 'expired' : 'pending' };
}

// =========================================================
// Short-lived Single-Use SSE Tickets (No ID Tokens in Query Strings)
// =========================================================
export async function issueSseTicket(caller: VerifiedCaller): Promise<string> {
  const ticket = crypto.randomBytes(24).toString('base64url');
  const payload = { uid: caller.uid, email: caller.email, authType: caller.authType };
  const saved = await redisSetJson(`nw:sse:${ticket}`, payload, SSE_TICKET_TTL_SECONDS);
  if (!saved) {
    const now = Date.now();
    for (const [k, v] of sseTickets.entries()) {
      if (v.expiresAt <= now) sseTickets.delete(k);
    }
    sseTickets.set(ticket, { ...payload, expiresAt: now + SSE_TICKET_TTL_SECONDS * 1000 });
  }
  return ticket;
}

export async function consumeSseTicket(ticket: string | undefined): Promise<VerifiedCaller | null> {
  if (!ticket || ticket.length < 16) return null;
  const fromRedis = await redisGetDelJson<{ uid: string; email: string; authType: VerifiedCaller['authType'] }>(`nw:sse:${ticket}`);
  if (fromRedis?.uid) {
    return { uid: fromRedis.uid, email: fromRedis.email, authType: fromRedis.authType, emailVerified: true };
  }
  const entry = sseTickets.get(ticket);
  if (!entry) return null;
  sseTickets.delete(ticket);
  if (Date.now() > entry.expiresAt) return null;
  return { uid: entry.uid, email: entry.email, authType: entry.authType, emailVerified: true };
}

// =========================================================
// Alert Settings, SSE Broadcast & Email Dispatch
// =========================================================
export async function getAlertSettings(ownerId: string, fallbackEmail: string): Promise<HubAlertSettings> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) return neonGetAlertSettings(ownerId, fallbackEmail);
  if (shouldUseUpstashForTier(plan.tier)) return redisGetAlertSettings(ownerId, fallbackEmail);
  return (
    store.settingsByOwner[ownerId] || {
      alertEmail: fallbackEmail,
      emailAlertsEnabled: true,
      popupAlertsEnabled: true,
      minAlertSeverity: 'HIGH',
    }
  );
}

export async function updateAlertSettings(
  ownerId: string,
  patch: Partial<HubAlertSettings>,
  fallbackEmail: string
): Promise<HubAlertSettings> {
  const curr = await getAlertSettings(ownerId, fallbackEmail);
  const next: HubAlertSettings = {
    alertEmail: typeof patch.alertEmail === 'string' ? patch.alertEmail.trim().slice(0, 254) : curr.alertEmail,
    emailAlertsEnabled: typeof patch.emailAlertsEnabled === 'boolean' ? patch.emailAlertsEnabled : curr.emailAlertsEnabled,
    popupAlertsEnabled: typeof patch.popupAlertsEnabled === 'boolean' ? patch.popupAlertsEnabled : curr.popupAlertsEnabled,
    minAlertSeverity:
      patch.minAlertSeverity === 'CRITICAL' ||
      patch.minAlertSeverity === 'HIGH' ||
      patch.minAlertSeverity === 'MODERATE' ||
      patch.minAlertSeverity === 'ALL'
        ? patch.minAlertSeverity
        : curr.minAlertSeverity,
  };

  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) {
    await neonSaveAlertSettings(ownerId, next, fallbackEmail);
  } else if (shouldUseUpstashForTier(plan.tier)) {
    await redisSaveAlertSettings(ownerId, next);
  } else {
    store.settingsByOwner[ownerId] = next;
    persistLocalStore();
  }
  return next;
}

export function registerSseListener(ownerId: string, listener: SseListener): () => void {
  const set = sseListeners.get(ownerId) || new Set<SseListener>();
  set.add(listener);
  sseListeners.set(ownerId, set);
  return () => {
    set.delete(listener);
    if (set.size === 0) sseListeners.delete(ownerId);
  };
}

export function broadcastEvent(ownerId: string, event: string, payload: unknown) {
  const set = sseListeners.get(ownerId);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(event, payload);
    } catch {
      set.delete(listener);
    }
  }
}

export function isEmailProviderConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim());
}

async function dispatchAlertEmail(to: string, subject: string, bodyText: string): Promise<'sent' | 'queued-local' | 'failed'> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || !to || !to.includes('@')) {
    return 'queued-local';
  }
  const from = process.env.ALERT_FROM_EMAIL?.trim() || 'next-depwatcher Alerts <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text: bodyText,
      }),
    });
    return res.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

function severityRank(s: string): number {
  if (s === 'CRITICAL') return 4;
  if (s === 'HIGH') return 3;
  if (s === 'MODERATE') return 2;
  if (s === 'LOW') return 1;
  return 0;
}

// =========================================================
// Projects, Snapshots & Notifications
// =========================================================
export async function recordIngestedSnapshot(
  ownerId: string,
  ownerEmail: string,
  snapshot: ScanSnapshot,
  options?: { repoFullName?: string | null }
): Promise<{
  project: HubConnectedProject;
  notification: HubNotification;
}> {
  const now = new Date().toISOString();
  const hiddenCount = snapshot.hiddenDependencies?.length ?? 0;
  const projectKey = deriveProjectKey({ repoFullName: options?.repoFullName, projectName: snapshot.projectName });
  const projectId = deriveProjectId({ repoFullName: options?.repoFullName, projectName: snapshot.projectName });

  const project: HubConnectedProject = {
    id: projectId,
    projectName: snapshot.projectName,
    label: snapshot.label,
    framework: snapshot.framework || 'unknown',
    sourceType: snapshot.sourceType,
    riskScore: snapshot.summary.projectRiskScore,
    vulnCount: snapshot.summary.totalVulnerabilities,
    hiddenDepCount: hiddenCount,
    totalDeps: snapshot.summary.totalDependencies,
    lastSyncedAt: now,
    snapshotId: snapshot.id,
  };

  const plan = await getUserPlan(ownerId);
  const planDef = getPlanDefinition(plan.tier);

  if (shouldUseNeonForTier(plan.tier)) {
    await neonUpsertProjectAndSnapshot({
      ownerId,
      ownerEmail,
      projectKey,
      repoFullName: options?.repoFullName,
      project,
      snapshot,
      retentionDays: planDef.limits.retentionDays,
    });
  } else if (shouldUseUpstashForTier(plan.tier)) {
    await redisUpsertProjectAndSnapshot({ ownerId, projectKey, project, snapshot });
  } else {
    const existingList = store.projectsByOwner[ownerId] || [];
    store.projectsByOwner[ownerId] = [project, ...existingList.filter((p) => p.id !== projectId)].slice(0, 100);
    store.projectKeyById[projectId] = projectKey;
    store.snapshotsById[snapshot.id] = { ownerId, projectId, scannedAt: snapshot.scannedAt || now, snapshot };

    // Per-owner retention & snapshot cap (never evict another user's snapshots!)
    const cutoffMs = Date.now() - planDef.limits.retentionDays * 86400 * 1000;
    const ownerEntries = Object.entries(store.snapshotsById)
      .filter(([, entry]) => entry.ownerId === ownerId)
      .sort((a, b) => b[1].scannedAt.localeCompare(a[1].scannedAt));

    for (let i = 0; i < ownerEntries.length; i++) {
      const [sid, entry] = ownerEntries[i];
      const ts = Date.parse(entry.scannedAt) || 0;
      if (i >= MAX_LOCAL_SNAPSHOTS_PER_OWNER || (ts > 0 && ts < cutoffMs)) {
        delete store.snapshotsById[sid];
      }
    }
  }

  const highest: HubNotification['severity'] =
    snapshot.summary.bySeverity.CRITICAL > 0
      ? 'CRITICAL'
      : snapshot.summary.bySeverity.HIGH > 0
        ? 'HIGH'
        : snapshot.summary.bySeverity.MODERATE > 0 || hiddenCount > 0
          ? 'MODERATE'
          : snapshot.summary.totalVulnerabilities > 0
            ? 'LOW'
            : 'INFO';

  const title =
    snapshot.summary.bySeverity.CRITICAL > 0
      ? `${snapshot.summary.bySeverity.CRITICAL} Critical advisories in ${snapshot.projectName}`
      : snapshot.summary.totalVulnerabilities > 0 || hiddenCount > 0
        ? `${snapshot.projectName}: ${snapshot.summary.totalVulnerabilities} advisories, ${hiddenCount} hidden deps`
        : `${snapshot.projectName} synced cleanly`;

  const message =
    `Source: ${snapshot.sourceType} · ${snapshot.summary.totalDependencies} deps · Risk ${snapshot.summary.projectRiskScore}/100` +
    (hiddenCount > 0 ? ` · ${hiddenCount} hidden/phantom or script findings detected.` : '.');

  const settings = await getAlertSettings(ownerId, ownerEmail);
  const thresholdRank =
    settings.minAlertSeverity === 'CRITICAL'
      ? 4
      : settings.minAlertSeverity === 'HIGH'
        ? 3
        : settings.minAlertSeverity === 'MODERATE'
          ? 2
          : 0;

  const subject = `[next-depwatcher ${highest}] ${title}`;
  const body =
    `next-depwatcher Dependency Alert\n` +
    `Project: ${snapshot.projectName} (${snapshot.framework || 'node'})\n` +
    `Risk Score: ${snapshot.summary.projectRiskScore}/100\n` +
    `Vulnerabilities: ${snapshot.summary.totalVulnerabilities} (Critical: ${snapshot.summary.bySeverity.CRITICAL}, High: ${snapshot.summary.bySeverity.HIGH})\n` +
    `Hidden Dependencies Detected: ${hiddenCount}\n` +
    `Scanned At: ${now}\n\n` +
    `Open your next-depwatcher dashboard to inspect the 3D dependency graph and AI-assisted upgrade path.`;

  let emailStatus: HubNotification['emailStatus'] = 'disabled';
  if (settings.emailAlertsEnabled && severityRank(highest) >= thresholdRank) {
    emailStatus = await dispatchAlertEmail(settings.alertEmail || ownerEmail, subject, body);
  }

  const notification: HubNotification = {
    id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
    ownerId,
    projectId,
    projectName: snapshot.projectName,
    severity: highest,
    title,
    message,
    emailStatus,
    emailTarget: settings.alertEmail || ownerEmail,
    emailPreviewSubject: subject,
    emailPreviewBody: body,
    read: false,
    createdAt: now,
  };

  if (shouldUseNeonForTier(plan.tier)) {
    await neonInsertNotification(notification);
  } else if (shouldUseUpstashForTier(plan.tier)) {
    await redisInsertNotification(notification);
  } else {
    store.notifications.unshift(notification);
    const ownerNotifs = store.notifications.filter((n) => n.ownerId === ownerId);
    if (ownerNotifs.length > MAX_LOCAL_NOTIFS_PER_OWNER) {
      const keepIds = new Set(ownerNotifs.slice(0, MAX_LOCAL_NOTIFS_PER_OWNER).map((n) => n.id));
      store.notifications = store.notifications.filter((n) => n.ownerId !== ownerId || keepIds.has(n.id));
    }
    persistLocalStore();
  }

  broadcastEvent(ownerId, 'scan_ingested', { project, notification, snapshot });
  return { project, notification };
}

export async function sendManualAlertEmail(
  ownerId: string,
  _ownerEmail: string,
  toEmail: string,
  subject: string,
  body: string
) {
  const status = await dispatchAlertEmail(toEmail, subject, body);
  const notification: HubNotification = {
    id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
    ownerId,
    projectId: null,
    projectName: 'Alert Channel Test',
    severity: 'INFO',
    title: status === 'sent' ? `Test email sent to ${toEmail}` : `Test alert queued for ${toEmail}`,
    message:
      status === 'sent'
        ? 'Your configured email delivery provider accepted the alert message.'
        : 'Add RESEND_API_KEY in server secrets to deliver alerts directly to your inbox.',
    emailStatus: status,
    emailTarget: toEmail,
    emailPreviewSubject: subject,
    emailPreviewBody: body,
    read: false,
    createdAt: new Date().toISOString(),
  };

  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) {
    await neonInsertNotification(notification);
  } else if (shouldUseUpstashForTier(plan.tier)) {
    await redisInsertNotification(notification);
  } else {
    store.notifications.unshift(notification);
    persistLocalStore();
  }

  broadcastEvent(ownerId, 'notification', { notification });
  return notification;
}

// =========================================================
// Daily AI Usage Counters (Tier-aligned + Atomic Reserve/Refund)
// =========================================================
export async function getDailyAiCount(ownerId: string): Promise<number> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) {
    try {
      return await neonGetDailyUsage(ownerId, 'ai_calls');
    } catch {
      // fall through
    }
  }
  if (useCloudStorage() && isUpstashConfigured()) {
    try {
      const val = await redisGetDailyUsage(ownerId, 'ai_calls');
      if (val !== null) return val;
    } catch {
      // fall through
    }
  }
  const rec = store.aiUsageByOwner[ownerId];
  if (!rec || rec.date !== todayUtcKey()) return 0;
  return rec.count;
}

export async function incrementDailyAiCount(ownerId: string): Promise<number> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) {
    try {
      return await neonIncrementDailyUsage(ownerId, 'ai_calls');
    } catch {
      // fall through
    }
  }
  if (useCloudStorage() && isUpstashConfigured()) {
    try {
      const val = await redisIncrementDailyUsage(ownerId, 'ai_calls');
      if (val !== null) return val;
    } catch {
      // fall through
    }
  }
  const date = todayUtcKey();
  const prev = store.aiUsageByOwner[ownerId];
  const nextCount = prev && prev.date === date ? prev.count + 1 : 1;
  store.aiUsageByOwner[ownerId] = { date, count: nextCount };
  persistLocalStore();
  return nextCount;
}

const GLOBAL_AI_BUCKET = '__global__';
let globalDailyAiLocal = { date: '', count: 0 };

export function getGlobalDailyAiLimit(): number | null {
  if (isSelfHostMode()) return null;
  const raw = process.env.GLOBAL_DAILY_AI_LIMIT;
  if (raw === undefined || raw.trim() === '') return 500;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

async function incrementGlobalAiCount(): Promise<number> {
  if (useCloudStorage() && isUpstashConfigured()) {
    try {
      const val = await redisIncrementDailyUsage(GLOBAL_AI_BUCKET, 'ai_calls');
      if (val !== null) return val;
    } catch {
      // fall through
    }
  }
  const date = todayUtcKey();
  if (globalDailyAiLocal.date !== date) {
    globalDailyAiLocal = { date, count: 1 };
  } else {
    globalDailyAiLocal.count += 1;
  }
  return globalDailyAiLocal.count;
}

async function decrementGlobalAiCount(): Promise<void> {
  if (useCloudStorage() && isUpstashConfigured()) {
    try {
      await redisDecrementDailyUsage(GLOBAL_AI_BUCKET, 'ai_calls');
      return;
    } catch {
      // fall through
    }
  }
  const date = todayUtcKey();
  if (globalDailyAiLocal.date === date && globalDailyAiLocal.count > 0) {
    globalDailyAiLocal.count -= 1;
  }
}

export async function refundDailyAiCount(ownerId: string): Promise<void> {
  if (getGlobalDailyAiLimit() !== null) {
    await decrementGlobalAiCount().catch(() => {});
  }
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) {
    try {
      await neonDecrementDailyUsage(ownerId, 'ai_calls');
      return;
    } catch {
      // fall through
    }
  }
  if (useCloudStorage() && isUpstashConfigured()) {
    try {
      await redisDecrementDailyUsage(ownerId, 'ai_calls');
      return;
    } catch {
      // fall through
    }
  }
  const date = todayUtcKey();
  const prev = store.aiUsageByOwner[ownerId];
  if (prev && prev.date === date && prev.count > 0) {
    store.aiUsageByOwner[ownerId] = { date, count: prev.count - 1 };
    persistLocalStore();
  }
}

/**
 * Atomically reserves one daily AI call slot (per-user AND global SaaS budget cap)
 * before invoking Gemini so concurrent requests cannot exceed free-tier infrastructure
 * budgets. Call `refundDailyAiCount()` if the downstream AI call fails.
 */
export async function reserveDailyAiCall(ownerId: string, tier: PlanTier): Promise<{
  allowed: boolean;
  limit: number | null;
  current: number;
  remaining: number | null;
  upgradeTo: PlanTier | null;
  globalCapHit?: boolean;
}> {
  const limit = getPlanDefinition(tier).limits.dailyAiCallsLimit;
  const globalLimit = getGlobalDailyAiLimit();

  const countAfterReserve = await incrementDailyAiCount(ownerId);
  if (limit !== null && countAfterReserve > limit) {
    const plan = await getUserPlan(ownerId);
    if (shouldUseNeonForTier(plan.tier)) await neonDecrementDailyUsage(ownerId, 'ai_calls').catch(() => {});
    else if (useCloudStorage() && isUpstashConfigured()) await redisDecrementDailyUsage(ownerId, 'ai_calls').catch(() => {});
    else {
      const date = todayUtcKey();
      const prev = store.aiUsageByOwner[ownerId];
      if (prev && prev.date === date && prev.count > 0) {
        store.aiUsageByOwner[ownerId] = { date, count: prev.count - 1 };
        persistLocalStore();
      }
    }
    return {
      allowed: false,
      limit,
      current: Math.max(0, countAfterReserve - 1),
      remaining: 0,
      upgradeTo: tier === 'free' ? 'pro' : null,
    };
  }

  if (globalLimit !== null) {
    const globalAfter = await incrementGlobalAiCount();
    if (globalAfter > globalLimit) {
      await refundDailyAiCount(ownerId);
      return {
        allowed: false,
        limit: globalLimit,
        current: Math.max(0, globalAfter - 1),
        remaining: 0,
        upgradeTo: null,
        globalCapHit: true,
      };
    }
  }

  return {
    allowed: true,
    limit,
    current: countAfterReserve,
    remaining: limit === null ? null : Math.max(0, limit - countAfterReserve),
    upgradeTo: null,
  };
}

// =========================================================
// Read / Delete Queries (Always Newest-First)
// =========================================================
export async function getOwnerProjects(ownerId: string): Promise<HubConnectedProject[]> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) return neonListProjects(ownerId);
  if (shouldUseUpstashForTier(plan.tier)) return redisListProjects(ownerId);
  return [...(store.projectsByOwner[ownerId] || [])].sort((a, b) => b.lastSyncedAt.localeCompare(a.lastSyncedAt));
}

export async function deleteOwnerProject(ownerId: string, projectId: string): Promise<boolean> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) return neonDeleteProject(ownerId, projectId);
  if (shouldUseUpstashForTier(plan.tier)) return redisDeleteProject(ownerId, projectId);

  const list = store.projectsByOwner[ownerId] || [];
  const next = list.filter((p) => p.id !== projectId);
  if (next.length === list.length) return false;
  store.projectsByOwner[ownerId] = next;
  delete store.projectKeyById[projectId];
  for (const [sid, entry] of Object.entries(store.snapshotsById)) {
    if (entry.ownerId === ownerId && entry.projectId === projectId) {
      delete store.snapshotsById[sid];
    }
  }
  persistLocalStore();
  return true;
}

export async function getOwnerSnapshots(ownerId: string, limit = 40): Promise<ScanSnapshot[]> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) return neonListSnapshots(ownerId, limit);
  if (shouldUseUpstashForTier(plan.tier)) return redisListSnapshots(ownerId, limit);
  return Object.values(store.snapshotsById)
    .filter((entry) => entry.ownerId === ownerId)
    .sort((a, b) => (b.scannedAt || b.snapshot.scannedAt).localeCompare(a.scannedAt || a.snapshot.scannedAt))
    .slice(0, limit)
    .map((entry) => entry.snapshot);
}

export async function getOwnerSnapshotById(ownerId: string, snapshotId: string): Promise<ScanSnapshot | null> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) return neonGetSnapshotById(ownerId, snapshotId);
  if (shouldUseUpstashForTier(plan.tier)) return redisGetSnapshotById(ownerId, snapshotId);
  const entry = store.snapshotsById[snapshotId];
  if (!entry || entry.ownerId !== ownerId) return null;
  return entry.snapshot;
}

export async function getOwnerNotifications(ownerId: string): Promise<HubNotification[]> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) return neonListNotifications(ownerId, 50);
  if (shouldUseUpstashForTier(plan.tier)) return redisListNotifications(ownerId);
  return store.notifications.filter((n) => n.ownerId === ownerId).slice(0, 50);
}

export async function hasOwnerProject(
  ownerId: string,
  projectNameOrRepo: string,
  repoFullName?: string | null
): Promise<boolean> {
  const projectKey = deriveProjectKey({ repoFullName, projectName: projectNameOrRepo });
  const projectId = deriveProjectId({ repoFullName, projectName: projectNameOrRepo });
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) return neonHasProject(ownerId, projectKey);
  if (shouldUseUpstashForTier(plan.tier)) return redisHasProject(ownerId, projectKey);
  return (store.projectsByOwner[ownerId] || []).some((p) => p.id === projectId);
}

export async function getHubState(ownerId: string, ownerEmail: string) {
  const [projects, snapshots, notifications, apiKeys, settings, plan] = await Promise.all([
    getOwnerProjects(ownerId),
    getOwnerSnapshots(ownerId, 12),
    getOwnerNotifications(ownerId),
    listApiKeys(ownerId),
    getAlertSettings(ownerId, ownerEmail),
    getUserPlan(ownerId),
  ]);

  return {
    projects,
    snapshots,
    notifications,
    apiKeys,
    settings,
    plan,
    emailProviderConfigured: isEmailProviderConfigured(),
  };
}

export async function markNotificationRead(ownerId: string, notificationId: string | 'all'): Promise<number> {
  const plan = await getUserPlan(ownerId);
  if (shouldUseNeonForTier(plan.tier)) return neonMarkNotificationsRead(ownerId, notificationId);
  if (shouldUseUpstashForTier(plan.tier)) return redisMarkNotificationsRead(ownerId, notificationId);
  let changed = 0;
  for (const n of store.notifications) {
    if (n.ownerId !== ownerId) continue;
    if ((notificationId === 'all' || n.id === notificationId) && !n.read) {
      n.read = true;
      changed++;
    }
  }
  if (changed > 0) persistLocalStore();
  return changed;
}
