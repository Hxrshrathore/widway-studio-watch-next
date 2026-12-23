import React, { useEffect, useRef } from 'react';
import { computeScrollMotion } from '../shared/scrollChoreography';

interface ScrollSectionProps {
  id?: string;
  sectionKey: string;
  isHero?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Wraps a homepage section with smooth GPU-composited scroll arrival AND exit
 * choreography (no per-frame React re-renders). Respects prefers-reduced-motion.
 */
export const ScrollSection: React.FC<ScrollSectionProps> = ({
  id,
  sectionKey,
  isHero = false,
  className = '',
  children,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;

    const applyFrame = () => {
      rafId = 0;
      const rect = el.getBoundingClientRect();
      const frame = computeScrollMotion({
        top: rect.top,
        height: rect.height,
        viewportHeight: window.innerHeight || 900,
        isHero,
        reducedMotion: prefersReduced,
      });

      el.dataset.scrollState = frame.state;
      el.dataset.scrollProgress = String(frame.progress);
      el.style.opacity = String(frame.opacity);
      el.style.transform = prefersReduced
        ? 'none'
        : `translate3d(0, ${frame.translateY}px, 0) scale(${frame.scale})`;
    };

    const schedule = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(applyFrame);
      }
    };

    // Paint initial resting frame immediately
    applyFrame();

    if (!prefersReduced) {
      window.addEventListener('scroll', schedule, { passive: true });
      window.addEventListener('resize', schedule, { passive: true });
    }

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [isHero]);

  return (
    <section
      ref={sectionRef}
      id={id}
      data-section-id={sectionKey}
      data-scroll-state={isHero ? 'active' : 'entering'}
      className={`scroll-section will-change-transform ${className}`}
    >
      {children}
    </section>
  );
};
