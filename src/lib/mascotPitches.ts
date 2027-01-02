import type { PublicRoute } from '../shared/publicPages';

export type MascotPitchCategory = 'registry' | 'maintainer' | 'mcp' | 'pricing';

export type MascotPitchAction =
  | { type: 'route'; route: PublicRoute }
  | { type: 'external'; href: string }
  | { type: 'login' };

export interface MascotPitch {
  id: string;
  category: MascotPitchCategory;
  kicker: string;
  message: string;
  ctaLabel: string;
  action: MascotPitchAction;
  mood: 'curious' | 'excited' | 'celebrate';
  /** Contexts where this pitch feels natural ('*' matches all screens). */
  contexts: readonly string[];
}

export const MAINTAINER_GITHUB_URL = 'https://github.com/Hxrshrathore';
export const PROJECT_GITHUB_URL = 'https://github.com/Hxrshrathore/widway-studio-watch-next';

export const AUTO_NUDGE_INITIAL_DELAY_MS = 12_000;
export const AUTO_NUDGE_INTERVAL_MS = 26_000;
export const AUTO_NUDGE_VISIBLE_MS = 9_500;

export const MASCOT_PITCHES: readonly MascotPitch[] = [
  {
    id: 'registry-install',
    category: 'registry',
    kicker: 'next-depwatcher Registry',
    message: 'Install unscoped next-depwatcher from our live npm registry — zero install scripts, SHA-512 verified.',
    ctaLabel: 'Explore Registry',
    action: { type: 'route', route: 'registry' },
    mood: 'excited',
    contexts: ['landing', 'mcp', 'pricing', 'docs', 'studio', 'login', 'changelog', 'faq', 'security', 'privacy', 'terms', 'refund', 'shipping', 'contact', 'license'],
  },
  {
    id: 'maintainer-github',
    category: 'maintainer',
    kicker: 'Maintained by Hxrshrathore',
    message: 'next-depwatcher is built and maintained in the open by Hxrshrathore. Star the repo or open an issue on GitHub.',
    ctaLabel: 'Visit GitHub',
    action: { type: 'external', href: MAINTAINER_GITHUB_URL },
    mood: 'curious',
    contexts: ['*'],
  },
  {
    id: 'registry-publish',
    category: 'registry',
    kicker: 'Private npm Publish',
    message: 'Host your team’s packages on the built-in registry with one token and durable NeonDB tarball storage.',
    ctaLabel: 'Open Registry',
    action: { type: 'route', route: 'registry' },
    mood: 'excited',
    contexts: ['landing', 'pricing', 'docs', 'registry', 'studio', 'mcp'],
  },
  {
    id: 'maintainer-oss',
    category: 'maintainer',
    kicker: 'Built for Developers',
    message: 'Zero-script scanning, local tinyasr voice dictation, and honest CVSS v3.1 scoring — crafted by Hxrshrathore.',
    ctaLabel: 'See Source',
    action: { type: 'external', href: PROJECT_GITHUB_URL },
    mood: 'celebrate',
    contexts: ['*'],
  },
  {
    id: 'mcp-pro',
    category: 'mcp',
    kicker: 'MCP Server · Pro',
    message: 'Connect Claude or Cursor to 8 live /mcp tools and patch dependency issues straight from chat.',
    ctaLabel: 'See MCP Tools',
    action: { type: 'route', route: 'mcp' },
    mood: 'excited',
    contexts: ['landing', 'registry', 'pricing', 'docs', 'studio', 'faq'],
  },
  {
    id: 'pricing-annual',
    category: 'pricing',
    kicker: 'Start Free · Save 20%',
    message: 'Scan up to 3 repos free with no card — or go annual Pro for unlimited repos, publishing & /mcp.',
    ctaLabel: 'View Plans',
    action: { type: 'route', route: 'pricing' },
    mood: 'curious',
    contexts: ['landing', 'mcp', 'registry', 'docs', 'studio', 'login'],
  },
  {
    id: 'registry-start-free',
    category: 'registry',
    kicker: 'next-depwatcher Cloud',
    message: 'Link GitHub in seconds to catch hidden Next.js dependency risks before they reach production.',
    ctaLabel: 'Start Free',
    action: { type: 'login' },
    mood: 'excited',
    contexts: ['landing', 'registry', 'pricing', 'mcp', 'docs', 'changelog', 'faq'],
  },
] as const;

export function getPitchesForContext(context: string): MascotPitch[] {
  const matched = MASCOT_PITCHES.filter(
    (pitch) => pitch.contexts.includes('*') || pitch.contexts.includes(context)
  );
  return matched.length > 0 ? matched : [...MASCOT_PITCHES];
}

/**
 * Picks the next pitch while interleaving Registry and maintainer
 * spotlights and avoiding back-to-back repeats of the same category or ID.
 */
export function pickNextPitch(options: {
  context: string;
  lastPitchId?: string | null;
  lastCategory?: MascotPitchCategory | null;
  seenIds?: readonly string[];
  preferCategory?: MascotPitchCategory;
}): MascotPitch {
  const pool = getPitchesForContext(options.context);
  const seenSet = new Set(options.seenIds ?? []);

  if (options.preferCategory) {
    const preferred = pool.filter(
      (p) => p.category === options.preferCategory && p.id !== options.lastPitchId
    );
    if (preferred.length > 0) {
      const unseenPreferred = preferred.filter((p) => !seenSet.has(p.id));
      return unseenPreferred[0] ?? preferred[0];
    }
  }

  const unseenDiffCat = pool.filter(
    (p) => !seenSet.has(p.id) && p.category !== options.lastCategory && p.id !== options.lastPitchId
  );
  if (unseenDiffCat.length > 0) {
    if (options.lastCategory === 'registry') {
      const maintainer = unseenDiffCat.find((p) => p.category === 'maintainer');
      if (maintainer) return maintainer;
    }
    if (options.lastCategory === 'maintainer') {
      const registry = unseenDiffCat.find((p) => p.category === 'registry');
      if (registry) return registry;
    }
    return unseenDiffCat[0];
  }

  const unseen = pool.filter((p) => !seenSet.has(p.id) && p.id !== options.lastPitchId);
  if (unseen.length > 0) return unseen[0];

  const diffCat = pool.filter(
    (p) => p.category !== options.lastCategory && p.id !== options.lastPitchId
  );
  if (diffCat.length > 0) {
    if (options.lastCategory === 'registry') {
      const maintainer = diffCat.find((p) => p.category === 'maintainer');
      if (maintainer) return maintainer;
    }
    if (options.lastCategory === 'maintainer') {
      const registry = diffCat.find((p) => p.category === 'registry');
      if (registry) return registry;
    }
    return diffCat[0];
  }

  return pool.find((p) => p.id !== options.lastPitchId) ?? pool[0];
}

export function shouldAutoNudge(state: {
  elapsedMs: number;
  hasShownAutoOnce: boolean;
  dismissedAuto: boolean;
  minimized: boolean;
  hovered: boolean;
  bubbleOpen: boolean;
}): boolean {
  if (state.minimized || state.dismissedAuto || state.hovered || state.bubbleOpen) {
    return false;
  }
  const threshold = state.hasShownAutoOnce ? AUTO_NUDGE_INTERVAL_MS : AUTO_NUDGE_INITIAL_DELAY_MS;
  return state.elapsedMs >= threshold;
}
