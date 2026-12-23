export type ScrollSectionState = 'entering' | 'active' | 'exiting';

export interface ScrollMotionFrame {
  state: ScrollSectionState;
  /** 0 = fully hidden during arrival/exit, 1 = fully settled & crisp */
  opacity: number;
  /** Vertical offset in px (+ arrives from below, - exits upward) */
  translateY: number;
  /** Subtle perspective scale (0.96..1.0) */
  scale: number;
  /** Normalized progress across the viewport [0..1] */
  progress: number;
}

export interface ComputeScrollMotionInput {
  /** Element's boundingClientRect.top in viewport CSS px */
  top: number;
  /** Element's boundingClientRect.height in CSS px */
  height: number;
  /** window.innerHeight in CSS px */
  viewportHeight: number;
  /** True for the hero section so it starts arrived at opacity:1 on first paint */
  isHero?: boolean;
  /** True when user enables prefers-reduced-motion */
  reducedMotion?: boolean;
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function easeOutCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return 1 - Math.pow(1 - u, 3);
}

/**
 * Pure scroll arrival & exit choreography mapper.
 * - Arrival zone: as section top moves from bottom of viewport (100%vh) to ~68%vh
 * - Active zone: section rests razor-sharp at opacity 1, translateY 0, scale 1
 * - Exit zone: as section bottom moves from ~30%vh toward 0 (leaving the top of screen)
 */
export function computeScrollMotion({
  top,
  height,
  viewportHeight,
  isHero = false,
  reducedMotion = false,
}: ComputeScrollMotionInput): ScrollMotionFrame {
  if (reducedMotion || viewportHeight <= 0) {
    return { state: 'active', opacity: 1, translateY: 0, scale: 1, progress: 0.5 };
  }

  const safeHeight = Math.max(1, height);
  const bottom = top + safeHeight;
  const totalTravel = viewportHeight + safeHeight;
  const progress = clamp((viewportHeight - top) / totalTravel, 0, 1);

  // Arrival phase (skip for hero so above-the-fold content is always crisp on load)
  const enterStart = viewportHeight * 1.02;
  const enterEnd = viewportHeight * 0.68;
  if (!isHero && top > enterEnd) {
    const raw = clamp((enterStart - top) / Math.max(1, enterStart - enterEnd), 0, 1);
    const eased = easeOutCubic(raw);
    return {
      state: 'entering',
      opacity: Number((0.08 + eased * 0.92).toFixed(3)),
      translateY: Number(((1 - eased) * 44).toFixed(2)),
      scale: Number((0.962 + eased * 0.038).toFixed(4)),
      progress: Number(progress.toFixed(3)),
    };
  }

  // Exit phase (graceful lift & fade as section leaves top of viewport beneath header)
  const exitStart = isHero
    ? Math.min(safeHeight * 0.6, viewportHeight * 0.62)
    : Math.min(safeHeight * 0.5, viewportHeight * 0.42);
  const exitEnd = viewportHeight * 0.02;
  if (bottom < exitStart) {
    const raw = clamp((exitStart - bottom) / Math.max(1, exitStart - exitEnd), 0, 1);
    const eased = Math.pow(raw, 1.35);
    return {
      state: 'exiting',
      opacity: Number((1 - eased * 0.92).toFixed(3)),
      translateY: Number((-eased * (isHero ? 56 : 36)).toFixed(2)),
      scale: Number((1 - eased * 0.04).toFixed(4)),
      progress: Number(progress.toFixed(3)),
    };
  }

  return {
    state: 'active',
    opacity: 1,
    translateY: 0,
    scale: 1,
    progress: Number(progress.toFixed(3)),
  };
}

export function computePageScrollProgress(
  scrollY: number,
  scrollHeight: number,
  innerHeight: number
): number {
  const maxScroll = Math.max(0, scrollHeight - innerHeight);
  if (maxScroll <= 0) return 0;
  return Number(clamp(scrollY / maxScroll, 0, 1).toFixed(4));
}
