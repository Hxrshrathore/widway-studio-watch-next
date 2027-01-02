'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  GitBranch,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  Package,
  Search,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useTheme } from '../lib/theme';
import { EASE_APPLE, SPRING_SNAPPY } from '../lib/motion';
import {
  ONBOARDING_GOALS,
  ONBOARDING_STEPS,
  clampStepIndex,
  markOnboardingCompleted,
  parseOnboardingStepParam,
  type OnboardingGoalId,
} from '../shared/onboarding';
import { getPlanDefinition, type PlanTier } from '../shared/plans';
import type {
  GitHubBranchSummary,
  GitHubRepoSummary,
  GitHubUserProfile,
  HubAlertSettings,
  HubConnectedProject,
} from '../shared/types';
import { AnimatedThemeToggler } from './ui/animated-theme-toggler';
import { BrandLogo } from './BrandLogo';
import { GitHubConnectButton, GitHubIcon } from './GitHubConnectButton';

const GOAL_ICONS: Record<OnboardingGoalId, React.FC<{ className?: string }>> = {
  nextjs: Layers,
  node: Terminal,
  registry: Package,
  mcp: Bot,
};

const SEVERITY_OPTIONS: Array<{
  id: HubAlertSettings['minAlertSeverity'];
  label: string;
  desc: string;
}> = [
  { id: 'CRITICAL', label: 'Critical only', desc: 'Wake me up only for severe runtime exploits.' },
  { id: 'HIGH', label: 'High & Critical', desc: 'Recommended balance for active apps.' },
  { id: 'MODERATE', label: 'Moderate & above', desc: 'Includes most hidden / phantom deps.' },
  { id: 'ALL', label: 'Every sync', desc: 'Notify after every scan, even clean ones.' },
];

interface SyncOutcome {
  synced: Array<{ fullName: string; branch: string; vulnCount: number; hiddenCount: number; riskScore: number }>;
  skipped: Array<{ fullName: string; reason: string }>;
}

export function OnboardingFlow() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { data: session, status: sessionStatus } = useSession();
  const authUser = session?.user?.email ? session.user : null;

  const [stepIndex, setStepIndex] = useState<number>(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [githubUser, setGithubUser] = useState<GitHubUserProfile | null>(null);
  const [githubConfigured, setGithubConfigured] = useState(false);
  const [planTier, setPlanTier] = useState<PlanTier>('free');
  const [existingProjects, setExistingProjects] = useState<HubConnectedProject[]>([]);
  const [emailProviderConfigured, setEmailProviderConfigured] = useState(false);

  // Step 1 — Goals
  const [selectedGoals, setSelectedGoals] = useState<OnboardingGoalId[]>(['nextjs']);

  // Step 2 — GitHub Repos
  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [repoSearch, setRepoSearch] = useState('');
  const [repoError, setRepoError] = useState<string | null>(null);
  const [selectedRepoNames, setSelectedRepoNames] = useState<string[]>([]);
  const [branchesByRepo, setBranchesByRepo] = useState<Record<string, GitHubBranchSummary[]>>({});
  const [branchByRepo, setBranchByRepo] = useState<Record<string, string>>({});
  const [syncingRepos, setSyncingRepos] = useState(false);
  const [syncOutcome, setSyncOutcome] = useState<SyncOutcome | null>(null);

  // Step 3 — Alerts
  const [alertSettings, setAlertSettings] = useState<HubAlertSettings>({
    alertEmail: '',
    emailAlertsEnabled: true,
    popupAlertsEnabled: true,
    minAlertSeverity: 'HIGH',
  });
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [alertsSaved, setAlertsSaved] = useState(false);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>('unsupported');

  // Step 4 — CLI & API Key
  const [keyLabel, setKeyLabel] = useState('Primary Next.js App');
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [keyPrefix, setKeyPrefix] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [cliCode, setCliCode] = useState('');
  const [cliLoading, setCliLoading] = useState(false);
  const [cliStatus, setCliStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Read initial step & CLI code from URL query once on client mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const stepParam = params.get('step');
    const codeParam = params.get('cli_code');
    if (codeParam) {
      setCliCode(codeParam.toUpperCase());
      if (!stepParam) setStepIndex(parseOnboardingStepParam('setup'));
    }
    if (stepParam) {
      setStepIndex(parseOnboardingStepParam(stepParam));
    }
    if ('Notification' in window) {
      setBrowserPerm(Notification.permission);
    }
  }, []);

  const refreshAccountState = useCallback(async () => {
    setCheckingAuth(true);
    try {
      const ghRes = await fetch('/api/auth/github/status', { credentials: 'include' });
      let ghProfile: GitHubUserProfile | null = null;
      if (ghRes.ok) {
        const ghData = (await ghRes.json()) as {
          connected?: boolean;
          configured?: boolean;
          user?: GitHubUserProfile | null;
        };
        setGithubConfigured(Boolean(ghData.configured));
        if (ghData.connected && ghData.user) {
          ghProfile = ghData.user;
          setGithubUser(ghData.user);
        } else {
          setGithubUser(null);
        }
      }

      const hubRes = await fetch('/api/hub/state', { credentials: 'include' });
      if (hubRes.ok) {
        const data = await hubRes.json();
        if (Array.isArray(data.projects)) setExistingProjects(data.projects);
        if (data.plan?.tier) setPlanTier(data.plan.tier as PlanTier);
        setEmailProviderConfigured(Boolean(data.emailProviderConfigured));
        if (data.settings) {
          setAlertSettings((prev) => ({
            ...data.settings,
            alertEmail: data.settings.alertEmail || ghProfile?.email || prev.alertEmail,
          }));
        }
      }
    } catch {
      // Keep current state when offline
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    if (sessionStatus !== 'loading') {
      void refreshAccountState();
    }
  }, [sessionStatus, refreshAccountState]);

  const loadRepos = useCallback(async () => {
    if (!githubUser) return;
    setLoadingRepos(true);
    setRepoError(null);
    try {
      const res = await fetch('/api/github/repos', { credentials: 'include' });
      const data = (await res.json()) as { repos?: GitHubRepoSummary[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not load GitHub repositories.');
      const list = data.repos || [];
      setRepos(list);
      setBranchByRepo((prev) => {
        const next = { ...prev };
        for (const r of list) {
          if (!next[r.fullName]) next[r.fullName] = r.defaultBranch;
        }
        return next;
      });
    } catch (err) {
      setRepoError(err instanceof Error ? err.message : 'Unable to load repositories.');
    } finally {
      setLoadingRepos(false);
    }
  }, [githubUser]);

  useEffect(() => {
    if (githubUser && repos.length === 0) {
      void loadRepos();
    }
  }, [githubUser, repos.length, loadRepos]);

  const loadBranches = async (repo: GitHubRepoSummary) => {
    if (branchesByRepo[repo.fullName]) return;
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
      // keep default branch
    }
  };

  const userKey = useMemo(() => {
    if (authUser?.email) return authUser.email;
    if (githubUser?.email) return githubUser.email;
    if (githubUser?.login) return `gh:${githubUser.login}`;
    return '';
  }, [authUser, githubUser]);

  const greetingName =
    authUser?.name?.split(' ')[0] ||
    githubUser?.name?.split(' ')[0] ||
    githubUser?.login ||
    authUser?.email?.split('@')[0] ||
    'Developer';

  const isSignedIn = Boolean(authUser || githubUser);
  const planDef = getPlanDefinition(planTier);
  const repoLimit = planDef.limits.maxProjects;
  const activeStep = ONBOARDING_STEPS[clampStepIndex(stepIndex)];
  const progressPct = ((clampStepIndex(stepIndex) + 1) / ONBOARDING_STEPS.length) * 100;

  const goToStep = (nextIdx: number) => {
    const clamped = clampStepIndex(nextIdx);
    setDirection(clamped >= stepIndex ? 1 : -1);
    setStepIndex(clamped);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('step', ONBOARDING_STEPS[clamped].id);
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    }
  };

  const finishAndGo = (targetUrl: string) => {
    if (userKey) markOnboardingCompleted(userKey);
    router.push(targetUrl);
  };

  const toggleGoal = (id: OnboardingGoalId) => {
    setSelectedGoals((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((g) => g !== id) : prev) : [...prev, id]
    );
  };

  const toggleRepo = (fullName: string) => {
    setSelectedRepoNames((prev) => {
      if (prev.includes(fullName)) return prev.filter((name) => name !== fullName);
      if (repoLimit !== null && prev.length >= repoLimit) return prev;
      return [...prev, fullName];
    });
  };

  const handleSyncSelected = async () => {
    if (selectedRepoNames.length === 0) {
      goToStep(stepIndex + 1);
      return;
    }
    setSyncingRepos(true);
    setRepoError(null);
    setSyncOutcome(null);
    try {
      const payload = selectedRepoNames
        .map((fullName) => repos.find((r) => r.fullName === fullName))
        .filter((r): r is GitHubRepoSummary => Boolean(r))
        .map((r) => ({
          owner: r.owner,
          name: r.name,
          fullName: r.fullName,
          htmlUrl: r.htmlUrl,
          branch: branchByRepo[r.fullName] || r.defaultBranch,
        }));

      const res = await fetch('/api/github/repos/sync-selected', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repos: payload }),
      });
      const data = (await res.json()) as Partial<SyncOutcome> & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not sync selected repositories.');
      setSyncOutcome({
        synced: data.synced || [],
        skipped: data.skipped || [],
      });
      await refreshAccountState();
    } catch (err) {
      setRepoError(err instanceof Error ? err.message : 'Unable to sync selected repositories.');
    } finally {
      setSyncingRepos(false);
    }
  };

  const handleSaveAlerts = async (advance: boolean) => {
    setSavingAlerts(true);
    setAlertsError(null);
    setAlertsSaved(false);
    try {
      const res = await fetch('/api/hub/settings', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(alertSettings),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Unable to save alert preferences.');
      }
      setAlertsSaved(true);
      if (advance) goToStep(stepIndex + 1);
    } catch (err) {
      setAlertsError(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSavingAlerts(false);
    }
  };

  const handleCreateKey = async () => {
    setCreatingKey(true);
    setKeyError(null);
    try {
      const res = await fetch('/api/hub/keys', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: keyLabel.trim() || 'Primary Next.js App' }),
      });
      const data = (await res.json()) as {
        rawKey?: string;
        publicRecord?: { prefix?: string };
        error?: string;
      };
      if (!res.ok || !data.rawKey) {
        throw new Error(data.error || 'Unable to create API key.');
      }
      setRevealedKey(data.rawKey);
      setKeyPrefix(data.publicRecord?.prefix || null);
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : 'Could not create API key.');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleApproveCli = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliCode.trim()) return;
    setCliLoading(true);
    setCliStatus(null);
    try {
      const res = await fetch('/api/cli/device/approve', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userCode: cliCode.trim() }),
      });
      const data = (await res.json()) as { email?: string; prefix?: string; error?: string };
      if (!res.ok) {
        setCliStatus({ ok: false, text: data.error || 'Could not authorize device code.' });
      } else {
        setCliStatus({
          ok: true,
          text: `Authorized ${data.email} (key ${data.prefix}). Your CLI will continue automatically.`,
        });
        setCliCode('');
      }
    } finally {
      setCliLoading(false);
    }
  };

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://widway-studio-watch-next.vercel.app';
  const installSnippet = `npm install --save-dev ${origin}/registry/next-depwatcher/-/latest.tgz`;
  const nextConfigSnippet = `import { withNextDepWatcher } from 'next-depwatcher';\n\nexport default withNextDepWatcher(\n  { reactStrictMode: true },\n  { serverUrl: '${origin}' }\n);`;

  const filteredRepos = repos.filter((r) => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      r.fullName.toLowerCase().includes(q) ||
      (r.language || '').toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q)
    );
  });

  if (checkingAuth && !isSignedIn) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F5F5F7] dark:bg-[#0F1013]">
        <div className="flex items-center gap-2.5 text-sm text-[#6E6E73] dark:text-[#A1A6B0]">
          <Loader2 className="h-4 w-4 animate-spin text-[#0071E3]" />
          <span>Preparing your setup…</span>
        </div>
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#F5F5F7] px-4 py-8 text-[#1D1D1F] dark:bg-[#0F1013] dark:text-[#F2F3F5]">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between">
          <button
            type="button"
            onClick={() => router.push('/')}
            className="inline-flex items-center gap-2 font-display text-[17px] font-semibold tracking-[-0.03em]"
          >
            <BrandLogo size={22} title="next-depwatcher logo" />
            next-depwatcher
          </button>
          <AnimatedThemeToggler
            theme={theme}
            onThemeChange={setTheme}
            duration={450}
            variant="circle"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#1C1F26] dark:text-[#F2F3F5]"
          />
        </div>
        <div className="mx-auto my-auto w-full max-w-md py-12">
          <div className="apple-card space-y-5 rounded-[24px] p-7 text-center">
            <BrandLogo size={40} className="mx-auto" title="next-depwatcher logo" />
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-semibold tracking-[-0.03em]">
                Sign in to start setup
              </h1>
              <p className="text-sm text-[#6E6E73] dark:text-[#A1A6B0]">
                Connect GitHub or sign in with email to walk through repository sync, alerts, and CLI setup.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <GitHubConnectButton
                label="Continue with GitHub"
                className="w-full"
                onConnected={async () => {
                  await refreshAccountState();
                  goToStep(1);
                }}
                onError={setRepoError}
              />
              <button
                type="button"
                onClick={() => router.push('/?view=login')}
                className="w-full rounded-full border border-black/[0.1] bg-white px-5 py-2.5 text-sm font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.14] dark:bg-[#1C1F26] dark:text-[#F2F3F5]"
              >
                Use Email &amp; Password
              </button>
              <button
                type="button"
                onClick={() => router.push('/?view=overview')}
                className="pt-1 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A6B0]"
              >
                Explore Demo Instead
              </button>
            </div>
            {repoError && <p className="text-xs text-[#D70015]">{repoError}</p>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#F5F5F7] text-[#1D1D1F] dark:bg-[#0F1013] dark:text-[#F2F3F5]">
      {/* Minimal Wizard Header */}
      <header className="sticky top-0 z-20 border-b border-black/[0.06] bg-[#F5F5F7]/85 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#0F1013]/85">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => finishAndGo('/?view=hub')}
            className="inline-flex shrink-0 items-center gap-2 font-display text-[16px] font-semibold tracking-[-0.03em]"
          >
            <BrandLogo size={20} title="next-depwatcher logo" />
            <span>next-depwatcher</span>
          </button>

          <span className="font-mono text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A6B0]">
            Step {stepIndex + 1} of {ONBOARDING_STEPS.length}
          </span>

          <div className="flex items-center gap-2">
            <AnimatedThemeToggler
              theme={theme}
              onThemeChange={setTheme}
              duration={450}
              variant="circle"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#1C1F26] dark:text-[#F2F3F5]"
            />
            <button
              type="button"
              onClick={() => finishAndGo('/?view=hub')}
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-[#A1A6B0] dark:hover:bg-white/[0.08]"
            >
              Skip to Hub
            </button>
          </div>
        </div>
        {/* Thin progress bar */}
        <div className="h-[2px] w-full bg-black/[0.05] dark:bg-white/[0.08]">
          <motion.div
            className="h-full bg-[#0071E3]"
            initial={false}
            animate={{ width: `${progressPct}%` }}
            transition={SPRING_SNAPPY}
          />
        </div>
      </header>

      {/* Main Centered Single-Question Stage */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
        {/* Stepper Pills */}
        <nav aria-label="Onboarding steps" className="mb-6 flex items-center justify-center gap-1.5 sm:gap-2">
          {ONBOARDING_STEPS.map((s, idx) => {
            const isCurrent = idx === stepIndex;
            const isDone = idx < stepIndex;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStep(idx)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors sm:px-3 ${
                  isCurrent
                    ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#1D1D1F]'
                    : isDone
                      ? 'bg-[#0071E3]/12 text-[#0071E3] hover:bg-[#0071E3]/20 dark:bg-[#0A84FF]/20 dark:text-[#66B2FF]'
                      : 'text-[#86868B] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                }`}
              >
                {isDone && <Check className="h-3 w-3 stroke-[2.5]" />}
                <span className="hidden sm:inline">{s.label}</span>
                <span className="sm:hidden">{s.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Animated Step Card */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={activeStep.id}
            initial={{ opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24 }}
            transition={{ duration: 0.24, ease: EASE_APPLE }}
            className="apple-card rounded-[24px] p-5 sm:p-8"
          >
            <header className="mb-6 space-y-1.5">
              {stepIndex === 0 && (
                <p className="text-xs font-medium text-[#0071E3] dark:text-[#66B2FF]">
                  Welcome, {greetingName}
                  {githubUser ? ` (@${githubUser.login})` : ''}
                </p>
              )}
              <h1 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white sm:text-3xl">
                {activeStep.title}
              </h1>
              <p className="text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
                {activeStep.description}
              </p>
            </header>

            {/* STEP 1: Goals & Plan */}
            {activeStep.id === 'welcome' && (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  {ONBOARDING_GOALS.map((goal) => {
                    const Icon = GOAL_ICONS[goal.id];
                    const selected = selectedGoals.includes(goal.id);
                    return (
                      <button
                        key={goal.id}
                        type="button"
                        onClick={() => toggleGoal(goal.id)}
                        aria-pressed={selected}
                        className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                          selected
                            ? 'border-[#0071E3] bg-[#0071E3]/[0.06] dark:border-[#0A84FF] dark:bg-[#0A84FF]/15'
                            : 'border-black/[0.08] bg-[#FBFBFD] hover:border-black/[0.16] dark:border-white/[0.1] dark:bg-[#1C1F26]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <Icon
                            className={`h-4.5 w-4.5 ${
                              selected ? 'text-[#0071E3] dark:text-[#66B2FF]' : 'text-[#6E6E73] dark:text-[#A1A6B0]'
                            }`}
                          />
                          {selected && (
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0071E3] text-white">
                              <Check className="h-3 w-3 stroke-[2.75]" />
                            </span>
                          )}
                        </div>
                        <p className="mt-3 text-sm font-semibold text-[#1D1D1F] dark:text-white">
                          {goal.title}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
                          {goal.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.06] bg-[#F5F5F7] px-4 py-3 text-xs dark:border-white/[0.08] dark:bg-[#1C1F26]">
                  <span className="text-[#6E6E73] dark:text-[#A1A6B0]">
                    Active plan:{' '}
                    <strong className="font-semibold text-[#1D1D1F] dark:text-white">
                      {planDef.name}
                    </strong>{' '}
                    ({repoLimit === null ? 'Unlimited repos' : `up to ${repoLimit} repos`})
                  </span>
                  <button
                    type="button"
                    onClick={() => router.push('/pricing')}
                    className="font-medium text-[#0071E3] hover:underline dark:text-[#66B2FF]"
                  >
                    View plans
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: GitHub Repositories */}
            {activeStep.id === 'repos' && (
              <div className="space-y-4">
                {!githubUser ? (
                  <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-black/[0.14] bg-[#FBFBFD] px-6 py-10 text-center dark:border-white/[0.16] dark:bg-[#1C1F26]">
                    <GitHubIcon className="h-8 w-8 text-[#1D1D1F] dark:text-white" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold">Connect GitHub to import repositories</p>
                      <p className="max-w-sm text-xs text-[#6E6E73] dark:text-[#A1A6B0]">
                        Pick any branch to scan right away, or skip and connect later using the CLI.
                      </p>
                    </div>
                    <GitHubConnectButton
                      label="Connect GitHub"
                      onConnected={async () => {
                        setRepoError(null);
                        await refreshAccountState();
                      }}
                      onError={setRepoError}
                    />
                    {!githubConfigured && (
                      <p className="text-[11px] text-[#86868B]">
                        Set <span className="font-mono">GITHUB_CLIENT_ID</span> &amp;{' '}
                        <span className="font-mono">GITHUB_CLIENT_SECRET</span> on the server to enable OAuth.
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="relative min-w-[200px] flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                        <input
                          type="text"
                          value={repoSearch}
                          onChange={(e) => setRepoSearch(e.target.value)}
                          placeholder="Filter your repositories…"
                          className="w-full rounded-full border border-black/[0.1] bg-[#F5F5F7] py-1.5 pl-9 pr-3 text-xs outline-none focus:border-[#0071E3] focus:bg-white dark:border-white/[0.12] dark:bg-[#1C1F26]"
                        />
                      </div>
                      <span className="font-mono text-[11px] text-[#6E6E73] dark:text-[#A1A6B0]">
                        {selectedRepoNames.length}
                        {repoLimit !== null ? ` / ${repoLimit}` : ''} selected
                      </span>
                    </div>

                    <div className="max-h-[290px] divide-y divide-black/[0.06] overflow-y-auto rounded-2xl border border-black/[0.08] bg-white dark:divide-white/[0.08] dark:border-white/[0.1] dark:bg-[#16181D]">
                      {loadingRepos ? (
                        <div className="flex items-center justify-center gap-2 py-10 text-xs text-[#86868B]">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Loading repositories for @{githubUser.login}…
                        </div>
                      ) : filteredRepos.length === 0 ? (
                        <p className="py-10 text-center text-xs text-[#86868B]">
                          No matching repositories found.
                        </p>
                      ) : (
                        filteredRepos.slice(0, 40).map((repo) => {
                          const checked = selectedRepoNames.includes(repo.fullName);
                          const disabled = !checked && repoLimit !== null && selectedRepoNames.length >= repoLimit;
                          const branches = branchesByRepo[repo.fullName];
                          const selectedBranch = branchByRepo[repo.fullName] || repo.defaultBranch;
                          return (
                            <div
                              key={repo.id}
                              className={`flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between ${
                                disabled ? 'opacity-55' : ''
                              }`}
                            >
                              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={disabled}
                                  onChange={() => toggleRepo(repo.fullName)}
                                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#0071E3]"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate font-mono text-xs font-semibold">
                                      {repo.fullName}
                                    </span>
                                    {repo.isPrivate && <Lock className="h-3 w-3 shrink-0 text-[#86868B]" />}
                                  </div>
                                  <p className="truncate text-[11px] text-[#6E6E73] dark:text-[#A1A6B0]">
                                    {repo.description || repo.language || 'Repository'}
                                  </p>
                                </div>
                              </label>

                              <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/[0.08] bg-[#F5F5F7] px-2.5 py-1 dark:border-white/[0.1] dark:bg-[#1C1F26]">
                                <GitBranch className="h-3 w-3 text-[#6E6E73]" />
                                <select
                                  aria-label={`Branch for ${repo.fullName}`}
                                  value={selectedBranch}
                                  onFocus={() => void loadBranches(repo)}
                                  onChange={(e) =>
                                    setBranchByRepo((prev) => ({
                                      ...prev,
                                      [repo.fullName]: e.target.value,
                                    }))
                                  }
                                  className="max-w-[120px] truncate bg-transparent font-mono text-[11px] outline-none"
                                >
                                  {(branches && branches.length > 0
                                    ? branches.map((b) => b.name)
                                    : [repo.defaultBranch]
                                  ).map((bName) => (
                                    <option key={bName} value={bName}>
                                      {bName}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {syncOutcome && (
                      <div className="space-y-1.5 rounded-2xl border border-[#248A3D]/25 bg-[#F2FBF4] px-4 py-3 text-xs text-[#1B6B2E] dark:border-[#248A3D]/35 dark:bg-[#122618] dark:text-[#6EE78F]">
                        <p className="flex items-center gap-1.5 font-semibold">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          Synced {syncOutcome.synced.length} repo{syncOutcome.synced.length === 1 ? '' : 's'}
                          {syncOutcome.skipped.length > 0 ? ` · ${syncOutcome.skipped.length} skipped` : ''}
                        </p>
                        {syncOutcome.skipped.slice(0, 3).map((s) => (
                          <p key={s.fullName} className="text-[11px] opacity-85">
                            Skipped {s.fullName}: {s.reason}
                          </p>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {repoError && (
                  <p className="flex items-center gap-1.5 text-xs text-[#D70015]">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {repoError}
                  </p>
                )}
              </div>
            )}

            {/* STEP 3: Alert Preferences */}
            {activeStep.id === 'alerts' && (
              <div className="space-y-5">
                {!emailProviderConfigured && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#9A6700]/20 bg-[#FFF8E6] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#7D5200] dark:border-[#9A6700]/35 dark:bg-[#2A200B] dark:text-[#F6C867]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      In-app alerts are active immediately. Add <span className="font-mono font-semibold">RESEND_API_KEY</span> on the server for inbox email delivery.
                    </span>
                  </div>
                )}

                <label className="block text-xs">
                  <span className="font-medium text-[#6E6E73] dark:text-[#A1A6B0]">Alert email address</span>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                    <input
                      type="email"
                      value={alertSettings.alertEmail}
                      onChange={(e) => setAlertSettings({ ...alertSettings, alertEmail: e.target.value })}
                      placeholder="you@company.com"
                      className="w-full rounded-xl border border-black/[0.1] bg-[#F5F5F7] py-2.5 pl-9 pr-3.5 text-xs outline-none focus:border-[#0071E3] focus:bg-white dark:border-white/[0.12] dark:bg-[#1C1F26]"
                    />
                  </div>
                </label>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A6B0]">
                    Minimum severity to alert on
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {SEVERITY_OPTIONS.map((opt) => {
                      const active = alertSettings.minAlertSeverity === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAlertSettings({ ...alertSettings, minAlertSeverity: opt.id })}
                          aria-pressed={active}
                          className={`rounded-xl border px-3.5 py-3 text-left transition-all ${
                            active
                              ? 'border-[#0071E3] bg-[#0071E3]/[0.06] dark:border-[#0A84FF] dark:bg-[#0A84FF]/15'
                              : 'border-black/[0.08] bg-[#FBFBFD] hover:border-black/[0.16] dark:border-white/[0.1] dark:bg-[#1C1F26]'
                          }`}
                        >
                          <p className="text-xs font-semibold">{opt.label}</p>
                          <p className="mt-0.5 text-[11px] text-[#6E6E73] dark:text-[#A1A6B0]">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 rounded-2xl border border-black/[0.06] bg-[#FBFBFD] p-4 text-xs dark:border-white/[0.08] dark:bg-[#1C1F26]">
                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <span>Email notifications</span>
                    <input
                      type="checkbox"
                      checked={alertSettings.emailAlertsEnabled}
                      onChange={(e) => setAlertSettings({ ...alertSettings, emailAlertsEnabled: e.target.checked })}
                      className="h-4 w-4 accent-[#0071E3]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <span>Live in-app pop-up banners</span>
                    <input
                      type="checkbox"
                      checked={alertSettings.popupAlertsEnabled}
                      onChange={(e) => setAlertSettings({ ...alertSettings, popupAlertsEnabled: e.target.checked })}
                      className="h-4 w-4 accent-[#0071E3]"
                    />
                  </label>
                  <div className="flex items-center justify-between gap-3 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
                    <span className="inline-flex items-center gap-1.5 text-[#6E6E73] dark:text-[#A1A6B0]">
                      <Bell className="h-3.5 w-3.5" />
                      Browser push alerts
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (typeof window !== 'undefined' && 'Notification' in window) {
                          setBrowserPerm(await Notification.requestPermission());
                        }
                      }}
                      className="font-medium text-[#0071E3] hover:underline dark:text-[#66B2FF]"
                    >
                      {browserPerm === 'granted'
                        ? 'Enabled'
                        : browserPerm === 'denied'
                          ? 'Blocked'
                          : browserPerm === 'unsupported'
                            ? 'In-app only'
                            : 'Allow'}
                    </button>
                  </div>
                </div>

                {alertsError && <p className="text-xs text-[#D70015]">{alertsError}</p>}
                {alertsSaved && !alertsError && (
                  <p className="text-xs text-[#248A3D]">Alert preferences saved.</p>
                )}
              </div>
            )}

            {/* STEP 4: CLI & API Key */}
            {activeStep.id === 'setup' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-black/[0.08] bg-[#FBFBFD] p-4 dark:border-white/[0.1] dark:bg-[#1C1F26]">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <KeyRound className="h-4 w-4 text-[#0071E3]" />
                    <span>Create an API key for CLI &amp; CI scans</span>
                  </div>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={keyLabel}
                      onChange={(e) => setKeyLabel(e.target.value)}
                      placeholder="Key label (e.g. GitHub Actions)"
                      className="min-w-0 flex-1 rounded-xl border border-black/[0.1] bg-white px-3.5 py-2 text-xs outline-none focus:border-[#0071E3] dark:border-white/[0.12] dark:bg-[#16181D]"
                    />
                    <button
                      type="button"
                      disabled={creatingKey}
                      onClick={() => void handleCreateKey()}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-medium text-white hover:bg-black disabled:opacity-60 dark:bg-[#F5F5F7] dark:text-[#1D1D1F]"
                    >
                      {creatingKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                      Generate Key
                    </button>
                  </div>
                  {keyError && <p className="mt-2 text-xs text-[#D70015]">{keyError}</p>}
                  {revealedKey && (
                    <div className="mt-3 rounded-xl border border-[#248A3D]/25 bg-[#F2FBF4] p-3 text-xs dark:border-[#248A3D]/35 dark:bg-[#122618]">
                      <p className="font-medium text-[#1B6B2E] dark:text-[#6EE78F]">
                        Save this key now — it won&apos;t be shown again:
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <code className="min-w-0 flex-1 truncate font-mono text-[11px]">{revealedKey}</code>
                        <button
                          type="button"
                          onClick={() => void copyText('onboarding-key', revealedKey)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#0071E3] shadow-sm dark:bg-[#1C1F26]"
                        >
                          {copiedId === 'onboarding-key' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedId === 'onboarding-key' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <form
                  onSubmit={(e) => void handleApproveCli(e)}
                  className="rounded-2xl border border-black/[0.08] bg-[#FBFBFD] p-4 dark:border-white/[0.1] dark:bg-[#1C1F26]"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Terminal className="h-4 w-4 text-[#0071E3]" />
                    <span>Approve a CLI device code (optional)</span>
                  </div>
                  <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={cliCode}
                      onChange={(e) => setCliCode(e.target.value.toUpperCase())}
                      placeholder="WDW-1A2B-3C4D"
                      className="min-w-0 flex-1 rounded-xl border border-black/[0.1] bg-white px-3.5 py-2 font-mono text-xs uppercase outline-none focus:border-[#0071E3] dark:border-white/[0.12] dark:bg-[#16181D]"
                    />
                    <button
                      type="submit"
                      disabled={cliLoading || !cliCode.trim()}
                      className="shrink-0 rounded-full bg-[#0071E3] px-4 py-2 text-xs font-medium text-white hover:bg-[#0077ED] disabled:opacity-50"
                    >
                      {cliLoading ? 'Approving…' : 'Authorize'}
                    </button>
                  </div>
                  {cliStatus && (
                    <p className={`mt-2 text-xs ${cliStatus.ok ? 'text-[#248A3D]' : 'text-[#D70015]'}`}>
                      {cliStatus.text}
                    </p>
                  )}
                </form>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A6B0]">
                      <span>Install command</span>
                      <button
                        type="button"
                        onClick={() => void copyText('install', installSnippet)}
                        className="text-[#0071E3]"
                      >
                        {copiedId === 'install' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="overflow-x-auto rounded-xl border border-black/[0.06] bg-[#F5F5F7] p-3 font-mono text-[10.5px] dark:border-white/[0.08] dark:bg-[#16181D]">
                      {installSnippet}
                    </pre>
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A6B0]">
                      <span>next.config.mjs</span>
                      <button
                        type="button"
                        onClick={() => void copyText('nextcfg', nextConfigSnippet)}
                        className="text-[#0071E3]"
                      >
                        {copiedId === 'nextcfg' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="overflow-x-auto rounded-xl border border-black/[0.06] bg-[#F5F5F7] p-3 font-mono text-[10.5px] dark:border-white/[0.08] dark:bg-[#16181D]">
                      {nextConfigSnippet}
                    </pre>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: Summary / Ready */}
            {activeStep.id === 'done' && (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-black/[0.06] bg-[#FBFBFD] p-4 dark:border-white/[0.08] dark:bg-[#1C1F26]">
                    <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A6B0]">Repositories</p>
                    <p className="mt-1 font-display text-lg font-semibold">
                      {existingProjects.length} connected
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6E6E73] dark:text-[#A1A6B0]">
                      {syncOutcome ? `${syncOutcome.synced.length} synced during setup` : 'Add or sync anytime from Hub'}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-black/[0.06] bg-[#FBFBFD] p-4 dark:border-white/[0.08] dark:bg-[#1C1F26]">
                    <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A6B0]">Alerts</p>
                    <p className="mt-1 font-display text-lg font-semibold capitalize">
                      {alertSettings.minAlertSeverity === 'ALL'
                        ? 'Every sync'
                        : `${alertSettings.minAlertSeverity.toLowerCase()}+`}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#6E6E73] dark:text-[#A1A6B0]">
                      {alertSettings.alertEmail || 'In-app Notification Center'}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-black/[0.06] bg-[#FBFBFD] p-4 dark:border-white/[0.08] dark:bg-[#1C1F26]">
                    <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A6B0]">API Key</p>
                    <p className="mt-1 font-mono text-xs font-semibold">
                      {keyPrefix || 'Not created yet'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6E6E73] dark:text-[#A1A6B0]">
                      Manage or revoke keys in Hub
                    </p>
                  </div>
                  <div className="rounded-2xl border border-black/[0.06] bg-[#FBFBFD] p-4 dark:border-white/[0.08] dark:bg-[#1C1F26]">
                    <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A6B0]">Focus Areas</p>
                    <p className="mt-1 text-xs font-semibold capitalize">
                      {selectedGoals.join(' · ')}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6E6E73] dark:text-[#A1A6B0]">
                      Plan: {planDef.name}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => finishAndGo('/?view=hub')}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#0071E3] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0077ED]"
                  >
                    <Sparkles className="h-4 w-4" />
                    Open Developer Hub
                  </button>
                  <button
                    type="button"
                    onClick={() => finishAndGo('/?view=overview')}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-black/[0.1] bg-white px-5 py-2.5 text-sm font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.14] dark:bg-[#1C1F26] dark:text-[#F2F3F5]"
                  >
                    Inspect Overview
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Footer Controls */}
            {activeStep.id !== 'done' && (
              <footer className="mt-7 flex items-center justify-between gap-3 border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => goToStep(stepIndex - 1)}
                  disabled={stepIndex === 0}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] disabled:invisible dark:text-[#A1A6B0]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => goToStep(stepIndex + 1)}
                    className="rounded-full px-3 py-2 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A6B0]"
                  >
                    Skip
                  </button>

                  {activeStep.id === 'repos' && githubUser && selectedRepoNames.length > 0 && !syncOutcome ? (
                    <button
                      type="button"
                      disabled={syncingRepos}
                      onClick={() => void handleSyncSelected()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0077ED] disabled:opacity-60"
                    >
                      {syncingRepos && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {syncingRepos
                        ? 'Syncing…'
                        : `Sync ${selectedRepoNames.length} repo${selectedRepoNames.length === 1 ? '' : 's'}`}
                    </button>
                  ) : activeStep.id === 'alerts' ? (
                    <button
                      type="button"
                      disabled={savingAlerts}
                      onClick={() => void handleSaveAlerts(true)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0077ED] disabled:opacity-60"
                    >
                      {savingAlerts && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save &amp; Continue
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => goToStep(stepIndex + 1)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0077ED]"
                    >
                      Continue
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </footer>
            )}
          </motion.section>
        </AnimatePresence>
      </main>
    </div>
  );
}
