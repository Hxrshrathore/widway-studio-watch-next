import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import type {
  HubAlertSettings,
  HubApiKeyPublic,
  HubConnectedProject,
  HubNotification,
  ScanSnapshot,
} from '../../src/shared/types.ts';
import type { BillingCycle, PlanTier, ReportingMode } from '../../src/shared/plans.ts';
import { getNeonDatabaseUrl, todayUtcKey } from '../config.ts';

let sqlClient: NeonQueryFunction<false, false> | null = null;
let cachedUrl: string | null = null;

export function getNeonSql(): NeonQueryFunction<false, false> | null {
  const url = getNeonDatabaseUrl();
  if (!url) return null;
  if (!sqlClient || cachedUrl !== url) {
    sqlClient = neon(url);
    cachedUrl = url;
  }
  return sqlClient;
}

export interface NeonSubscriptionRecord {
  userId: string;
  tier: PlanTier;
  billingCycle: BillingCycle;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';
  reportingMode: ReportingMode;
  billingProvider: 'none' | 'polar' | 'razorpay' | 'simulated' | 'manual' | 'coupon';
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
  currentPeriodEnd: string | null;
  updatedAt: string;
}

export interface NeonApiKeyRecord {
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

export interface NeonReportRecord {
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

export async function neonEnsureUser(input: {
  userId: string;
  email: string;
  displayName?: string;
}): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await sql`
    INSERT INTO users (id, primary_email, display_name, updated_at)
    VALUES (${input.userId}, ${input.email}, ${input.displayName || input.email.split('@')[0] || 'Developer'}, NOW())
    ON CONFLICT (id) DO UPDATE SET
      primary_email = COALESCE(NULLIF(EXCLUDED.primary_email, ''), users.primary_email),
      display_name = COALESCE(NULLIF(EXCLUDED.display_name, ''), users.display_name),
      updated_at = NOW()
  `;
}

export async function neonFindUserByIdentity(provider: 'credentials' | 'github', providerUid: string): Promise<string | null> {
  const sql = getNeonSql();
  if (!sql) return null;
  const rows = (await sql`
    SELECT user_id FROM user_identities
    WHERE provider = ${provider} AND provider_uid = ${providerUid}
    LIMIT 1
  `) as Array<{ user_id: string }>;
  return rows[0]?.user_id || null;
}

export async function neonFindUserByVerifiedEmail(email: string): Promise<string | null> {
  const sql = getNeonSql();
  if (!sql || !email) return null;
  const rows = (await sql`
    SELECT user_id FROM user_identities
    WHERE LOWER(email) = LOWER(${email}) AND email_verified = TRUE
    ORDER BY created_at ASC
    LIMIT 1
  `) as Array<{ user_id: string }>;
  return rows[0]?.user_id || null;
}

export async function neonUpsertIdentity(input: {
  provider: 'credentials' | 'github';
  providerUid: string;
  userId: string;
  email: string;
  emailVerified: boolean;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await neonEnsureUser({ userId: input.userId, email: input.email });
  await sql`
    INSERT INTO user_identities (provider, provider_uid, user_id, email, email_verified, metadata, updated_at)
    VALUES (${input.provider}, ${input.providerUid}, ${input.userId}, ${input.email}, ${input.emailVerified}, ${JSON.stringify(input.metadata || {})}::jsonb, NOW())
    ON CONFLICT (provider, provider_uid) DO UPDATE SET
      email = EXCLUDED.email,
      email_verified = EXCLUDED.email_verified,
      metadata = EXCLUDED.metadata,
      updated_at = NOW()
  `;
}

export interface NeonCredentialsUser {
  id: string;
  primaryEmail: string;
  displayName: string;
  passwordHash: string;
  emailVerified: string | null;
}

export async function neonGetCredentialsUserByEmail(email: string): Promise<NeonCredentialsUser | null> {
  const sql = getNeonSql();
  const cleanEmail = email.trim().toLowerCase();
  if (!sql || !cleanEmail) return null;
  const rows = (await sql`
    SELECT id, primary_email, display_name, password_hash, email_verified
    FROM users
    WHERE LOWER(primary_email) = ${cleanEmail} AND password_hash IS NOT NULL
    LIMIT 1
  `) as Array<Record<string, unknown>>;
  const r = rows[0];
  if (!r || typeof r.password_hash !== 'string') return null;
  return {
    id: String(r.id),
    primaryEmail: String(r.primary_email),
    displayName: String(r.display_name || ''),
    passwordHash: r.password_hash,
    emailVerified: r.email_verified ? String(r.email_verified) : null,
  };
}

export async function neonCheckEmailProviders(email: string): Promise<string[]> {
  const sql = getNeonSql();
  const cleanEmail = email.trim().toLowerCase();
  if (!sql || !cleanEmail) return [];
  const providers = new Set<string>();
  const credRows = (await sql`
    SELECT id FROM users
    WHERE LOWER(primary_email) = ${cleanEmail} AND password_hash IS NOT NULL
    LIMIT 1
  `) as Array<{ id: string }>;
  if (credRows.length > 0) providers.add('password');

  const identRows = (await sql`
    SELECT DISTINCT provider FROM user_identities
    WHERE LOWER(email) = ${cleanEmail}
  `) as Array<{ provider: string }>;
  for (const row of identRows) {
    if (row.provider === 'credentials') providers.add('password');
    if (row.provider === 'github') providers.add('github.com');
  }
  return Array.from(providers);
}

export async function neonCreateCredentialsUser(input: {
  userId: string;
  email: string;
  displayName: string;
  passwordHash: string;
}): Promise<{ id: string; email: string; displayName: string }> {
  const sql = getNeonSql();
  if (!sql) {
    throw new Error('NEON_DATABASE_URL is not configured.');
  }
  const cleanEmail = input.email.trim().toLowerCase();
  const existing = await neonGetCredentialsUserByEmail(cleanEmail);
  if (existing) {
    throw new Error('EMAIL_EXISTS');
  }
  const name = input.displayName.trim() || cleanEmail.split('@')[0] || 'Developer';
  await sql`
    INSERT INTO users (id, primary_email, display_name, password_hash, updated_at)
    VALUES (${input.userId}, ${cleanEmail}, ${name}, ${input.passwordHash}, NOW())
  `;
  await sql`
    INSERT INTO user_identities (provider, provider_uid, user_id, email, email_verified, metadata, updated_at)
    VALUES ('credentials', ${cleanEmail}, ${input.userId}, ${cleanEmail}, FALSE, '{}'::jsonb, NOW())
    ON CONFLICT (provider, provider_uid) DO UPDATE SET
      user_id = EXCLUDED.user_id,
      email = EXCLUDED.email,
      updated_at = NOW()
  `;
  return { id: input.userId, email: cleanEmail, displayName: name };
}

export async function neonCountFoundingSubscribers(): Promise<number> {
  const sql = getNeonSql();
  if (!sql) return 0;
  const rows = (await sql`
    SELECT COUNT(DISTINCT user_id)::int AS claimed
    FROM subscriptions
    WHERE tier = 'pro'
      AND status IN ('active', 'trialing')
      AND billing_provider IN ('polar', 'razorpay')
  `) as Array<{ claimed: number | string }>;
  const n = Number(rows[0]?.claimed ?? 0);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

export async function neonRedeemCouponAtomic(input: {
  couponId: string;
  userId: string;
  email: string;
  discountPercent: number;
  maxRedemptions: number;
}): Promise<
  | { status: 'redeemed'; totalAfter: number }
  | { status: 'already_redeemed'; total: number }
  | { status: 'exhausted'; total: number }
> {
  const sql = getNeonSql();
  if (!sql) throw new Error('NEON_DATABASE_URL is not configured.');
  await neonEnsureUser({ userId: input.userId, email: input.email });

  const rows = (await sql`
    WITH lock_row AS (
      SELECT pg_advisory_xact_lock(hashtext(${input.couponId}))
    ),
    existing AS (
      SELECT 1 FROM coupon_redemptions
      WHERE coupon_id = ${input.couponId} AND user_id = ${input.userId}
    ),
    cnt AS (
      SELECT COUNT(*)::int AS total
      FROM coupon_redemptions, lock_row
      WHERE coupon_id = ${input.couponId}
    ),
    ins AS (
      INSERT INTO coupon_redemptions (coupon_id, user_id, email, discount_percent, redeemed_at)
      SELECT ${input.couponId}, ${input.userId}, ${input.email}, ${input.discountPercent}, NOW()
      FROM cnt
      WHERE NOT EXISTS (SELECT 1 FROM existing) AND cnt.total < ${input.maxRedemptions}
      RETURNING coupon_id
    )
    SELECT
      EXISTS (SELECT 1 FROM existing) AS already_redeemed,
      (SELECT COUNT(*)::int FROM ins) > 0 AS inserted,
      (SELECT total FROM cnt) AS total_before
  `) as Array<{ already_redeemed: boolean; inserted: boolean; total_before: number | string }>;

  const r = rows[0];
  const totalBefore = Number(r?.total_before ?? 0);
  if (r?.already_redeemed) return { status: 'already_redeemed', total: totalBefore };
  if (r?.inserted) return { status: 'redeemed', totalAfter: totalBefore + 1 };
  return { status: 'exhausted', total: totalBefore };
}

export async function neonRollbackCouponRedemption(couponId: string, userId: string): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await sql`
    DELETE FROM coupon_redemptions
    WHERE coupon_id = ${couponId} AND user_id = ${userId}
  `;
}

export async function neonGetSubscription(userId: string): Promise<NeonSubscriptionRecord | null> {
  const sql = getNeonSql();
  if (!sql) return null;
  const rows = (await sql`
    SELECT user_id, tier, billing_cycle, status, reporting_mode, billing_provider,
           provider_customer_id, provider_subscription_id, current_period_end, updated_at
    FROM subscriptions
    WHERE user_id = ${userId}
    LIMIT 1
  `) as Array<Record<string, unknown>>;
  const r = rows[0];
  if (!r) return null;
  return {
    userId: String(r.user_id),
    tier: r.tier as PlanTier,
    billingCycle: r.billing_cycle as BillingCycle,
    status: r.status as NeonSubscriptionRecord['status'],
    reportingMode: r.reporting_mode as ReportingMode,
    billingProvider: r.billing_provider as NeonSubscriptionRecord['billingProvider'],
    providerCustomerId: (r.provider_customer_id as string) || null,
    providerSubscriptionId: (r.provider_subscription_id as string) || null,
    currentPeriodEnd: r.current_period_end ? new Date(String(r.current_period_end)).toISOString() : null,
    updatedAt: r.updated_at ? new Date(String(r.updated_at)).toISOString() : new Date().toISOString(),
  };
}

export async function neonFindUserByProviderSubscription(
  provider: 'polar' | 'razorpay',
  providerSubscriptionId: string
): Promise<string | null> {
  const sql = getNeonSql();
  if (!sql) return null;
  const rows = (await sql`
    SELECT user_id FROM subscriptions
    WHERE billing_provider = ${provider} AND provider_subscription_id = ${providerSubscriptionId}
    LIMIT 1
  `) as Array<{ user_id: string }>;
  return rows[0]?.user_id || null;
}

export async function neonUpsertSubscription(sub: {
  userId: string;
  email?: string;
  tier: PlanTier;
  billingCycle: BillingCycle;
  status: NeonSubscriptionRecord['status'];
  reportingMode: ReportingMode;
  billingProvider: NeonSubscriptionRecord['billingProvider'];
  providerCustomerId?: string | null;
  providerSubscriptionId?: string | null;
  currentPeriodEnd?: string | null;
}): Promise<NeonSubscriptionRecord | null> {
  const sql = getNeonSql();
  if (!sql) return null;
  await neonEnsureUser({ userId: sub.userId, email: sub.email || `${sub.userId}@next-depwatcher.local` });
  await sql`
    INSERT INTO subscriptions (
      user_id, tier, billing_cycle, status, reporting_mode, billing_provider,
      provider_customer_id, provider_subscription_id, current_period_end, updated_at
    ) VALUES (
      ${sub.userId}, ${sub.tier}, ${sub.billingCycle}, ${sub.status}, ${sub.reportingMode}, ${sub.billingProvider},
      ${sub.providerCustomerId ?? null}, ${sub.providerSubscriptionId ?? null},
      ${sub.currentPeriodEnd ?? null}::timestamptz, NOW()
    )
    ON CONFLICT (user_id) DO UPDATE SET
      tier = EXCLUDED.tier,
      billing_cycle = EXCLUDED.billing_cycle,
      status = EXCLUDED.status,
      reporting_mode = EXCLUDED.reporting_mode,
      billing_provider = EXCLUDED.billing_provider,
      provider_customer_id = COALESCE(EXCLUDED.provider_customer_id, subscriptions.provider_customer_id),
      provider_subscription_id = COALESCE(EXCLUDED.provider_subscription_id, subscriptions.provider_subscription_id),
      current_period_end = COALESCE(EXCLUDED.current_period_end, subscriptions.current_period_end),
      updated_at = NOW()
  `;
  return neonGetSubscription(sub.userId);
}

export async function neonIsUserEmailVerified(userId: string): Promise<boolean> {
  const sql = getNeonSql();
  if (!sql || !userId) return false;
  const rows = (await sql`
    SELECT email_verified FROM users WHERE id = ${userId} LIMIT 1
  `) as Array<{ email_verified: string | null }>;
  return Boolean(rows[0]?.email_verified);
}

export async function neonRecordBillingEvent(input: {
  id: string;
  provider: 'polar' | 'razorpay';
  eventId: string;
  eventType: string;
  payload: unknown;
}): Promise<boolean> {
  const sql = getNeonSql();
  if (!sql) return true;
  const rows = (await sql`
    INSERT INTO billing_events (id, provider, event_id, event_type, payload, processed_at)
    VALUES (${input.id}, ${input.provider}, ${input.eventId}, ${input.eventType}, ${JSON.stringify(input.payload || {})}::jsonb, NOW())
    ON CONFLICT (provider, event_id) DO NOTHING
    RETURNING id
  `) as Array<{ id: string }>;
  return rows.length > 0;
}

export async function neonDeleteBillingEvent(provider: 'polar' | 'razorpay', eventId: string): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await sql`
    DELETE FROM billing_events WHERE provider = ${provider} AND event_id = ${eventId}
  `;
}

export async function neonInsertApiKey(rec: NeonApiKeyRecord): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await neonEnsureUser({ userId: rec.ownerId, email: rec.ownerEmail });
  await sql`
    INSERT INTO api_keys (id, owner_id, owner_email, label, prefix, key_hash, revoked, created_at, last_used_at)
    VALUES (${rec.id}, ${rec.ownerId}, ${rec.ownerEmail}, ${rec.label}, ${rec.prefix}, ${rec.hash}, ${rec.revoked}, ${rec.createdAt}::timestamptz, ${rec.lastUsedAt ?? null}::timestamptz)
    ON CONFLICT (key_hash) DO NOTHING
  `;
}

export async function neonFindApiKeyByHash(keyHash: string): Promise<NeonApiKeyRecord | null> {
  const sql = getNeonSql();
  if (!sql) return null;
  const rows = (await sql`
    SELECT id, owner_id, owner_email, label, prefix, key_hash, revoked, created_at, last_used_at
    FROM api_keys
    WHERE key_hash = ${keyHash} AND revoked = FALSE
    LIMIT 1
  `) as Array<Record<string, unknown>>;
  const r = rows[0];
  if (!r) return null;
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    ownerEmail: String(r.owner_email),
    label: String(r.label),
    prefix: String(r.prefix),
    hash: String(r.key_hash),
    revoked: Boolean(r.revoked),
    createdAt: new Date(String(r.created_at)).toISOString(),
    lastUsedAt: r.last_used_at ? new Date(String(r.last_used_at)).toISOString() : null,
  };
}

export async function neonTouchApiKey(keyId: string): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await sql`UPDATE api_keys SET last_used_at = NOW() WHERE id = ${keyId}`;
}

export async function neonListApiKeys(ownerId: string): Promise<HubApiKeyPublic[]> {
  const sql = getNeonSql();
  if (!sql) return [];
  const rows = (await sql`
    SELECT id, label, prefix, revoked, created_at, last_used_at
    FROM api_keys
    WHERE owner_id = ${ownerId}
    ORDER BY created_at DESC
    LIMIT 100
  `) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    label: String(r.label),
    prefix: String(r.prefix),
    revoked: Boolean(r.revoked),
    createdAt: new Date(String(r.created_at)).toISOString(),
    lastUsedAt: r.last_used_at ? new Date(String(r.last_used_at)).toISOString() : null,
  }));
}

export async function neonRevokeApiKey(ownerId: string, keyId: string): Promise<boolean> {
  const sql = getNeonSql();
  if (!sql) return false;
  const rows = (await sql`
    UPDATE api_keys SET revoked = TRUE
    WHERE id = ${keyId} AND owner_id = ${ownerId}
    RETURNING id
  `) as Array<{ id: string }>;
  return rows.length > 0;
}

export async function neonGetAlertSettings(ownerId: string, fallbackEmail: string): Promise<HubAlertSettings> {
  const sql = getNeonSql();
  const fallback: HubAlertSettings = {
    alertEmail: fallbackEmail,
    emailAlertsEnabled: true,
    popupAlertsEnabled: true,
    minAlertSeverity: 'HIGH',
  };
  if (!sql) return fallback;
  const rows = (await sql`
    SELECT alert_email, email_alerts_enabled, popup_alerts_enabled, min_alert_severity
    FROM alert_settings
    WHERE owner_id = ${ownerId}
    LIMIT 1
  `) as Array<Record<string, unknown>>;
  const r = rows[0];
  if (!r) return fallback;
  return {
    alertEmail: String(r.alert_email || fallbackEmail),
    emailAlertsEnabled: Boolean(r.email_alerts_enabled),
    popupAlertsEnabled: Boolean(r.popup_alerts_enabled),
    minAlertSeverity: r.min_alert_severity as HubAlertSettings['minAlertSeverity'],
  };
}

export async function neonSaveAlertSettings(ownerId: string, settings: HubAlertSettings, email: string): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await neonEnsureUser({ userId: ownerId, email });
  await sql`
    INSERT INTO alert_settings (owner_id, alert_email, email_alerts_enabled, popup_alerts_enabled, min_alert_severity, updated_at)
    VALUES (${ownerId}, ${settings.alertEmail}, ${settings.emailAlertsEnabled}, ${settings.popupAlertsEnabled}, ${settings.minAlertSeverity}, NOW())
    ON CONFLICT (owner_id) DO UPDATE SET
      alert_email = EXCLUDED.alert_email,
      email_alerts_enabled = EXCLUDED.email_alerts_enabled,
      popup_alerts_enabled = EXCLUDED.popup_alerts_enabled,
      min_alert_severity = EXCLUDED.min_alert_severity,
      updated_at = NOW()
  `;
}

export async function neonUpsertProjectAndSnapshot(input: {
  ownerId: string;
  ownerEmail: string;
  projectKey: string;
  repoFullName?: string | null;
  project: HubConnectedProject;
  snapshot: ScanSnapshot;
  retentionDays: number;
}): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await neonEnsureUser({ userId: input.ownerId, email: input.ownerEmail });
  const p = input.project;
  await sql`
    INSERT INTO projects (
      id, owner_id, project_key, project_name, label, repo_full_name, framework, source_type,
      risk_score, vuln_count, hidden_dep_count, total_deps, latest_snapshot_id, last_synced_at, updated_at
    ) VALUES (
      ${p.id}, ${input.ownerId}, ${input.projectKey}, ${p.projectName}, ${p.label}, ${input.repoFullName ?? null},
      ${p.framework}, ${p.sourceType}, ${p.riskScore}, ${p.vulnCount}, ${p.hiddenDepCount}, ${p.totalDeps},
      ${p.snapshotId}, ${p.lastSyncedAt}::timestamptz, NOW()
    )
    ON CONFLICT (owner_id, project_key) DO UPDATE SET
      project_name = EXCLUDED.project_name,
      label = EXCLUDED.label,
      repo_full_name = COALESCE(EXCLUDED.repo_full_name, projects.repo_full_name),
      framework = EXCLUDED.framework,
      source_type = EXCLUDED.source_type,
      risk_score = EXCLUDED.risk_score,
      vuln_count = EXCLUDED.vuln_count,
      hidden_dep_count = EXCLUDED.hidden_dep_count,
      total_deps = EXCLUDED.total_deps,
      latest_snapshot_id = EXCLUDED.latest_snapshot_id,
      last_synced_at = EXCLUDED.last_synced_at,
      updated_at = NOW()
  `;
  const expiresAt = new Date(Date.now() + Math.max(1, input.retentionDays) * 86400 * 1000).toISOString();
  await sql`
    INSERT INTO scan_snapshots (id, owner_id, project_id, payload, scanned_at, expires_at)
    VALUES (${input.snapshot.id}, ${input.ownerId}, ${p.id}, ${JSON.stringify(input.snapshot)}::jsonb, ${input.snapshot.scannedAt}::timestamptz, ${expiresAt}::timestamptz)
    ON CONFLICT (id) DO NOTHING
  `;
  // Prune expired snapshots for this user opportunistically
  await sql`DELETE FROM scan_snapshots WHERE owner_id = ${input.ownerId} AND expires_at < NOW()`;
}

export async function neonListProjects(ownerId: string): Promise<HubConnectedProject[]> {
  const sql = getNeonSql();
  if (!sql) return [];
  const rows = (await sql`
    SELECT id, project_name, label, framework, source_type, risk_score, vuln_count,
           hidden_dep_count, total_deps, latest_snapshot_id, last_synced_at
    FROM projects
    WHERE owner_id = ${ownerId}
    ORDER BY last_synced_at DESC
    LIMIT 200
  `) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    projectName: String(r.project_name),
    label: String(r.label),
    framework: r.framework as HubConnectedProject['framework'],
    sourceType: r.source_type as HubConnectedProject['sourceType'],
    riskScore: Number(r.risk_score),
    vulnCount: Number(r.vuln_count),
    hiddenDepCount: Number(r.hidden_dep_count),
    totalDeps: Number(r.total_deps),
    lastSyncedAt: new Date(String(r.last_synced_at)).toISOString(),
    snapshotId: String(r.latest_snapshot_id),
  }));
}

export async function neonDeleteProject(ownerId: string, projectId: string): Promise<boolean> {
  const sql = getNeonSql();
  if (!sql) return false;
  const rows = (await sql`
    DELETE FROM projects WHERE id = ${projectId} AND owner_id = ${ownerId} RETURNING id
  `) as Array<{ id: string }>;
  return rows.length > 0;
}

export async function neonHasProject(ownerId: string, projectKey: string): Promise<boolean> {
  const sql = getNeonSql();
  if (!sql) return false;
  const rows = (await sql`
    SELECT 1 FROM projects WHERE owner_id = ${ownerId} AND project_key = ${projectKey} LIMIT 1
  `) as Array<unknown>;
  return rows.length > 0;
}

export async function neonListSnapshots(ownerId: string, limit = 40): Promise<ScanSnapshot[]> {
  const sql = getNeonSql();
  if (!sql) return [];
  const rows = (await sql`
    SELECT payload FROM scan_snapshots
    WHERE owner_id = ${ownerId} AND expires_at >= NOW()
    ORDER BY scanned_at DESC
    LIMIT ${Math.max(1, Math.min(100, limit))}
  `) as Array<{ payload: ScanSnapshot }>;
  return rows.map((r) => r.payload);
}

export async function neonGetSnapshotById(ownerId: string, snapshotId: string): Promise<ScanSnapshot | null> {
  const sql = getNeonSql();
  if (!sql) return null;
  const rows = (await sql`
    SELECT payload FROM scan_snapshots
    WHERE owner_id = ${ownerId} AND id = ${snapshotId} AND expires_at >= NOW()
    LIMIT 1
  `) as Array<{ payload: ScanSnapshot }>;
  return rows[0]?.payload || null;
}

export async function neonInsertNotification(n: HubNotification): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await sql`
    INSERT INTO notifications (
      id, owner_id, project_id, project_name, severity, title, message,
      email_status, email_target, email_preview_subject, email_preview_body, is_read, created_at
    ) VALUES (
      ${n.id}, ${n.ownerId}, ${n.projectId}, ${n.projectName}, ${n.severity}, ${n.title}, ${n.message},
      ${n.emailStatus}, ${n.emailTarget}, ${n.emailPreviewSubject}, ${n.emailPreviewBody}, ${n.read}, ${n.createdAt}::timestamptz
    )
    ON CONFLICT (id) DO NOTHING
  `;
}

export async function neonListNotifications(ownerId: string, limit = 50): Promise<HubNotification[]> {
  const sql = getNeonSql();
  if (!sql) return [];
  const rows = (await sql`
    SELECT id, owner_id, project_id, project_name, severity, title, message,
           email_status, email_target, email_preview_subject, email_preview_body, is_read, created_at
    FROM notifications
    WHERE owner_id = ${ownerId}
    ORDER BY created_at DESC
    LIMIT ${Math.max(1, Math.min(200, limit))}
  `) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    projectId: (r.project_id as string) || null,
    projectName: String(r.project_name),
    severity: r.severity as HubNotification['severity'],
    title: String(r.title),
    message: String(r.message),
    emailStatus: r.email_status as HubNotification['emailStatus'],
    emailTarget: (r.email_target as string) || null,
    emailPreviewSubject: String(r.email_preview_subject || ''),
    emailPreviewBody: String(r.email_preview_body || ''),
    read: Boolean(r.is_read),
    createdAt: new Date(String(r.created_at)).toISOString(),
  }));
}

export async function neonMarkNotificationsRead(ownerId: string, notificationId: string | 'all'): Promise<number> {
  const sql = getNeonSql();
  if (!sql) return 0;
  if (notificationId === 'all') {
    const rows = (await sql`
      UPDATE notifications SET is_read = TRUE
      WHERE owner_id = ${ownerId} AND is_read = FALSE
      RETURNING id
    `) as Array<{ id: string }>;
    return rows.length;
  }
  const rows = (await sql`
    UPDATE notifications SET is_read = TRUE
    WHERE owner_id = ${ownerId} AND id = ${notificationId}
    RETURNING id
  `) as Array<{ id: string }>;
  return rows.length;
}

export async function neonInsertReport(rec: NeonReportRecord, retentionDays: number): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await neonEnsureUser({ userId: rec.ownerId, email: `${rec.ownerId}@next-depwatcher.local` });
  const expiresAt = new Date(Date.now() + Math.max(1, retentionDays) * 86400 * 1000).toISOString();
  await sql`
    INSERT INTO dependency_reports (
      id, owner_id, tier, reporting_mode, adapter, project_name, package_version,
      total_deps, vuln_count, hidden_dep_count, risk_score, framework, received_at, expires_at
    ) VALUES (
      ${rec.id}, ${rec.ownerId}, ${rec.tier}, ${rec.reportingMode}, ${rec.adapter}, ${rec.projectName},
      ${rec.packageVersion}, ${rec.totalDeps}, ${rec.vulnCount}, ${rec.hiddenDepCount},
      ${rec.riskScore}, ${rec.framework}, ${rec.receivedAt}::timestamptz, ${expiresAt}::timestamptz
    )
  `;
}

export async function neonListReports(ownerId: string, limit = 30): Promise<NeonReportRecord[]> {
  const sql = getNeonSql();
  if (!sql) return [];
  const rows = (await sql`
    SELECT id, owner_id, tier, reporting_mode, adapter, project_name, package_version,
           total_deps, vuln_count, hidden_dep_count, risk_score, framework, received_at
    FROM dependency_reports
    WHERE owner_id = ${ownerId} AND expires_at >= NOW()
    ORDER BY received_at DESC
    LIMIT ${Math.max(1, Math.min(100, limit))}
  `) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    tier: r.tier as PlanTier,
    reportingMode: r.reporting_mode as ReportingMode,
    adapter: String(r.adapter),
    projectName: String(r.project_name),
    packageVersion: String(r.package_version),
    totalDeps: Number(r.total_deps),
    vulnCount: Number(r.vuln_count),
    hiddenDepCount: Number(r.hidden_dep_count),
    riskScore: Number(r.risk_score),
    framework: r.framework as NeonReportRecord['framework'],
    receivedAt: new Date(String(r.received_at)).toISOString(),
  }));
}

export async function neonGetDailyUsage(ownerId: string, metric: 'ai_calls' | 'reports'): Promise<number> {
  const sql = getNeonSql();
  if (!sql) return 0;
  const rows = (await sql`
    SELECT count FROM usage_counters
    WHERE owner_id = ${ownerId} AND usage_date = ${todayUtcKey()}::date AND metric = ${metric}
    LIMIT 1
  `) as Array<{ count: number }>;
  return Number(rows[0]?.count || 0);
}

export async function neonIncrementDailyUsage(ownerId: string, metric: 'ai_calls' | 'reports'): Promise<number> {
  const sql = getNeonSql();
  if (!sql) return 0;
  const rows = (await sql`
    INSERT INTO usage_counters (owner_id, usage_date, metric, count, updated_at)
    VALUES (${ownerId}, ${todayUtcKey()}::date, ${metric}, 1, NOW())
    ON CONFLICT (owner_id, usage_date, metric) DO UPDATE SET
      count = usage_counters.count + 1,
      updated_at = NOW()
    RETURNING count
  `) as Array<{ count: number }>;
  return Number(rows[0]?.count || 1);
}

export async function neonDecrementDailyUsage(ownerId: string, metric: 'ai_calls' | 'reports'): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  await sql`
    UPDATE usage_counters
    SET count = GREATEST(0, count - 1), updated_at = NOW()
    WHERE owner_id = ${ownerId} AND usage_date = ${todayUtcKey()}::date AND metric = ${metric}
  `;
}

// =========================================================
// Durable Self-Hosted npm Registry (NeonDB Postgres)
// =========================================================
export interface NeonRegistryPackageRow {
  name: string;
  ownerId: string;
  ownerLabel: string;
  description: string;
  license: string;
  keywords: string[];
  readme: string;
  distTags: Record<string, string>;
  versions: Record<string, Record<string, unknown>>;
  time: Record<string, string>;
}

function mapRegistryRow(r: Record<string, unknown>): NeonRegistryPackageRow {
  return {
    name: String(r.name),
    ownerId: String(r.owner_id),
    ownerLabel: String(r.owner_label),
    description: String(r.description || ''),
    license: String(r.license || 'UNLICENSED'),
    keywords: Array.isArray(r.keywords) ? r.keywords.map(String) : [],
    readme: String(r.readme || ''),
    distTags: (r.dist_tags && typeof r.dist_tags === 'object' ? r.dist_tags : {}) as Record<string, string>,
    versions: (r.versions && typeof r.versions === 'object' ? r.versions : {}) as Record<string, Record<string, unknown>>,
    time: (r.time_map && typeof r.time_map === 'object' ? r.time_map : {}) as Record<string, string>,
  };
}

export async function neonListRegistryPackages(): Promise<NeonRegistryPackageRow[]> {
  const sql = getNeonSql();
  if (!sql) return [];
  const rows = (await sql`
    SELECT name, owner_id, owner_label, description, license, keywords, readme, dist_tags, versions, time_map
    FROM registry_packages
    ORDER BY name ASC
    LIMIT 500
  `) as Array<Record<string, unknown>>;
  return rows.map(mapRegistryRow);
}

export async function neonGetRegistryPackage(name: string): Promise<NeonRegistryPackageRow | null> {
  const sql = getNeonSql();
  if (!sql) return null;
  const rows = (await sql`
    SELECT name, owner_id, owner_label, description, license, keywords, readme, dist_tags, versions, time_map
    FROM registry_packages
    WHERE name = ${name}
    LIMIT 1
  `) as Array<Record<string, unknown>>;
  return rows[0] ? mapRegistryRow(rows[0]) : null;
}

export async function neonCountRegistryPackagesByOwner(ownerId: string): Promise<number> {
  const sql = getNeonSql();
  if (!sql) return 0;
  const rows = (await sql`
    SELECT COUNT(*)::int AS cnt FROM registry_packages WHERE owner_id = ${ownerId}
  `) as Array<{ cnt: number }>;
  return Number(rows[0]?.cnt || 0);
}

export async function neonUpsertRegistryPackageAndTarball(input: {
  pkg: NeonRegistryPackageRow;
  tarball: {
    fileId: string;
    version: string;
    buffer: Buffer;
    shasum: string;
    integrity: string;
    size: number;
  };
}): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;
  const p = input.pkg;
  const t = input.tarball;
  await sql`
    INSERT INTO registry_packages (
      name, owner_id, owner_label, description, license, keywords, readme, dist_tags, versions, time_map, updated_at
    ) VALUES (
      ${p.name}, ${p.ownerId}, ${p.ownerLabel}, ${p.description}, ${p.license},
      ${JSON.stringify(p.keywords)}::jsonb, ${p.readme},
      ${JSON.stringify(p.distTags)}::jsonb, ${JSON.stringify(p.versions)}::jsonb, ${JSON.stringify(p.time)}::jsonb, NOW()
    )
    ON CONFLICT (name) DO UPDATE SET
      description = EXCLUDED.description,
      license = EXCLUDED.license,
      keywords = EXCLUDED.keywords,
      readme = EXCLUDED.readme,
      dist_tags = EXCLUDED.dist_tags,
      versions = EXCLUDED.versions,
      time_map = EXCLUDED.time_map,
      updated_at = NOW()
  `;
  await sql`
    INSERT INTO registry_tarballs (file_id, pkg_name, version, data_base64, shasum, integrity, size_bytes)
    VALUES (${t.fileId}, ${p.name}, ${t.version}, ${t.buffer.toString('base64')}, ${t.shasum}, ${t.integrity}, ${t.size})
    ON CONFLICT (file_id) DO NOTHING
  `;
}

export async function neonGetRegistryTarball(fileId: string): Promise<{
  buffer: Buffer;
  shasum: string;
  integrity: string;
  size: number;
} | null> {
  const sql = getNeonSql();
  if (!sql) return null;
  const rows = (await sql`
    SELECT data_base64, shasum, integrity, size_bytes
    FROM registry_tarballs
    WHERE file_id = ${fileId}
    LIMIT 1
  `) as Array<Record<string, unknown>>;
  const r = rows[0];
  if (!r || typeof r.data_base64 !== 'string') return null;
  const buffer = Buffer.from(r.data_base64, 'base64');
  return {
    buffer,
    shasum: String(r.shasum),
    integrity: String(r.integrity),
    size: Number(r.size_bytes || buffer.length),
  };
}

export async function neonDeleteRegistryPackage(name: string, ownerId: string): Promise<boolean> {
  const sql = getNeonSql();
  if (!sql) return false;
  const rows = (await sql`
    DELETE FROM registry_packages
    WHERE name = ${name} AND owner_id = ${ownerId}
    RETURNING name
  `) as Array<{ name: string }>;
  return rows.length > 0;
}
