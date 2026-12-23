import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  GitHubBranchSummary,
  GitHubInstallPlan,
  GitHubInstallResult,
  GitHubRepoSummary,
  GitHubUserProfile,
} from '../shared/types';
import { GitHubConnectButton, GitHubIcon } from './GitHubConnectButton';

interface GitHubReposPanelProps {
  githubUser: GitHubUserProfile | null;
  githubConfigured: boolean;
  onConnected: () => Promise<void>;
  onDisconnected: () => Promise<void>;
  onAfterSync: () => Promise<void>;
}

export const GitHubReposPanel: React.FC<GitHubReposPanelProps> = ({
  githubUser,
  githubConfigured,
  onConnected,
  onDisconnected,
  onAfterSync,
}) => {
  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncSummary, setSyncSummary] = useState<string | null>(null);

  const [branchesByRepo, setBranchesByRepo] = useState<Record<string, GitHubBranchSummary[]>>({});
  const [selectedBranchByRepo, setSelectedBranchByRepo] = useState<Record<string, string>>({});
  const [loadingBranchKey, setLoadingBranchKey] = useState<string | null>(null);

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [plan, setPlan] = useState<GitHubInstallPlan | null>(null);
  const [activeFilePath, setActiveFilePath] = useState<string>('');
  const [installMode, setInstallMode] = useState<'pr' | 'direct'>('pr');
  const [installing, setInstalling] = useState(false);
  const [installResult, setInstallResult] = useState<GitHubInstallResult | null>(null);

  const loadRepos = useCallback(async () => {
    if (!githubUser) return;
    setLoadingRepos(true);
    setError(null);
    try {
      const res = await fetch('/api/github/repos', { credentials: 'include' });
      const data = (await res.json()) as { repos?: GitHubRepoSummary[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not load repositories.');
      const list = data.repos || [];
      setRepos(list);
      setSelectedBranchByRepo((prev) => {
        const next = { ...prev };
        for (const r of list) {
          if (!next[r.fullName]) next[r.fullName] = r.defaultBranch;
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch GitHub repositories.');
    } finally {
      setLoadingRepos(false);
    }
  }, [githubUser]);

  useEffect(() => {
    if (githubUser) loadRepos();
  }, [githubUser, loadRepos]);

  const loadBranches = async (repo: GitHubRepoSummary) => {
    if (branchesByRepo[repo.fullName] || loadingBranchKey === repo.fullName) return;
    setLoadingBranchKey(repo.fullName);
    try {
      const res = await fetch(
        `/api/github/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/branches`,
        { credentials: 'include' }
      );
      const data = (await res.json()) as { branches?: GitHubBranchSummary[] };
      if (res.ok && data.branches) {
        setBranchesByRepo((prev) => ({ ...prev, [repo.fullName]: data.branches! }));
      }
    } catch {
      // Keep default branch option available
    } finally {
      setLoadingBranchKey(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    setError(null);
    setSyncSummary(null);
    try {
      const res = await fetch('/api/github/repos/sync-all', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = (await res.json()) as {
        totalRepos?: number;
        synced?: Array<{ fullName: string }>;
        skipped?: Array<{ fullName: string; reason: string }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Repository sync failed.');
      const syncedCount = data.synced?.length || 0;
      const skippedCount = data.skipped?.length || 0;
      setSyncSummary(
        `Synced ${syncedCount} repository scan${syncedCount === 1 ? '' : 's'} into your dashboard${
          skippedCount > 0 ? ` (${skippedCount} skipped without root package.json)` : ''
        }.`
      );
      await onAfterSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync repositories.');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleOpenAiInstall = async (repo: GitHubRepoSummary) => {
    const branch = selectedBranchByRepo[repo.fullName] || repo.defaultBranch;
    setPlanModalOpen(true);
    setPlanLoading(true);
    setPlanError(null);
    setPlan(null);
    setInstallResult(null);
    setInstallMode('pr');

    try {
      const res = await fetch('/api/github/repos/ai-plan', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ owner: repo.owner, repo: repo.name, branch }),
      });
      const data = (await res.json()) as { plan?: GitHubInstallPlan; error?: string };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || 'Could not generate AI install plan.');
      }
      setPlan(data.plan);
      setActiveFilePath(data.plan.files[0]?.path || '');
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Unable to prepare AI install plan.');
    } finally {
      setPlanLoading(false);
    }
  };

  const handleCommitInstall = async () => {
    if (!plan) return;
    setInstalling(true);
    setPlanError(null);
    try {
      const res = await fetch('/api/github/repos/install', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner: plan.owner,
          repo: plan.repo,
          branch: plan.branch,
          mode: installMode,
          commitMessage: plan.commitMessage,
          prTitle: plan.prTitle,
          prBody: plan.prBody,
          files: plan.files.map((f) => ({
            path: f.path,
            content: f.content,
            existingSha: f.existingSha || null,
          })),
        }),
      });
      const data = (await res.json()) as { result?: GitHubInstallResult; error?: string };
      if (!res.ok || !data.result) {
        throw new Error(data.error || 'Failed to commit watcher files to GitHub.');
      }
      setInstallResult(data.result);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Install failed.');
    } finally {
      setInstalling(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await fetch('/api/auth/github/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      setRepos([]);
      await onDisconnected();
    }
  };

  const filteredRepos = repos.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      r.fullName.toLowerCase().includes(q) ||
      (r.language || '').toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q)
    );
  });

  if (!githubUser) {
    return (
      <section className="apple-card flex flex-col items-start justify-between gap-4 rounded-[22px] p-5 sm:flex-row sm:items-center sm:gap-5 sm:rounded-[24px] sm:p-7">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#0071E3]">
            <GitHubIcon className="h-4 w-4 text-[#1D1D1F]" />
            <span>GitHub Sync & One-Click AI Install</span>
          </div>
          <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Connect GitHub to sync every repository
          </h2>
          <p className="max-w-xl text-xs leading-relaxed text-[#6E6E73]">
            Sign in with GitHub to automatically scan your repositories into this dashboard, pick any branch, and let AI install <span className="font-mono text-[#1D1D1F]">@wideway-studio/next-watch</span> with one click.
          </p>
          {error && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#D70015]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}
          {!githubConfigured && (
            <p className="text-[11px] text-[#86868B]">
              Requires GitHub OAuth credentials (<span className="font-mono">GITHUB_CLIENT_ID</span> / <span className="font-mono">GITHUB_CLIENT_SECRET</span>) in Settings → Secrets.
            </p>
          )}
        </div>
        <GitHubConnectButton
          label="Login with GitHub"
          className="shrink-0 whitespace-nowrap"
          onConnected={async () => {
            setError(null);
            await onConnected();
          }}
          onError={setError}
        />
      </section>
    );
  }

  const activeFile = plan?.files.find((f) => f.path === activeFilePath) || plan?.files[0];

  return (
    <section className="apple-card overflow-hidden rounded-[24px]">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3.5 border-b border-black/[0.06] bg-[#FBFBFD] px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:py-5">
        <div className="flex items-center gap-3">
          {githubUser.avatarUrl ? (
            <img
              src={githubUser.avatarUrl}
              alt={githubUser.login}
              className="h-9 w-9 rounded-full border border-black/[0.08]"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1D1D1F] text-white">
              <GitHubIcon className="h-4 w-4" />
            </div>
          )}
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#1D1D1F]">
              GitHub Repositories ({repos.length})
            </h2>
            <p className="text-xs text-[#6E6E73]">
              Connected as <span className="font-mono text-[#1D1D1F]">@{githubUser.login}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncingAll}
            onClick={handleSyncAll}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#0077ED] disabled:opacity-60"
          >
            {syncingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {syncingAll ? 'Syncing Repos…' : 'Sync All Repos'}
          </button>
          <button
            type="button"
            onClick={loadRepos}
            disabled={loadingRepos}
            className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={handleDisconnect}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-[#6E6E73] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Disconnect
          </button>
        </div>
      </div>

      {/* Feedback & Search */}
      <div className="space-y-3 border-b border-black/[0.05] px-4 py-3 sm:px-6 sm:py-3.5">
        {syncSummary && (
          <div className="flex items-center gap-2 text-xs text-[#248A3D]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{syncSummary}</span>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 text-xs text-[#D70015]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter repositories…"
            className="w-full rounded-full border border-black/[0.1] bg-[#F5F5F7] py-1.5 pl-9 pr-3 text-xs text-[#1D1D1F] placeholder-[#86868B] focus:border-[#0071E3] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Repository List */}
      <div className="divide-y divide-black/[0.05] bg-white">
        {loadingRepos && repos.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-6 py-10 text-xs text-[#86868B]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading your GitHub repositories…
          </div>
        ) : filteredRepos.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-[#86868B]">
            No matching repositories found.
          </p>
        ) : (
          filteredRepos.slice(0, 20).map((repo) => {
            const branches = branchesByRepo[repo.fullName];
            const selectedBranch = selectedBranchByRepo[repo.fullName] || repo.defaultBranch;
            return (
              <div
                key={repo.id}
                className="flex flex-col justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#FBFBFD] sm:px-6 sm:py-4 md:flex-row md:items-center"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <a
                      href={repo.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate font-mono text-[13px] font-semibold text-[#1D1D1F] hover:text-[#0071E3]"
                    >
                      {repo.fullName}
                    </a>
                    {repo.isPrivate && <Lock className="h-3 w-3 shrink-0 text-[#86868B]" />}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#6E6E73]">
                    {repo.description || repo.language || 'GitHub repository'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="inline-flex max-w-[200px] items-center gap-1.5 rounded-full border border-black/[0.1] bg-[#F5F5F7] px-3 py-1">
                    <GitBranch className="h-3 w-3 shrink-0 text-[#6E6E73]" />
                    <select
                      aria-label={`Select branch for ${repo.fullName}`}
                      value={selectedBranch}
                      onFocus={() => loadBranches(repo)}
                      onMouseEnter={() => loadBranches(repo)}
                      onChange={(e) =>
                        setSelectedBranchByRepo((prev) => ({
                          ...prev,
                          [repo.fullName]: e.target.value,
                        }))
                      }
                      className="max-w-[140px] truncate bg-transparent font-mono text-[11px] font-medium text-[#1D1D1F] focus:outline-none"
                    >
                      {(branches && branches.length > 0
                        ? branches
                        : [{ name: repo.defaultBranch, isProtected: false }]
                      ).map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    {loadingBranchKey === repo.fullName && (
                      <Loader2 className="h-3 w-3 animate-spin text-[#86868B]" />
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!repo.canPush}
                    onClick={() => handleOpenAiInstall(repo)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-black disabled:opacity-40"
                  >
                    <Sparkles className="h-3 w-3" />
                    One-Click AI Install
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* AI One-Click Install Modal */}
      {planModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-2.5 backdrop-blur-sm sm:p-4"
        >
          <div className="apple-card flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[20px] shadow-[0_24px_80px_rgba(0,0,0,0.22)] sm:rounded-[26px]">
            <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FBFBFD] px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0071E3]" />
                <h3 className="font-display text-[15px] font-semibold text-[#1D1D1F]">
                  AI One-Click Installer
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                aria-label="Close installer modal"
                className="rounded-full p-1.5 text-[#6E6E73] hover:bg-black/[0.06] hover:text-[#1D1D1F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div data-lenis-prevent className="flex-1 space-y-5 overflow-y-auto overscroll-contain bg-white p-4 sm:p-6">
              {planLoading && (
                <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[#0071E3]" />
                  <p className="text-sm font-medium text-[#1D1D1F]">
                    Inspecting branch files & preparing AI install plan…
                  </p>
                  <p className="text-xs text-[#86868B]">
                    Reads package.json, .npmrc, and next.config.* safely without running scripts.
                  </p>
                </div>
              )}

              {planError && (
                <div className="flex items-start gap-2 rounded-2xl border border-[#D70015]/20 bg-[#FFF2F2] p-4 text-xs text-[#B30012]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D70015]" />
                  <span>{planError}</span>
                </div>
              )}

              {installResult && (
                <div className="space-y-4 rounded-2xl border border-[#248A3D]/20 bg-[#F2FBF4] p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1D6B31]">
                    <CheckCircle2 className="h-5 w-5" />
                    Installed on {installResult.branchUsed}
                  </div>
                  <p className="text-xs leading-relaxed text-[#1D1D1F]">
                    Committed {installResult.filesCommitted.join(', ')} to{' '}
                    <span className="font-mono font-medium">{installResult.branchUsed}</span>.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {installResult.prUrl && (
                      <a
                        href={installResult.prUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-medium text-white hover:bg-black"
                      >
                        <GitPullRequest className="h-3.5 w-3.5" />
                        View Pull Request
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {installResult.commitUrl && (
                      <a
                        href={installResult.commitUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
                      >
                        View Commit
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {plan && !installResult && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-mono text-xs font-semibold text-[#0071E3]">
                      {plan.owner}/{plan.repo} · {plan.branch} · {plan.framework}
                    </p>
                    <p className="text-sm leading-relaxed text-[#1D1D1F]">{plan.summary}</p>
                    <p className="text-[11px] text-[#86868B]">
                      Prepared by {plan.modelUsed} · commit: <span className="font-mono">{plan.commitMessage}</span>
                    </p>
                  </div>

                  {/* Mode Selector */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setInstallMode('pr')}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                        installMode === 'pr'
                          ? 'bg-[#0071E3] text-white'
                          : 'border border-black/[0.1] bg-[#F5F5F7] text-[#1D1D1F]'
                      }`}
                    >
                      <GitPullRequest className="h-3.5 w-3.5" />
                      Open PR targeting {plan.branch}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInstallMode('direct')}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                        installMode === 'direct'
                          ? 'bg-[#1D1D1F] text-white'
                          : 'border border-black/[0.1] bg-[#F5F5F7] text-[#1D1D1F]'
                      }`}
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      Commit directly to {plan.branch}
                    </button>
                  </div>

                  {/* File Tabs */}
                  <div className="overflow-hidden rounded-2xl border border-black/[0.08]">
                    <div className="flex items-center gap-1 overflow-x-auto border-b border-black/[0.06] bg-[#FBFBFD] px-3 py-2">
                      {plan.files.map((f) => (
                        <button
                          key={f.path}
                          type="button"
                          onClick={() => setActiveFilePath(f.path)}
                          className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 font-mono text-[11px] font-medium ${
                            activeFile?.path === f.path
                              ? 'bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                              : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                          }`}
                        >
                          {f.path} ({f.action})
                        </button>
                      ))}
                    </div>
                    {activeFile && (
                      <div>
                        <p className="border-b border-black/[0.05] bg-white px-4 py-2 text-[11px] text-[#6E6E73]">
                          {activeFile.summary}
                        </p>
                        <pre className="max-h-60 overflow-auto bg-[#F5F5F7] p-4 font-mono text-[11px] leading-relaxed text-[#1D1D1F]">
                          <code>{activeFile.content}</code>
                        </pre>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {plan && !installResult && (
              <div className="flex flex-col-reverse gap-2 border-t border-black/[0.06] bg-[#FBFBFD] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6 sm:py-4">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="rounded-full px-4 py-2 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={installing}
                  onClick={handleCommitInstall}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0077ED] disabled:opacity-60"
                >
                  {installing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  {installing
                    ? 'Installing…'
                    : installMode === 'pr'
                    ? `Create PR on ${plan.branch}`
                    : `Install to ${plan.branch}`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
