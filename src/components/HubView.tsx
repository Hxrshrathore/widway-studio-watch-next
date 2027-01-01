import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Mail,
  Package,
  Plus,
  Send,
  Terminal,
  Trash2,
  AlertCircle,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import type {
  GitHubUserProfile,
  HubAlertSettings,
  HubApiKeyPublic,
  HubConnectedProject,
  HubNotification,
  ScanSnapshot,
} from '../shared/types';
import { formatDateTime } from '../utils/format';
import { GitHubReposPanel } from './GitHubReposPanel';
import { PlanTierPanel } from './PlanTierPanel';
import { McpConnectPanel } from './McpConnectPanel';
import { Counter } from './Counter';
import type { PlanTier } from '../shared/plans';

interface TarballInfo {
  name: string;
  version: string;
  size: number;
  shasum: string;
  integrity: string;
  files: string[];
  registryUrl: string;
  tarballUrl: string;
  emailProviderConfigured: boolean;
}

interface HubViewProps {
  userEmail: string;
  isPreview: boolean;
  projects: HubConnectedProject[];
  apiKeys: HubApiKeyPublic[];
  notifications: HubNotification[];
  settings: HubAlertSettings;
  emailProviderConfigured: boolean;
  pendingCliCode: string | null;
  githubUser: GitHubUserProfile | null;
  githubConfigured: boolean;
  onGitHubConnected: () => Promise<void>;
  onGitHubDisconnected: () => Promise<void>;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onOpenProject: (snapshotId: string) => void;
  onRefreshHub: () => Promise<void>;
  onIngestSnapshot: (snapshot: ScanSnapshot, notification: HubNotification, project: HubConnectedProject) => void;
  onClearCliCode: () => void;
}

export const HubView: React.FC<HubViewProps> = ({
  userEmail,
  isPreview,
  projects,
  apiKeys,
  notifications,
  settings,
  emailProviderConfigured,
  pendingCliCode,
  githubUser,
  githubConfigured,
  onGitHubConnected,
  onGitHubDisconnected,
  getAuthHeaders,
  onOpenProject,
  onRefreshHub,
  onIngestSnapshot,
  onClearCliCode,
}) => {
  const [tarball, setTarball] = useState<TarballInfo | null>(null);
  const [newKeyLabel, setNewKeyLabel] = useState('Next.js Storefront');
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [keyLoading, setKeyLoading] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [activePlanTier, setActivePlanTier] = useState<PlanTier>('free');
  const [upgradeRequestToken, setUpgradeRequestToken] = useState(0);

  const [cliCodeInput, setCliCodeInput] = useState(pendingCliCode || '');
  const [cliStatus, setCliStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [cliLoading, setCliLoading] = useState(false);

  const [draftSettings, setDraftSettings] = useState<HubAlertSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);
  const [simLoading, setSimLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (pendingCliCode) setCliCodeInput(pendingCliCode);
  }, [pendingCliCode]);

  useEffect(() => {
    fetch('/api/registry/tarball-info')
      .then((r) => r.json())
      .then((d: TarballInfo) => setTarball(d))
      .catch(() => setTarball(null));
  }, []);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setKeyLoading(true);
    setRevealedKey(null);
    setKeyError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/hub/keys', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ label: newKeyLabel.trim() || 'Next.js Watcher' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setKeyError(data.error || 'Could not create API key.');
      } else if (data.rawKey) {
        setRevealedKey(data.rawKey);
        setNewKeyLabel('');
        await onRefreshHub();
      }
    } finally {
      setKeyLoading(false);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    const headers = await getAuthHeaders();
    await fetch(`/api/hub/keys/${encodeURIComponent(keyId)}/revoke`, {
      method: 'POST',
      credentials: 'include',
      headers,
    });
    await onRefreshHub();
  };

  const handleApproveCli = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliCodeInput.trim()) return;
    setCliLoading(true);
    setCliStatus(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/cli/device/approve', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ userCode: cliCodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCliStatus({ ok: false, text: data.error || 'Could not approve code.' });
      } else {
        setCliStatus({
          ok: true,
          text: `Approved CLI login for ${data.email} (key ${data.prefix}). Your terminal will connect automatically.`,
        });
        setCliCodeInput('');
        onClearCliCode();
        await onRefreshHub();
      }
    } finally {
      setCliLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/hub/settings', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(draftSettings),
      });
      if (res.ok) {
        setSettingsMsg('Alert preferences saved.');
        await onRefreshHub();
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRequestBrowserPush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
  };

  const handleSendTestEmail = async () => {
    setEmailLoading(true);
    try {
      const headers = await getAuthHeaders();
      await fetch('/api/hub/notifications/test-email', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ to: draftSettings.alertEmail || userEmail }),
      });
      await onRefreshHub();
    } finally {
      setEmailLoading(false);
    }
  };

  const handleSimulateNextPush = async () => {
    setSimLoading(true);
    try {
      const headers = await getAuthHeaders();
      const demoPkg = JSON.stringify(
        {
          name: 'acme-next-checkout',
          version: '1.4.2',
          scripts: {
            dev: 'next dev',
            build: 'next build',
            postinstall: 'node scripts/check-env.cjs',
          },
          dependencies: {
            next: '14.2.5',
            react: '18.3.1',
            axios: '0.21.1',
            lodash: '4.17.19',
          },
          overrides: {
            semver: '7.5.2',
          },
        },
        null,
        2
      );
      const res = await fetch('/api/registry/ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          packageJsonText: demoPkg,
          nextConfigText: `import withBundleAnalyzer from '@next/bundle-analyzer';\nexport default withBundleAnalyzer({ reactStrictMode: true });`,
          sourceFiles: {
            'src/app/api/checkout/route.ts': `import qs from 'qs';\nimport axios from 'axios';\nexport async function POST() { return Response.json({ ok: true }); }`,
          },
          label: 'Live @wideway-studio/next-watch sync',
          sourceType: 'registry-hook',
        }),
      });
      const data = await res.json();
      if (res.ok && data.snapshot && data.notification && data.project) {
        onIngestSnapshot(data.snapshot, data.notification, data.project);
      }
    } finally {
      setSimLoading(false);
    }
  };

  const registryUrl = tarball?.registryUrl || `${window.location.origin}/registry/`;
  const serverOrigin = registryUrl.replace(/\/registry\/?$/, '');
  const npmrcSnippet = `@wideway-studio:registry=${registryUrl}`;
  const nextConfigSnippet = `import { withWidway } from '@wideway-studio/next-watch';\n\nexport default withWidway(\n  { reactStrictMode: true },\n  { serverUrl: '${serverOrigin}' }\n);`;

  return (
    <div className="mx-auto max-w-[1220px] space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-10">
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 sm:gap-5 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-medium text-[#6E6E73]">
            {isPreview ? 'Local Preview Workspace' : `Connected account · ${userEmail}`}
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-4xl">
            Developer Hub & Registry
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#6E6E73]">
            Install <span className="font-mono text-[#1D1D1F]">@wideway-studio/next-watch</span> in your Next.js repos, link via CLI login or API keys, and receive live pop-up and email alerts in one unified dashboard.
          </p>
        </div>

        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
          <a
            href="/onboarding"
            className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-black/[0.1] bg-white px-4 py-2.5 text-[13px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] sm:flex-none"
          >
            Setup Guide
          </a>
          <button
            type="button"
            disabled={simLoading}
            onClick={handleSimulateNextPush}
            className="inline-flex flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#1D1D1F] px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-black disabled:opacity-60 sm:flex-none"
          >
            {simLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {simLoading ? 'Syncing Next.js Repo…' : 'Simulate Next.js Push'}
          </button>
        </div>
      </section>

      {/* GitHub Connected Repos & AI One-Click Branch Installer */}
      <GitHubReposPanel
        githubUser={githubUser}
        githubConfigured={githubConfigured}
        onConnected={onGitHubConnected}
        onDisconnected={onGitHubDisconnected}
        onAfterSync={onRefreshHub}
      />

      {/* Connected Projects */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Connected Repositories (<Counter value={projects.length} duration={0.55} intro={false} />)
          </h2>
          <span className="text-xs text-[#86868B]">Live-synced via CLI & @wideway-studio/next-watch</span>
        </div>

        {projects.length === 0 ? (
          <div className="apple-card flex flex-col items-center justify-center rounded-[22px] px-6 py-12 text-center">
            <Package className="h-8 w-8 text-[#AEAEB2]" />
            <p className="mt-3 text-sm font-semibold text-[#1D1D1F]">No repos connected yet</p>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-[#6E6E73]">
              Install <span className="font-mono">@wideway-studio/next-watch</span> in a Next.js repo and run{' '}
              <span className="font-mono">next-watch scan</span>, or click <strong>Simulate Next.js Push</strong> above to watch a real live scan, hidden-dependency alert, and pop-up arrive.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenProject(p.snapshotId)}
                className="apple-card apple-card-hover flex flex-col justify-between rounded-[20px] p-5 text-left"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#86868B]">
                    <span className="font-medium capitalize text-[#0071E3]">{p.framework}</span>
                    <span className="tabular-nums">{formatDateTime(p.lastSyncedAt)}</span>
                  </div>
                  <p className="mt-2 truncate font-mono text-sm font-semibold text-[#1D1D1F]">
                    {p.projectName}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6E6E73]">
                    <Counter value={p.totalDeps} duration={0.55} intro={false} /> deps ·{' '}
                    <Counter value={p.vulnCount} duration={0.55} intro={false} /> advisories ·{' '}
                    <Counter value={p.hiddenDepCount} duration={0.55} intro={false} /> hidden
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-black/[0.06] pt-3 text-xs">
                  <span className="font-mono font-semibold tabular-nums text-[#1D1D1F]">
                    Risk <Counter value={p.riskScore} duration={0.6} intro={false} />/100
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#0071E3]">
                    Inspect <ExternalLink className="h-3 w-3" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Self-Hosted Registry + CLI / API Keys */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Built-in npm Registry Card */}
        <div className="apple-card flex flex-col justify-between rounded-[22px] p-4 sm:rounded-[24px] sm:p-7">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap sm:gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                  Built-in npm Registry
                </h2>
                <p className="mt-1 text-xs text-[#6E6E73]">
                  Serve & install <span className="font-mono font-medium text-[#1D1D1F]">@wideway-studio/next-watch</span> directly from this server.
                </p>
              </div>
              <a
                href="/registry/@wideway-studio/next-watch/-/latest.tgz"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/[0.1] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-black/[0.08]"
              >
                <Download className="h-3.5 w-3.5" />
                .tgz
              </a>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-medium text-[#6E6E73]">
                <span>1. Add registry to .npmrc</span>
                <button
                  type="button"
                  onClick={() => copyText('npmrc', npmrcSnippet)}
                  className="inline-flex items-center gap-1 text-[#0071E3]"
                >
                  {copiedId === 'npmrc' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedId === 'npmrc' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="mt-1.5 overflow-x-auto rounded-xl border border-black/[0.06] bg-[#F5F5F7] p-3 font-mono text-[11px] text-[#1D1D1F]">
                {npmrcSnippet}
              </pre>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-medium text-[#6E6E73]">
                <span>2. Install & hook next.config.mjs</span>
                <button
                  type="button"
                  onClick={() => copyText('nextcfg', nextConfigSnippet)}
                  className="inline-flex items-center gap-1 text-[#0071E3]"
                >
                  {copiedId === 'nextcfg' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedId === 'nextcfg' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="mt-1.5 overflow-x-auto rounded-xl border border-black/[0.06] bg-[#F5F5F7] p-3 font-mono text-[11px] text-[#1D1D1F]">
                {nextConfigSnippet}
              </pre>
            </div>
          </div>

          {tarball && (
            <p className="mt-5 border-t border-black/[0.06] pt-3.5 font-mono text-[11px] text-[#86868B]">
              v{tarball.version} ·{' '}
              <Counter value={tarball.size / 1024} decimals={1} suffix=" KB" duration={0.6} intro={false} /> ·{' '}
              <Counter value={tarball.files.length} suffix=" files" duration={0.55} intro={false} /> · SHA1{' '}
              {tarball.shasum.slice(0, 12)}
            </p>
          )}
        </div>

        {/* CLI Login Approval & API Keys */}
        <div className="space-y-6">
          <form onSubmit={handleApproveCli} className="apple-card rounded-[22px] p-4 sm:rounded-[24px] sm:p-6">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#0071E3]" />
              <h2 className="font-display text-base font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                Approve CLI Login
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#6E6E73]">
              Run <span className="font-mono text-[#1D1D1F]">npx next-watch login</span> in your repo and enter the code below.
            </p>
            <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={cliCodeInput}
                onChange={(e) => setCliCodeInput(e.target.value.toUpperCase())}
                placeholder="WDW-1A2B-3C4D"
                className="w-full min-w-0 rounded-xl border border-black/[0.1] bg-[#F5F5F7] px-3.5 py-2 font-mono text-xs uppercase text-[#1D1D1F] placeholder:text-[#86868B] focus:border-[#0071E3] focus:bg-white focus:outline-none sm:flex-1"
              />
              <button
                type="submit"
                disabled={cliLoading || !cliCodeInput.trim()}
                className="shrink-0 rounded-full bg-[#0071E3] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0077ED] disabled:opacity-50"
              >
                {cliLoading ? 'Approving…' : 'Authorize'}
              </button>
            </div>
            {cliStatus && (
              <p className={`mt-2.5 text-xs ${cliStatus.ok ? 'text-[#248A3D]' : 'text-[#D70015]'}`}>
                {cliStatus.text}
              </p>
            )}
          </form>

          <div className="apple-card rounded-[22px] p-4 sm:rounded-[24px] sm:p-6">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#0071E3]" />
              <h2 className="font-display text-base font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                API Keys
              </h2>
            </div>
            <form onSubmit={handleCreateKey} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newKeyLabel}
                onChange={(e) => setNewKeyLabel(e.target.value)}
                placeholder="Key label (e.g. GitHub Actions)"
                className="w-full min-w-0 rounded-xl border border-black/[0.1] bg-[#F5F5F7] px-3.5 py-2 text-xs text-[#1D1D1F] placeholder:text-[#86868B] focus:border-[#0071E3] focus:bg-white focus:outline-none sm:flex-1"
              />
              <button
                type="submit"
                disabled={keyLoading}
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-medium text-white hover:bg-black disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                Create
              </button>
            </form>

            {keyError && (
              <div className="mt-3 rounded-xl border border-[#D70015]/20 bg-[#FFF5F5] p-3 text-xs text-[#A30010]">
                {keyError}
              </div>
            )}

            {revealedKey && (
              <div className="mt-3 rounded-xl border border-[#248A3D]/25 bg-[#F2FBF4] p-3 text-xs">
                <p className="font-medium text-[#1D6B31]">Copy your new API key now — it won&apos;t be shown again:</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#1D1D1F]">{revealedKey}</code>
                  <button
                    type="button"
                    onClick={() => copyText('apikey', revealedKey)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#0071E3] shadow-sm"
                  >
                    {copiedId === 'apikey' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedId === 'apikey' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            <div className="mt-4 divide-y divide-black/[0.05]">
              {apiKeys.length === 0 ? (
                <p className="py-2 text-xs text-[#86868B]">No API keys created yet.</p>
              ) : (
                apiKeys.slice(0, 5).map((k) => (
                  <div key={k.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#1D1D1F]">
                        {k.label} {k.revoked && <span className="text-[#D70015]">· Revoked</span>}
                      </p>
                      <p className="font-mono text-[11px] text-[#86868B]">
                        {k.prefix} {k.lastUsedAt ? `· Used ${formatDateTime(k.lastUsedAt)}` : ''}
                      </p>
                    </div>
                    {!k.revoked && (
                      <button
                        type="button"
                        onClick={() => handleRevokeKey(k.id)}
                        aria-label={`Revoke key ${k.label}`}
                        className="rounded-full p-1.5 text-[#86868B] hover:bg-[#FFF2F2] hover:text-[#D70015]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Alerts & Email Dispatch + Recent Notification Log */}
      <section className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleSaveSettings} className="apple-card space-y-4 rounded-[22px] p-4 sm:rounded-[24px] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#0071E3]" />
              <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Pop-up & Email Alerts
              </h2>
            </div>
            <button
              type="button"
              onClick={handleSendTestEmail}
              disabled={emailLoading}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-60"
            >
              {emailLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
              Test Alert
            </button>
          </div>

          {!emailProviderConfigured && (
            <div className="flex items-start gap-2 rounded-xl border border-[#9A6700]/20 bg-[#FFF8E6] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#7D5200]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A6700]" />
              <span>
                Email alerts are currently queued with full previews in your Notification Center. Add <span className="font-mono font-semibold">RESEND_API_KEY</span> to server secrets to deliver emails straight to your inbox.
              </span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <label className="block sm:col-span-2">
              <span className="font-medium text-[#6E6E73]">Destination Email</span>
              <input
                type="email"
                value={draftSettings.alertEmail}
                onChange={(e) => setDraftSettings({ ...draftSettings, alertEmail: e.target.value })}
                placeholder="you@company.com"
                className="mt-1.5 w-full rounded-xl border border-black/[0.1] bg-[#F5F5F7] px-3.5 py-2.5 text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#6E6E73]">Minimum Alert Severity</span>
              <select
                value={draftSettings.minAlertSeverity}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    minAlertSeverity: e.target.value as HubAlertSettings['minAlertSeverity'],
                  })
                }
                className="mt-1.5 w-full rounded-xl border border-black/[0.1] bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none"
              >
                <option value="CRITICAL">Critical only</option>
                <option value="HIGH">High & Critical</option>
                <option value="MODERATE">Moderate & above (incl. hidden deps)</option>
                <option value="ALL">Every sync</option>
              </select>
            </label>
            <div className="flex flex-col justify-end gap-2 pb-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.emailAlertsEnabled}
                  onChange={(e) => setDraftSettings({ ...draftSettings, emailAlertsEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[#0071E3]"
                />
                <span className="font-medium text-[#1D1D1F]">Email notifications</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.popupAlertsEnabled}
                  onChange={(e) => setDraftSettings({ ...draftSettings, popupAlertsEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[#0071E3]"
                />
                <span className="font-medium text-[#1D1D1F]">Live pop-up banners</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleRequestBrowserPush}
              className="text-xs font-medium text-[#0071E3] hover:text-[#0077ED]"
            >
              {browserPerm === 'granted'
                ? 'Browser push enabled'
                : browserPerm === 'denied'
                  ? 'Browser push blocked in settings'
                  : browserPerm === 'unsupported'
                    ? 'In-app alerts active'
                    : 'Enable browser push notifications'}
            </button>

            <div className="flex items-center gap-3">
              {settingsMsg && <span className="text-xs text-[#248A3D]">{settingsMsg}</span>}
              <button
                type="submit"
                disabled={savingSettings}
                className="rounded-full bg-[#0071E3] px-5 py-2 text-xs font-medium text-white hover:bg-[#0077ED] disabled:opacity-60"
              >
                {savingSettings ? 'Saving…' : 'Save Preferences'}
              </button>
            </div>
          </div>
        </form>

        {/* Alert Inbox / Outbox */}
        <div className="apple-card rounded-[22px] p-4 sm:rounded-[24px] sm:p-7">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#0071E3]" />
            <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F]">
              Recent Alerts (<Counter value={notifications.length} duration={0.5} intro={false} />)
            </h2>
          </div>

          <div className="mt-4 max-h-[300px] divide-y divide-black/[0.05] overflow-y-auto pr-1">
            {notifications.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#86868B]">
                No alerts yet. Sync a repo or click <strong>Test Alert</strong> to see notifications appear here.
              </p>
            ) : (
              notifications.slice(0, 12).map((n) => (
                <div key={n.id} className="py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#1D1D1F]">{n.title}</span>
                    <span className="shrink-0 font-mono text-[10px] text-[#86868B]">
                      {n.emailStatus === 'sent' ? 'emailed' : n.emailStatus === 'queued-local' ? 'queued' : n.emailStatus}
                    </span>
                  </div>
                  <p className="mt-1 text-[#6E6E73]">{n.message}</p>
                  <p className="mt-1 font-mono text-[10px] text-[#86868B]">
                    {formatDateTime(n.createdAt)} · To: {n.emailTarget || userEmail}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <PlanTierPanel
        getAuthHeaders={getAuthHeaders}
        onTierChange={setActivePlanTier}
        upgradeRequestToken={upgradeRequestToken}
      />
      <McpConnectPanel
        getAuthHeaders={getAuthHeaders}
        planTier={activePlanTier}
        onUpgradeToPro={() => setUpgradeRequestToken((n) => n + 1)}
      />
    </div>
  );
};
