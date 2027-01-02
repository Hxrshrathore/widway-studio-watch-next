export type OnboardingStepId = 'welcome' | 'repos' | 'alerts' | 'setup' | 'done';

export interface OnboardingStepMeta {
  id: OnboardingStepId;
  label: string;
  shortLabel: string;
  title: string;
  description: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStepMeta[] = [
  {
    id: 'welcome',
    label: 'Goals',
    shortLabel: 'Goals',
    title: 'What are you protecting with next-depwatcher?',
    description: 'Pick what you plan to monitor so we can highlight the right setup steps.',
  },
  {
    id: 'repos',
    label: 'Repositories',
    shortLabel: 'Repos',
    title: 'Choose repositories to watch',
    description: 'Connect GitHub and pick the exact repositories and branches you want scanned first.',
  },
  {
    id: 'alerts',
    label: 'Alerts',
    shortLabel: 'Alerts',
    title: 'How should we notify you?',
    description: 'Set your alert destination and minimum severity so only real risks interrupt you.',
  },
  {
    id: 'setup',
    label: 'CLI & Key',
    shortLabel: 'CLI',
    title: 'Connect your CLI or Next.js build',
    description: 'Optional: generate a scoped API key, authorize a CLI login code, or add the config hook.',
  },
  {
    id: 'done',
    label: 'Ready',
    shortLabel: 'Done',
    title: 'Your workspace is ready',
    description: 'Jump into the Hub or inspect your first scanned dependency graph.',
  },
] as const;

export type OnboardingGoalId = 'nextjs' | 'node' | 'registry' | 'mcp';

export interface OnboardingGoalOption {
  id: OnboardingGoalId;
  title: string;
  description: string;
}

export const ONBOARDING_GOALS: readonly OnboardingGoalOption[] = [
  {
    id: 'nextjs',
    title: 'Next.js & React Apps',
    description: 'Catch phantom imports, build plugins, and CVEs across your lockfile.',
  },
  {
    id: 'node',
    title: 'Node.js APIs & CLI Tools',
    description: 'Score production vs dev exposure and run CI checks with --fail-on.',
  },
  {
    id: 'registry',
    title: 'Private npm Registry',
    description: 'Publish and install scoped packages directly from /registry/.',
  },
  {
    id: 'mcp',
    title: 'AI Coding Agents (MCP)',
    description: 'Let Claude Code, Cursor, or VS Code query and fix bugs via /mcp.',
  },
] as const;

const STORAGE_PREFIX = 'widway_onboarding_v1:';
const REPO_NAME_RE = /^[a-zA-Z0-9._-]+$/;

export function parseOnboardingStepParam(raw: string | null | undefined): number {
  if (!raw) return 0;
  const clean = raw.trim().toLowerCase();
  const idx = ONBOARDING_STEPS.findIndex((s) => s.id === clean);
  if (idx >= 0) return idx;
  const numeric = Number(clean);
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= ONBOARDING_STEPS.length) {
    return numeric - 1;
  }
  return 0;
}

export function clampStepIndex(index: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, Math.floor(index)));
}

export function getOnboardingStorageKey(userKey: string): string {
  const clean = String(userKey || 'anon').trim().toLowerCase().slice(0, 160) || 'anon';
  return `${STORAGE_PREFIX}${clean}`;
}

export function hasCompletedOnboarding(userKey: string): boolean {
  if (typeof window === 'undefined' || !userKey) return false;
  try {
    return window.localStorage.getItem(getOnboardingStorageKey(userKey)) === 'done';
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(userKey: string): void {
  if (typeof window === 'undefined' || !userKey) return;
  try {
    window.localStorage.setItem(getOnboardingStorageKey(userKey), 'done');
  } catch {
    // ignore quota errors
  }
}

export function shouldAutoStartOnboarding(input: {
  completed: boolean;
  connectedProjectCount: number;
  hasPendingCliCode?: boolean;
}): boolean {
  if (input.completed) return false;
  if (input.connectedProjectCount > 0) return false;
  if (input.hasPendingCliCode) return false;
  return true;
}

export interface SelectedRepoRequest {
  owner: string;
  name: string;
  branch: string;
  fullName: string;
  htmlUrl: string;
}

export function validateSelectedRepoList(raw: unknown): SelectedRepoRequest[] {
  if (!Array.isArray(raw)) return [];
  const out: SelectedRepoRequest[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, 25)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const owner = typeof obj.owner === 'string' ? obj.owner.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    const branch = typeof obj.branch === 'string' ? obj.branch.trim() : 'main';
    if (!owner || !name || owner.length > 100 || name.length > 100) continue;
    if (!REPO_NAME_RE.test(owner) || !REPO_NAME_RE.test(name)) continue;
    if (
      !branch ||
      branch.length > 200 ||
      branch.startsWith('-') ||
      branch.includes('..') ||
      /[\s~^:?*\[\\]/.test(branch)
    ) {
      continue;
    }
    const fullName = `${owner}/${name}`;
    if (seen.has(fullName.toLowerCase())) continue;
    seen.add(fullName.toLowerCase());
    const htmlUrl =
      typeof obj.htmlUrl === 'string' && obj.htmlUrl.startsWith('https://github.com/')
        ? obj.htmlUrl.slice(0, 300)
        : `https://github.com/${fullName}`;
    out.push({ owner, name, branch, fullName, htmlUrl });
  }
  return out;
}
