import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Eye, X } from 'lucide-react';
import { GooeyMascot, type MascotMood } from './GooeyMascot';
import { BrandLogo } from './BrandLogo';
import { EASE_APPLE, SPRING_SNAPPY } from '../lib/motion';
import { getPublicRouteUrl, type PublicRoute } from '../shared/publicPages';
import {
  AUTO_NUDGE_VISIBLE_MS,
  getPitchesForContext,
  pickNextPitch,
  shouldAutoNudge,
  type MascotPitch,
  type MascotPitchCategory,
} from '../lib/mascotPitches';

export interface WatchyMascotProps {
  /** Current page / context for tailored pitches */
  context?: string;
  /** Extra bottom clearance in px (e.g. when a bottom-right toast banner is visible) */
  bottomOffsetPx?: number;
  /** Navigate to an internal public page (Registry, MCP, Pricing, Docs, etc.) */
  onNavigate?: (route: PublicRoute) => void;
  /** Open sign-in / onboarding screen */
  onSignIn?: () => void;
}

export const WatchyMascot: React.FC<WatchyMascotProps> = ({
  context = 'landing',
  bottomOffsetPx = 0,
  onNavigate,
  onSignIn,
}) => {
  const seenIdsRef = useRef<string[]>([]);
  const lastPitchIdRef = useRef<string | null>(null);
  const lastCategoryRef = useRef<MascotPitchCategory | null>(null);
  const lastInteractionAtRef = useRef<number>(Date.now());
  const hasShownAutoRef = useRef(false);
  const dismissedAutoRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);
  const moodTimerRef = useRef<number | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const hoverRef = useRef(false);

  const [minimized, setMinimized] = useState(false);
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsCompact(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  const [hovered, setHovered] = useState(false);
  const [cardHovered, setCardHovered] = useState(false);
  const [mood, setMood] = useState<MascotMood>('idle');
  const [pokeToken, setPokeToken] = useState(0);
  const [perkToken, setPerkToken] = useState(0);
  const [activePitch, setActivePitch] = useState<MascotPitch | null>(null);

  const isAnyHovered = hovered || cardHovered;
  useEffect(() => {
    hoverRef.current = isAnyHovered;
  }, [isAnyHovered]);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(
    (delayMs = AUTO_NUDGE_VISIBLE_MS) => {
      clearHideTimer();
      hideTimerRef.current = window.setTimeout(() => {
        if (hoverRef.current) {
          scheduleAutoHide(3200);
          return;
        }
        setActivePitch(null);
        lastInteractionAtRef.current = Date.now();
      }, delayMs);
    },
    [clearHideTimer]
  );

  const flashMood = useCallback((next: MascotMood, duration = 1800) => {
    setMood(next);
    if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    moodTimerRef.current = window.setTimeout(() => {
      setMood((cur) => (cur === next ? 'idle' : cur));
    }, duration);
  }, []);

  const presentPitch = useCallback(
    (options?: {
      preferCategory?: MascotPitchCategory;
      poke?: boolean;
      autoHideMs?: number;
    }) => {
      const pool = getPitchesForContext(context);
      // Reset seen set smoothly once every pitch in this context has appeared
      const unseenCount = pool.filter((p) => !seenIdsRef.current.includes(p.id)).length;
      if (unseenCount === 0) {
        seenIdsRef.current = [];
      }

      const next = pickNextPitch({
        context,
        lastPitchId: lastPitchIdRef.current,
        lastCategory: lastCategoryRef.current,
        seenIds: seenIdsRef.current,
        preferCategory: options?.preferCategory,
      });

      seenIdsRef.current = [...seenIdsRef.current, next.id];
      lastPitchIdRef.current = next.id;
      lastCategoryRef.current = next.category;
      lastInteractionAtRef.current = Date.now();

      setActivePitch(next);
      if (options?.poke) {
        setPokeToken((t) => t + 1);
      } else {
        setPerkToken((t) => t + 1);
      }
      flashMood(next.mood, next.mood === 'celebrate' ? 2100 : 1500);
      scheduleAutoHide(options?.autoHideMs ?? AUTO_NUDGE_VISIBLE_MS);
    },
    [context, flashMood, scheduleAutoHide]
  );

  // Subtle curious perk on page switch
  useEffect(() => {
    if (minimized) return;
    setMood('curious');
    if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    moodTimerRef.current = window.setTimeout(() => {
      setMood((cur) => (cur === 'curious' ? 'idle' : cur));
    }, 1100);
  }, [context, minimized]);

  // Brief excited reaction on fast scroll (throttled so rapid scrolling doesn't re-render every frame)
  useEffect(() => {
    if (minimized) return;
    let lastY = window.scrollY;
    let lastTriggeredAt = 0;
    const onScroll = () => {
      const curY = window.scrollY;
      const now = performance.now();
      if (Math.abs(curY - lastY) > 180 && now - lastTriggeredAt > 650) {
        lastTriggeredAt = now;
        setPerkToken((t) => t + 1);
      }
      lastY = curY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [minimized]);

  // Respectful periodic promotional nudge (waits 12s initial dwell, pauses when hovered or dismissed)
  useEffect(() => {
    const interval = window.setInterval(() => {
      const elapsedMs = Date.now() - lastInteractionAtRef.current;
      if (
        shouldAutoNudge({
          elapsedMs,
          hasShownAutoOnce: hasShownAutoRef.current,
          dismissedAuto: dismissedAutoRef.current,
          minimized,
          hovered: hoverRef.current,
          bubbleOpen: Boolean(activePitch),
        })
      ) {
        hasShownAutoRef.current = true;
        presentPitch({ poke: false, autoHideMs: AUTO_NUDGE_VISIBLE_MS });
      }
    }, 2000);
    return () => window.clearInterval(interval);
  }, [activePitch, minimized, presentPitch]);

  // Pause auto-hide while the user reads or hovers the card
  useEffect(() => {
    if (!activePitch) return;
    if (isAnyHovered) {
      clearHideTimer();
    } else {
      scheduleAutoHide(4800);
    }
  }, [activePitch, clearHideTimer, isAnyHovered, scheduleAutoHide]);

  useEffect(() => {
    return () => {
      clearHideTimer();
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    };
  }, [clearHideTimer]);

  const handleDismissCard = () => {
    clearHideTimer();
    dismissedAutoRef.current = true;
    lastInteractionAtRef.current = Date.now();
    setActivePitch(null);
  };

  const handlePitchAction = (pitch: MascotPitch) => {
    if (pitch.action.type === 'external') {
      window.open(pitch.action.href, '_blank', 'noopener,noreferrer');
      setPokeToken((t) => t + 1);
      flashMood('celebrate', 1600);
      return;
    }
    if (pitch.action.type === 'login') {
      setActivePitch(null);
      clearHideTimer();
      if (onSignIn) {
        onSignIn();
      } else {
        window.location.assign('/?view=login');
      }
      return;
    }
    setActivePitch(null);
    clearHideTimer();
    if (onNavigate) {
      onNavigate(pitch.action.route);
    } else {
      window.location.assign(getPublicRouteUrl(pitch.action.route));
    }
  };

  const triggerPoke = () => {
    presentPitch({ poke: true, autoHideMs: 11_000 });
  };

  const triggerCelebrate = () => {
    presentPitch({ preferCategory: 'maintainer', poke: true, autoHideMs: 11_500 });
  };

  if (minimized) {
    return (
      <motion.button
        type="button"
        onClick={() => {
          setMinimized(false);
          dismissedAutoRef.current = false;
          presentPitch({ poke: true, autoHideMs: 8000 });
        }}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1, y: -bottomOffsetPx }}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.92 }}
        transition={SPRING_SNAPPY}
        aria-label="Show next-depwatcher mascot"
        title="Show mascot"
        className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-3 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-[#1D53E6]/30 bg-[#1D53E6] text-white shadow-[0_8px_24px_rgba(29,83,230,0.35)] transition-transform sm:bottom-5 sm:right-5"
      >
        <Eye className="h-4 w-4" />
      </motion.button>
    );
  }

  return (
    <motion.div
      data-testid="watchy-mascot"
      data-mood={mood}
      animate={{ y: -bottomOffsetPx }}
      transition={SPRING_SNAPPY}
      onMouseEnter={() => {
        setHovered(true);
        setMood((cur) => (cur === 'idle' ? 'curious' : cur));
      }}
      onMouseLeave={() => {
        setHovered(false);
        setMood((cur) => (cur === 'curious' ? 'idle' : cur));
      }}
      className="pointer-events-none fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] right-3 z-40 flex flex-col items-end select-none sm:bottom-5 sm:right-5"
    >
      {/* Interactive promo & tip speech card */}
      <AnimatePresence mode="wait">
        {activePitch && (
          <motion.div
            key={activePitch.id}
            role="region"
            aria-label={activePitch.kicker}
            data-testid="mascot-pitch-card"
            data-pitch-category={activePitch.category}
            onMouseEnter={() => setCardHovered(true)}
            onMouseLeave={() => setCardHovered(false)}
            initial={{ opacity: 0, y: 10, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.94 }}
            transition={SPRING_SNAPPY}
            className="pointer-events-auto relative mb-2 mr-1 w-[calc(100vw-2.5rem)] max-w-[264px] rounded-2xl rounded-br-sm border border-black/[0.08] bg-white/95 p-3.5 text-left text-[#1D1D1F] shadow-[0_14px_38px_rgba(0,0,0,0.14)] backdrop-blur-md dark:border-white/[0.12] dark:bg-[#191C23]/95 dark:text-[#F2F3F5] dark:shadow-[0_16px_42px_rgba(0,0,0,0.48)]"
          >
            <div className="flex items-start justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[-0.01em] ${
                  activePitch.category === 'maintainer'
                    ? 'text-[#1D53E6] dark:text-[#6B96FF]'
                    : 'text-[#6E6E73] dark:text-[#A1A6B0]'
                }`}
              >
                <BrandLogo size={14} title="next-depwatcher logo" />
                {activePitch.kicker}
              </span>
              <button
                type="button"
                onClick={handleDismissCard}
                aria-label="Dismiss mascot message"
                className="-mr-1 -mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#86868B] transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F] dark:text-[#7F8591] dark:hover:bg-white/[0.1] dark:hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>

            <p className="mt-1.5 text-[12px] leading-[1.45] text-[#3A3A3C] dark:text-[#D1D5DC]">
              {activePitch.message}
            </p>

            <div className="mt-3 flex items-center justify-between gap-2">
              {activePitch.action.type === 'external' ? (
                <a
                  href={activePitch.action.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setPokeToken((t) => t + 1);
                    flashMood('celebrate', 1600);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#1D53E6] px-3 py-1.5 text-[11.5px] font-medium text-white transition-colors hover:bg-[#1544CC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D53E6] focus-visible:ring-offset-1"
                >
                  {activePitch.ctaLabel}
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => handlePitchAction(activePitch)}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#1D1D1F] px-3 py-1.5 text-[11.5px] font-medium text-white transition-colors hover:bg-[#000000] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-1 dark:bg-[#F5F5F7] dark:text-[#1D1D1F] dark:hover:bg-white"
                >
                  {activePitch.ctaLabel}
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}

              <button
                type="button"
                onClick={() => presentPitch({ poke: true, autoHideMs: 11_000 })}
                className="shrink-0 whitespace-nowrap px-1.5 py-1 text-[11px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F] dark:text-[#98A0AC] dark:hover:text-white"
              >
                Next tip
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive GooeyMascot wrapper (click, double-click, keyboard, or drag & release!) */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Interactive next-depwatcher mascot — click for Registry & project highlights, double-click to celebrate, or drag me"
        onPointerDown={(e) => {
          pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const start = pointerDownPosRef.current;
          pointerDownPosRef.current = null;
          if (!start) return;
          // Only trigger poke card on a true click/tap (not after dragging & flinging)
          if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) {
            triggerPoke();
          }
        }}
        onDoubleClick={triggerCelebrate}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerPoke();
          }
        }}
        className="pointer-events-auto relative rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2"
      >
        {/* Hover-revealed (or always subtly reachable on mobile touch) tuck-away button */}
        <AnimatePresence>
          {(hovered || isCompact) && (
            <motion.button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                clearHideTimer();
                setMinimized(true);
                setActivePitch(null);
              }}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: 0.16, ease: EASE_APPLE }}
              aria-label="Hide mascot"
              title="Tuck away"
              className="absolute -left-1 -top-1 z-20 flex h-5 w-5 items-center justify-center rounded-full border border-black/[0.1] bg-white text-[#6E6E73] shadow-sm transition-colors hover:text-[#1D1D1F] dark:border-white/[0.16] dark:bg-[#252932] dark:text-[#A1A6B0] dark:hover:text-white"
            >
              <X className="h-2.5 w-2.5" />
            </motion.button>
          )}
        </AnimatePresence>

        <GooeyMascot
          mood={mood}
          size={isCompact ? 58 : 84}
          interactive
          pokeToken={pokeToken}
          perkToken={perkToken}
        />
      </div>
    </motion.div>
  );
};
