import type { PublicRoute } from '../shared/publicPages';

export type MascotPitchCategory = 'registry' | 'studio' | 'mcp' | 'pricing';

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

export const WIDEWAY_STUDIO_URL = 'https://wideway-studio.vercel.app/';

export const AUTO_NUDGE_INITIAL_DELAY_MS = 12_000;
export const AUTO_NUDGE_INTERVAL_MS = 26_000;
export const AUTO_NUDGE_VISIBLE_MS = 9_500;

export const MASCOT_PITCHES: readonly MascotPitch[] = [
  {
    id: 'registry-install',
    category: 'registry',
    kicker: 'Next Registry',
    message: 'Install @wideway-studio/next-watch from our live npm registry — zero install scripts, SHA-512 verified.',
    ctaLabel: 'Explore Registry',
    action: { type: 'route', route: 'registry' },
    mood: 'excited',
    contexts: ['landing', 'mcp', 'pricing', 'docs', 'studio', 'login', 'changelog', 'faq', 'security', 'privacy', 'terms', 'license'],
  },
  {
    id: 'studio-build',
    category: 'studio',
    kicker: 'Wideway Studio · Ranchi',
    message: 'Need a custom SaaS, web app, or brand system? Wideway Studio designs and ships products end to end.',
    ctaLabel: 'Visit Wideway Studio',
    action: { type: 'external', href: WIDEWAY_STUDIO_URL },
    mood: 'curious',
    contexts: ['*'],
  },
  {
    id: 'registry-publish',
    category: 'registry',
    kicker: 'Private npm Publish',
    message: 'Host your team’s scoped packages on the built-in Next Registry with one token and real tarball streaming.',
    ctaLabel: 'Open Registry',
    action: { type: 'route', route: 'registry' },
    mood: 'excited',
    contexts: ['landing', 'pricing', 'docs', 'registry', 'studio', 'mcp'],
  },
  {
    id: 'studio-craft',
    category: 'studio',
    kicker: 'Think Wider. Go Further.',
    message: 'Like the craft behind next-watch? Our Ranchi studio builds high-converting sites & apps worldwide.',
    ctaLabel: 'See Our Work',
    action: { type: 'external', href: WIDEWAY_STUDIO_URL },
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
    kicker: 'next-watch Cloud',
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
 * Picks the next pitch while actively interleaving Registry and Wideway Studio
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

  // Honor explicit category preference when possible (e.g. double-click celebrating Wideway Studio)
  if (options.preferCategory) {
    const preferred = pool.filter(
      (p) => p.category === options.preferCategory && p.id !== options.lastPitchId
    );
    if (preferred.length > 0) {
      const unseenPreferred = preferred.filter((p) => !seenSet.has(p.id));
      return unseenPreferred[0] ?? preferred[0];
    }
  }

  // First prefer pitches not seen in the current cycle and from a different category
  const unseenDiffCat = pool.filter(
    (p) => !seenSet.has(p.id) && p.category !== options.lastCategory && p.id !== options.lastPitchId
  );
  if (unseenDiffCat.length > 0) {
    // Actively alternate between registry and studio as core pillars when both are unseen
    if (options.lastCategory === 'registry') {
      const studio = unseenDiffCat.find((p) => p.category === 'studio');
      if (studio) return studio;
    }
    if (options.lastCategory === 'studio') {
      const registry = unseenDiffCat.find((p) => p.category === 'registry');
      if (registry) return registry;
    }
    return unseenDiffCat[0];
  }

  // Next, any unseen pitch (cycle hasn't finished yet)
  const unseen = pool.filter((p) => !seenSet.has(p.id) && p.id !== options.lastPitchId);
  if (unseen.length > 0) return unseen[0];

  // Cycle complete: pick a different category and different ID from the full pool
  const diffCat = pool.filter(
    (p) => p.category !== options.lastCategory && p.id !== options.lastPitchId
  );
  if (diffCat.length > 0) {
    if (options.lastCategory === 'registry') {
      const studio = diffCat.find((p) => p.category === 'studio');
      if (studio) return studio;
    }
    if (options.lastCategory === 'studio') {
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
