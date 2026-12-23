import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Response } from 'express';
import type {
  HubAlertSettings,
  HubApiKeyPublic,
  HubConnectedProject,
  HubNotification,
  ScanSnapshot,
} from '../src/shared/types.ts';
import {
  DEFAULT_BILLING_CYCLE,
  DEFAULT_PLAN_TIER,
  DEFAULT_REPORTING_MODE,
  normalizeBillingCycle,
  normalizePlanTier,
  normalizeReportingMode,
  type BillingCycle,
  type PlanTier,
  type ReportingMode,
} from '../src/shared/plans.ts';

export interface StoredUserPlan {
  tier: PlanTier;
  billingCycle: BillingCycle;
  reportingMode: ReportingMode;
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

interface HubStore {
  apiKeys: StoredApiKey[];
  notifications: HubNotification[];
  settingsByOwner: Record<string, HubAlertSettings>;
  projectsByOwner: Record<string, HubConnectedProject[]>;
  snapshotsById: Record<string, { ownerId: string; snapshot: ScanSnapshot }>;
  planByOwner: Record<string, StoredUserPlan>;
  aiUsageByOwner: Record<string, { date: string; count: number }>;
}

const STORE_DIR = path.resolve(process.cwd(), '.cache');
const STORE_PATH = path.join(STORE_DIR, 'widway_hub.json');
const DEVICE_TTL_MS = 10 * 60 * 1000;

const deviceSessions = new Map<string, StoredDeviceSession>();
const sseClients = new Map<string, Set<Response>>();

function loadStore(): HubStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<HubStore>;
      return {
        apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        settingsByOwner: parsed.settingsByOwner && typeof parsed.settingsByOwner === 'object' ? parsed.settingsByOwner : {},
        projectsByOwner: parsed.projectsByOwner && typeof parsed.projectsByOwner === 'object' ? parsed.projectsByOwner : {},
        snapshotsById: parsed.snapshotsById && typeof parsed.snapshotsById === 'object' ? parsed.snapshotsById : {},
        planByOwner: parsed.planByOwner && typeof parsed.planByOwner === 'object' ? parsed.planByOwner : {},
        aiUsageByOwner: parsed.aiUsageByOwner && typeof parsed.aiUsageByOwner === 'object' ? parsed.aiUsageByOwner : {},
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
    snapshotsById: {},
    planByOwner: {},
    aiUsageByOwner: {},
  };
}

let store: HubStore = loadStore();

function persistStore() {
  try {
    fs.mkdirSync(STORE_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only runtimes
  }
}

function hashKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getFirebaseWebApiKey(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
    return typeof cfg.apiKey === 'string' && cfg.apiKey.trim() ? cfg.apiKey.trim() : null;
  } catch {
    return null;
  }
}

export interface VerifiedCaller {
  uid: string;
  email: string;
  authType: 'firebase' | 'apikey' | 'preview' | 'github';
}

/**
 * Verifies Authorization Bearer tokens strictly:
 * 1. API keys starting with "wdw_live_" checked against SHA-256 hashes with timingSafeEqual
 * 2. Firebase ID tokens verified directly with Google Identity Toolkit (no IAM required)
 * 3. Explicit X-Widway-Preview-User header allowed strictly for isolated "preview-local" workspace
 */
export async function verifyCaller(
  authHeader: string | undefined,
  previewHeader: string | undefined
): Promise<VerifiedCaller | null> {
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.startsWith('wdw_live_')) {
      const incomingHash = hashKey(token);
      const found = store.apiKeys.find((k) => !k.revoked && timingSafeHexEqual(k.hash, incomingHash));
      if (found) {
        found.lastUsedAt = new Date().toISOString();
        persistStore();
        return { uid: found.ownerId, email: found.ownerEmail, authType: 'apikey' };
      }
      return null;
    }

    const fbKey = getFirebaseWebApiKey();
    if (fbKey && token.length > 40) {
      try {
        const res = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: token }),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
          };
          const u = data.users?.[0];
          if (u?.localId && u?.email) {
            return { uid: u.localId, email: u.email, authType: 'firebase' };
          }
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  if (previewHeader === 'preview-local') {
    return { uid: 'preview-local', email: 'preview@local.wid-way.dev', authType: 'preview' };
  }

  return null;
}

export function createApiKey(ownerId: string, ownerEmail: string, label: string): {
  rawKey: string;
  publicRecord: HubApiKeyPublic;
} {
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
  store.apiKeys.unshift(record);
  if (store.apiKeys.length > 200) store.apiKeys = store.apiKeys.slice(0, 200);
  persistStore();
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

export function listApiKeys(ownerId: string): HubApiKeyPublic[] {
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

export function revokeApiKey(ownerId: string, keyId: string): boolean {
  const found = store.apiKeys.find((k) => k.id === keyId && k.ownerId === ownerId);
  if (!found) return false;
  found.revoked = true;
  persistStore();
  return true;
}

export function startDeviceLogin() {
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
    expiresAt: now + DEVICE_TTL_MS,
    issuedKeyOnce: null,
    issuedKeyPrefix: null,
  };
  deviceSessions.set(deviceCode, session);
  return {
    deviceCode,
    userCode,
    expiresInSeconds: Math.floor(DEVICE_TTL_MS / 1000),
    intervalSeconds: 3,
  };
}

export function approveDeviceLogin(userCode: string, ownerId: string, ownerEmail: string): { ok: boolean; prefix?: string; error?: string } {
  const normalized = userCode.trim().toUpperCase();
  const now = Date.now();
  for (const s of deviceSessions.values()) {
    if (s.userCode === normalized) {
      if (now > s.expiresAt) {
        s.status = 'expired';
        return { ok: false, error: 'This CLI device code has expired. Re-run `widway login`.' };
      }
      if (s.status !== 'pending') {
        return { ok: false, error: 'This device code has already been authorized.' };
      }
      const { rawKey, publicRecord } = createApiKey(ownerId, ownerEmail, `CLI Login (${normalized})`);
      s.ownerId = ownerId;
      s.ownerEmail = ownerEmail;
      s.status = 'approved';
      s.issuedKeyOnce = rawKey;
      s.issuedKeyPrefix = publicRecord.prefix;
      return { ok: true, prefix: publicRecord.prefix };
    }
  }
  return { ok: false, error: 'Device code not found. Double-check the code printed by `widway login`.' };
}

export function pollDeviceLogin(deviceCode: string): {
  status: 'pending' | 'approved' | 'expired' | 'not_found';
  apiKey?: string;
  email?: string;
  prefix?: string;
} {
  const s = deviceSessions.get(deviceCode);
  if (!s) return { status: 'not_found' };
  if (Date.now() > s.expiresAt) {
    s.status = 'expired';
    s.issuedKeyOnce = null;
    return { status: 'expired' };
  }
  if (s.status === 'approved' && s.issuedKeyOnce) {
    const apiKey = s.issuedKeyOnce;
    s.issuedKeyOnce = null;
    s.status = 'consumed';
    return {
      status: 'approved',
      apiKey,
      email: s.ownerEmail || undefined,
      prefix: s.issuedKeyPrefix || undefined,
    };
  }
  return { status: s.status === 'consumed' ? 'expired' : 'pending' };
}

export function getAlertSettings(ownerId: string, fallbackEmail: string): HubAlertSettings {
  return (
    store.settingsByOwner[ownerId] || {
      alertEmail: fallbackEmail,
      emailAlertsEnabled: true,
      popupAlertsEnabled: true,
      minAlertSeverity: 'HIGH',
    }
  );
}

export function updateAlertSettings(ownerId: string, patch: Partial<HubAlertSettings>, fallbackEmail: string): HubAlertSettings {
  const curr = getAlertSettings(ownerId, fallbackEmail);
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
  store.settingsByOwner[ownerId] = next;
  persistStore();
  return next;
}

export function registerSseClient(ownerId: string, res: Response) {
  const set = sseClients.get(ownerId) || new Set<Response>();
  set.add(res);
  sseClients.set(ownerId, set);
  res.on('close', () => {
    set.delete(res);
    if (set.size === 0) sseClients.delete(ownerId);
  });
}

export function broadcastEvent(ownerId: string, event: string, payload: unknown) {
  const set = sseClients.get(ownerId);
  if (!set) return;
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    try {
      res.write(msg);
    } catch {
      set.delete(res);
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
  const from = process.env.ALERT_FROM_EMAIL?.trim() || 'next-watch Alerts <onboarding@resend.dev>';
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

export async function recordIngestedSnapshot(ownerId: string, ownerEmail: string, snapshot: ScanSnapshot): Promise<{
  project: HubConnectedProject;
  notification: HubNotification;
}> {
  const now = new Date().toISOString();
  const hiddenCount = snapshot.hiddenDependencies?.length ?? 0;
  const projectKey = snapshot.projectName.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 60) || 'project';
  const projectId = `proj_${projectKey}`;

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

  const existingList = store.projectsByOwner[ownerId] || [];
  store.projectsByOwner[ownerId] = [project, ...existingList.filter((p) => p.id !== projectId)].slice(0, 40);
  store.snapshotsById[snapshot.id] = { ownerId, snapshot };

  // Keep snapshot cache bounded
  const snapKeys = Object.keys(store.snapshotsById);
  if (snapKeys.length > 60) {
    delete store.snapshotsById[snapKeys[0]];
  }

  // Build notification alert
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

  const settings = getAlertSettings(ownerId, ownerEmail);
  const thresholdRank =
    settings.minAlertSeverity === 'CRITICAL'
      ? 4
      : settings.minAlertSeverity === 'HIGH'
        ? 3
        : settings.minAlertSeverity === 'MODERATE'
          ? 2
          : 0;

  const subject = `[next-watch ${highest}] ${title}`;
  const body =
    `next-watch Dependency Alert\n` +
    `Project: ${snapshot.projectName} (${snapshot.framework || 'node'})\n` +
    `Risk Score: ${snapshot.summary.projectRiskScore}/100\n` +
    `Vulnerabilities: ${snapshot.summary.totalVulnerabilities} (Critical: ${snapshot.summary.bySeverity.CRITICAL}, High: ${snapshot.summary.bySeverity.HIGH})\n` +
    `Hidden Dependencies Detected: ${hiddenCount}\n` +
    `Scanned At: ${now}\n\n` +
    `Open your next-watch dashboard to inspect the 3D dependency graph and AI-assisted upgrade path.`;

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

  store.notifications.unshift(notification);
  if (store.notifications.length > 250) store.notifications = store.notifications.slice(0, 250);
  persistStore();

  // Push real-time SSE alert to open dashboard sessions
  broadcastEvent(ownerId, 'scan_ingested', { project, notification, snapshot });

  return { project, notification };
}

export async function sendManualAlertEmail(ownerId: string, ownerEmail: string, toEmail: string, subject: string, body: string) {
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
  store.notifications.unshift(notification);
  persistStore();
  broadcastEvent(ownerId, 'notification', { notification });
  return notification;
}

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getDailyAiCount(ownerId: string): number {
  const rec = store.aiUsageByOwner[ownerId];
  if (!rec || rec.date !== todayUtcKey()) return 0;
  return rec.count;
}

export function incrementDailyAiCount(ownerId: string): number {
  const date = todayUtcKey();
  const prev = store.aiUsageByOwner[ownerId];
  const nextCount = prev && prev.date === date ? prev.count + 1 : 1;
  store.aiUsageByOwner[ownerId] = { date, count: nextCount };
  persistStore();
  return nextCount;
}

export function getOwnerProjects(ownerId: string): HubConnectedProject[] {
  return store.projectsByOwner[ownerId] || [];
}

export function getOwnerSnapshots(ownerId: string): ScanSnapshot[] {
  return Object.values(store.snapshotsById)
    .filter((entry) => entry.ownerId === ownerId)
    .map((entry) => entry.snapshot)
    .slice(0, 40);
}

export function getOwnerSnapshotById(ownerId: string, snapshotId: string): ScanSnapshot | null {
  const entry = store.snapshotsById[snapshotId];
  if (!entry || entry.ownerId !== ownerId) return null;
  return entry.snapshot;
}

export function getOwnerNotifications(ownerId: string): HubNotification[] {
  return store.notifications.filter((n) => n.ownerId === ownerId).slice(0, 50);
}

export function hasOwnerProject(ownerId: string, projectName: string): boolean {
  const projectKey = projectName.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 60) || 'project';
  const projectId = `proj_${projectKey}`;
  return (store.projectsByOwner[ownerId] || []).some((p) => p.id === projectId);
}

export function getUserPlan(ownerId: string): StoredUserPlan {
  const existing = store.planByOwner[ownerId];
  if (existing) {
    const tier = normalizePlanTier(existing.tier);
    return {
      tier,
      billingCycle: normalizeBillingCycle(existing.billingCycle),
      reportingMode: normalizeReportingMode(existing.reportingMode, tier),
      updatedAt: existing.updatedAt || new Date().toISOString(),
    };
  }
  return {
    tier: DEFAULT_PLAN_TIER,
    billingCycle: DEFAULT_BILLING_CYCLE,
    reportingMode: DEFAULT_REPORTING_MODE,
    updatedAt: new Date().toISOString(),
  };
}

export function updateUserPlan(
  ownerId: string,
  patch: { tier?: unknown; billingCycle?: unknown; reportingMode?: unknown }
): StoredUserPlan {
  const curr = getUserPlan(ownerId);
  const nextTier = patch.tier !== undefined ? normalizePlanTier(patch.tier) : curr.tier;
  const nextCycle = patch.billingCycle !== undefined ? normalizeBillingCycle(patch.billingCycle) : curr.billingCycle;
  const nextMode =
    patch.reportingMode !== undefined
      ? normalizeReportingMode(patch.reportingMode, nextTier)
      : patch.tier !== undefined
        ? normalizeReportingMode(undefined, nextTier)
        : curr.reportingMode;
  const updated: StoredUserPlan = {
    tier: nextTier,
    billingCycle: nextCycle,
    reportingMode: nextMode,
    updatedAt: new Date().toISOString(),
  };
  store.planByOwner[ownerId] = updated;
  persistStore();
  return updated;
}

export function getHubState(ownerId: string, ownerEmail: string) {
  const notifications = store.notifications.filter((n) => n.ownerId === ownerId).slice(0, 50);
  const projects = store.projectsByOwner[ownerId] || [];
  const snapshots = Object.values(store.snapshotsById)
    .filter((entry) => entry.ownerId === ownerId)
    .map((entry) => entry.snapshot)
    .slice(0, 12);

  return {
    projects,
    snapshots,
    notifications,
    apiKeys: listApiKeys(ownerId),
    settings: getAlertSettings(ownerId, ownerEmail),
    plan: getUserPlan(ownerId),
    emailProviderConfigured: isEmailProviderConfigured(),
  };
}

export function markNotificationRead(ownerId: string, notificationId: string | 'all'): void {
  for (const n of store.notifications) {
    if (n.ownerId !== ownerId) continue;
    if (notificationId === 'all' || n.id === notificationId) {
      n.read = true;
    }
  }
  persistStore();
}
