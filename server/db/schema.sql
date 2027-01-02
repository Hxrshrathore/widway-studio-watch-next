-- next-depwatcher (by Hxrshrathore) — NeonDB Postgres Schema
-- Single source of truth for Pro/paid accounts, billing state, durable history, and API keys.
-- Safe to run multiple times (idempotent DDL).

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  primary_email TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  password_hash TEXT,
  email_verified TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_users_primary_email ON users (LOWER(primary_email));

CREATE TABLE IF NOT EXISTS user_identities (
  provider TEXT NOT NULL CHECK (provider IN ('credentials', 'github', 'firebase')),
  provider_uid TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL DEFAULT '',
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (provider, provider_uid)
);

ALTER TABLE user_identities DROP CONSTRAINT IF EXISTS user_identities_provider_check;
ALTER TABLE user_identities ADD CONSTRAINT user_identities_provider_check CHECK (provider IN ('credentials', 'github', 'firebase'));

CREATE INDEX IF NOT EXISTS idx_user_identities_user_id ON user_identities (user_id);
CREATE INDEX IF NOT EXISTS idx_user_identities_verified_email ON user_identities (LOWER(email)) WHERE email_verified = TRUE;

CREATE TABLE IF NOT EXISTS subscriptions (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tier TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'pro', 'selfhost')),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'annual')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trialing', 'past_due', 'canceled', 'expired')),
  reporting_mode TEXT NOT NULL DEFAULT 'neon' CHECK (reporting_mode IN ('selfhost', 'upstash', 'neon')),
  billing_provider TEXT NOT NULL DEFAULT 'none' CHECK (billing_provider IN ('none', 'polar', 'razorpay', 'simulated', 'manual', 'coupon')),
  provider_customer_id TEXT,
  provider_subscription_id TEXT,
  current_period_end TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS subscriptions_billing_provider_check;
ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_billing_provider_check CHECK (billing_provider IN ('none', 'polar', 'razorpay', 'simulated', 'manual', 'coupon'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_provider_sub
  ON subscriptions (billing_provider, provider_subscription_id)
  WHERE provider_subscription_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  owner_email TEXT NOT NULL,
  label TEXT NOT NULL,
  prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_api_keys_owner ON api_keys (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS alert_settings (
  owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  alert_email TEXT NOT NULL DEFAULT '',
  email_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  popup_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  min_alert_severity TEXT NOT NULL DEFAULT 'HIGH' CHECK (min_alert_severity IN ('CRITICAL', 'HIGH', 'MODERATE', 'ALL')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_key TEXT NOT NULL,
  project_name TEXT NOT NULL,
  label TEXT NOT NULL,
  repo_full_name TEXT,
  framework TEXT NOT NULL DEFAULT 'unknown',
  source_type TEXT NOT NULL DEFAULT 'cli',
  risk_score INT NOT NULL DEFAULT 0,
  vuln_count INT NOT NULL DEFAULT 0,
  hidden_dep_count INT NOT NULL DEFAULT 0,
  total_deps INT NOT NULL DEFAULT 0,
  latest_snapshot_id TEXT NOT NULL,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, project_key)
);

CREATE INDEX IF NOT EXISTS idx_projects_owner_synced ON projects (owner_id, last_synced_at DESC);

CREATE TABLE IF NOT EXISTS scan_snapshots (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '90 days')
);

CREATE INDEX IF NOT EXISTS idx_scan_snapshots_owner_scanned ON scan_snapshots (owner_id, scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_scan_snapshots_expires_at ON scan_snapshots (expires_at);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT,
  project_name TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'HIGH', 'MODERATE', 'LOW', 'INFO')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  email_status TEXT NOT NULL CHECK (email_status IN ('sent', 'queued-local', 'disabled', 'failed')),
  email_target TEXT,
  email_preview_subject TEXT NOT NULL DEFAULT '',
  email_preview_body TEXT NOT NULL DEFAULT '',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_owner_created ON notifications (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dependency_reports (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tier TEXT NOT NULL,
  reporting_mode TEXT NOT NULL,
  adapter TEXT NOT NULL,
  project_name TEXT NOT NULL,
  package_version TEXT NOT NULL,
  total_deps INT NOT NULL,
  vuln_count INT NOT NULL,
  hidden_dep_count INT NOT NULL,
  risk_score INT NOT NULL,
  framework TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '90 days')
);

CREATE INDEX IF NOT EXISTS idx_reports_owner_received ON dependency_reports (owner_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_expires_at ON dependency_reports (expires_at);

CREATE TABLE IF NOT EXISTS usage_counters (
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  metric TEXT NOT NULL CHECK (metric IN ('ai_calls', 'reports')),
  count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_id, usage_date, metric)
);

CREATE TABLE IF NOT EXISTS billing_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('polar', 'razorpay')),
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, event_id)
);

CREATE TABLE IF NOT EXISTS registry_packages (
  name TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  owner_label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT 'UNLICENSED',
  keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  readme TEXT NOT NULL DEFAULT '',
  dist_tags JSONB NOT NULL DEFAULT '{}'::jsonb,
  versions JSONB NOT NULL DEFAULT '{}'::jsonb,
  time_map JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS registry_tarballs (
  file_id TEXT PRIMARY KEY,
  pkg_name TEXT NOT NULL REFERENCES registry_packages(name) ON DELETE CASCADE,
  version TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  shasum TEXT NOT NULL,
  integrity TEXT NOT NULL,
  size_bytes INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_registry_tarballs_pkg ON registry_tarballs (pkg_name);

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  coupon_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL DEFAULT '',
  discount_percent INT NOT NULL CHECK (discount_percent BETWEEN 1 AND 100),
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (coupon_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon ON coupon_redemptions (coupon_id, redeemed_at DESC);
