'use client';

import { useEffect, useRef, useState } from 'react';

/*
 * Dot Count (next-depwatcher edition):
 * Counts 0 → 100 in a dot matrix synchronized with the page's display font.
 * Each dot glides to the nearest target left-to-right, merging extras cleanly.
 * A 96-dot ring fills behind a glowing comet head, morphs into the `next-depwatcher`
 * wordmark at 100, and opens a circular iris outward to reveal the hero.
 */

export type DotCountProps = {
  /** Wordmark formed at 100 before the iris reveals the page. */
  mark?: string;
  /** Total count duration (seconds) when uncontrolled. */
  duration?: number;
  /** Optional controlled progress 0–100. */
  progress?: number;
  /** Dot & comet color (hex). */
  color?: string;
  /** Optional secondary glow tint (hex) for extra depth. */
  accentColor?: string;
  /** Fullscreen backdrop color (hex). */
  ground?: string;
  /** Font weight for numbers and wordmark. */
  weight?: number;
  /** Subtle mono caption beneath the dot ring. */
  caption?: string;
  /** Called as the iris begins opening so hero animations can play underneath. */
  onReveal?: () => void;
  /** Called once the iris finishes and overlay unmounts. */
  onDone?: () => void;
};

type Dot = {
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  a: number;
  sa: number;
  ta: number;
  t0: number;
};

const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

const MOVE = 0.38;
const SWEEP = 0.12;
const REVEAL = 1100;

function stops(): number[] {
  const n = 4 + Math.floor(Math.random() * 2);
  const out = [0];
  for (let i = 1; i < n; i++) {
    out.push(Math.round((i / n) * 100 + (Math.random() - 0.5) * (36 / n)));
  }
  out.push(100);
  return out;
}

function hexToRgbTuple(ctx: CanvasRenderingContext2D, hex: string): string {
  ctx.fillStyle = hex;
  const resolved = String(ctx.fillStyle);
  if (resolved.startsWith('#') && resolved.length >= 7) {
    return [1, 3, 5]
      .map((i) => parseInt(resolved.slice(i, i + 2), 16))
      .join(',');
  }
  return (resolved.match(/[\d.]+/g) ?? ['0', '113', '227']).slice(0, 3).join(',');
}

export function DotCount({
  mark = 'next-depwatcher',
  duration = 1.9,
  progress,
  color = '#0071E3',
  accentColor = '#38BDF8',
  ground = '#F5F5F7',
  weight = 700,
  caption = 'Every dependency. Even the hidden ones.',
  onReveal,
  onDone,
}: DotCountProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = useState(false);
  const [value, setValue] = useState(0);
  const [captioned, setCaptioned] = useState(true);
  const target = useRef(progress);
  const done = useRef(onDone);
  const opening = useRef(onReveal);

  useEffect(() => {
    target.current = progress;
    done.current = onDone;
    opening.current = onReveal;
  }, [progress, onDone, onReveal]);

  useEffect(() => {
    const el = box.current!;
    const cv = canvas.current!;
    const ctx = cv.getContext('2d')!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = 'hidden';

    let w = 0;
    let h = 0;
    let dpr = 1;
    let pitch = 8;
    let cx = 0;
    let cy = 0;
    let ringR = 0;
    let dots: Dot[] = [];
    const RING = 96;
    let shown = -1;
    let pct = 0;
    let phase: 'count' | 'mark' | 'reveal' = 'count';
    let phaseAt = 0;
    let moveAt = -1e6;
    let raf = 0;
    let timer = 0;
    let last = 0;
    let skipped = false;
    const plan = stops();
    let planAt = 0;
    const cache = new Map<string, { x: number; y: number }[]>();

    // Soft radial comet glow sprite in the brand accent color
    const rgb = hexToRgbTuple(ctx, accentColor || color);
    const glow = document.createElement('canvas');
    glow.width = 128;
    glow.height = 128;
    const gg = glow.getContext('2d')!;
    const grad = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, `rgba(${rgb},0.6)`);
    grad.addColorStop(0.35, `rgba(${rgb},0.22)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    gg.fillStyle = grad;
    gg.fillRect(0, 0, 128, 128);

    const size = () => {
      const r = el.getBoundingClientRect();
      w = r.width;
      h = r.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      const m = Math.min(w, h);
      pitch = Math.max(4.5, m * 0.0112);
      cx = w / 2;
      cy = h / 2;
      ringR = Math.min(m * 0.34, 290);
      cache.clear();
    };

    const points = (text: string, wide: boolean) => {
      const key = text + String(wide);
      const hit = cache.get(key);
      if (hit) return hit;
      const c = document.createElement('canvas');
      c.width = Math.ceil(w);
      c.height = Math.ceil(h);
      const g = c.getContext('2d', { willReadFrequently: true })!;
      const family =
        getComputedStyle(el).fontFamily ||
        '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
      g.font = `${weight} 100px ${family}`;
      const mt = g.measureText(text);
      const cap = (mt.actualBoundingBoxAscent || 72) + (mt.actualBoundingBoxDescent || 0);
      const maxW = wide ? Math.min(w * 0.78, ringR * 1.85) : ringR * 1.15;
      const fs =
        Math.min(maxW / Math.max(1, mt.width), (ringR * (wide ? 0.42 : 0.72)) / cap) * 100;
      g.font = `${weight} ${fs}px ${family}`;
      g.textAlign = 'center';
      const fm = g.measureText(text);
      g.fillText(
        text,
        cx,
        cy + (fm.actualBoundingBoxAscent - fm.actualBoundingBoxDescent) / 2
      );
      const data = g.getImageData(0, 0, c.width, c.height).data;
      const ox = cx % pitch;
      const oy = cy % pitch;
      const out: { x: number; y: number }[] = [];
      for (let y = oy; y < h; y += pitch) {
        for (let x = ox; x < w; x += pitch) {
          if (data[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3] > 128) {
            out.push({ x, y });
          }
        }
      }
      cache.set(key, out);
      return out;
    };

    const morph = (pts: { x: number; y: number }[], now: number) => {
      const live = dots.filter((d) => d.ta > 0);
      const free = new Set(live);
      const goal = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
      const next: Dot[] = [];
      for (const p of goal) {
        let best: Dot | null = null;
        let bd = Infinity;
        for (const d of free) {
          const dd = (d.tx - p.x) ** 2 + (d.ty - p.y) ** 2;
          if (dd < bd) {
            bd = dd;
            best = d;
          }
        }
        if (best) {
          free.delete(best);
          best.sx = best.x;
          best.sy = best.y;
          best.sa = best.a;
          best.tx = p.x;
          best.ty = p.y;
          best.ta = 1;
          next.push(best);
        } else {
          let src: Dot | null = null;
          let sd = Infinity;
          for (const d of next) {
            const dd = (d.sx - p.x) ** 2 + (d.sy - p.y) ** 2;
            if (dd < sd) {
              sd = dd;
              src = d;
            }
          }
          next.push({
            x: src?.sx ?? p.x,
            y: src?.sy ?? p.y,
            sx: src?.sx ?? p.x,
            sy: src?.sy ?? p.y,
            tx: p.x,
            ty: p.y,
            a: 0,
            sa: 0,
            ta: 1,
            t0: now,
          });
        }
      }
      for (const d of free) {
        let to = { x: d.x, y: d.y };
        let td = Infinity;
        for (const p of pts) {
          const dd = (d.x - p.x) ** 2 + (d.y - p.y) ** 2;
          if (dd < td) {
            td = dd;
            to = p;
          }
        }
        d.sx = d.x;
        d.sy = d.y;
        d.sa = d.a;
        d.tx = to.x;
        d.ty = to.y;
        d.ta = 0;
      }
      dots = [...next, ...free];
      for (const d of dots) {
        d.t0 = now + (reduced ? 0 : (d.tx / Math.max(1, w)) * SWEEP * 1000);
      }
      moveAt = now;
    };

    const draw = (now: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const rt = phase === 'reveal' ? Math.min(1, (now - phaseAt) / REVEAL) : 0;
      const open = ((1 - Math.cos(Math.PI * rt)) / 2) * Math.hypot(w, h) * 0.6;

      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, w, h);
      if (rt > 0) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(cx, cy, open, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }

      const dr = pitch * 0.36;
      ctx.fillStyle = color;
      const ringFade = phase === 'mark' ? Math.max(0.5, 1 - (now - phaseAt) / 900) : 1;
      const out = 1 - Math.max(0, rt - 0.5) * 2;
      const rr = Math.max(ringR, open);
      const lit = (pct / 100) * RING;
      const comet =
        phase === 'count'
          ? Math.min(1, lit / 3)
          : phase === 'mark'
            ? Math.max(0, 1 - (now - phaseAt) / 480)
            : 0;

      for (let i = 0; i < RING; i++) {
        const a = -Math.PI / 2 + (i / RING) * Math.PI * 2;
        const on = Math.max(0, Math.min(1, lit - i));
        const behind = lit - i - 0.5;
        const tail = behind >= 0 ? Math.exp(-behind / 5) * comet : 0;
        const alpha = (0.14 + 0.86 * on) * ringFade * out;
        if (alpha < 0.01) continue;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(
          cx + Math.cos(a) * rr,
          cy + Math.sin(a) * rr,
          dr * (0.85 + tail * 0.6),
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      if (comet > 0.01 && lit > 0.2) {
        const a = -Math.PI / 2 + (lit / RING) * Math.PI * 2;
        const g = pitch * 7.5;
        ctx.globalAlpha = comet * out;
        ctx.drawImage(glow, cx + Math.cos(a) * rr - g / 2, cy + Math.sin(a) * rr - g / 2, g, g);
      }

      for (const d of dots) {
        if (d.a < 0.01) continue;
        const shrink =
          rt > 0
            ? 1 -
              easeOut(
                Math.max(
                  0,
                  Math.min(1, rt * 2.2 - Math.hypot(d.x - cx, d.y - cy) / (ringR * 3))
                )
              )
            : 1;
        if (shrink <= 0.01) continue;
        ctx.globalAlpha = d.a;
        ctx.beginPath();
        ctx.arc(d.x, d.y, dr * Math.min(1, d.a) * shrink, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const step = (now: number) => {
      for (const d of dots) {
        const t = Math.max(0, Math.min(1, (now - d.t0) / 1000 / MOVE));
        const e = easeInOut(t);
        d.x = d.sx + (d.tx - d.sx) * e;
        d.y = d.sy + (d.ty - d.sy) * e;
        d.a = d.sa + (d.ta - d.sa) * easeOut(t);
      }
      dots = dots.filter((d) => d.ta > 0 || d.a > 0.01);
    };

    const startReveal = (now: number) => {
      if (phase === 'reveal') return;
      phase = 'reveal';
      phaseAt = now;
      setCaptioned(false);
      el.style.background = 'transparent';
      opening.current?.();
      if (reduced) {
        el.style.transition = 'opacity 0.35s ease';
        el.style.opacity = '0';
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const settled = now - moveAt > (MOVE + SWEEP) * 1000;

      if (phase === 'count') {
        const real = target.current;
        const gap = Math.max((MOVE + SWEEP) * 1000 + 80, (duration * 1000) / (plan.length - 1));
        if (real == null && shown === plan[planAt] && planAt < plan.length - 1 && now - moveAt > gap) {
          planAt++;
        }
        const want =
          real != null ? Math.max(0, Math.min(100, Math.round(real))) : plan[planAt];
        pct += (want - pct) * (1 - Math.exp(-dt * 6.5));
        if (want !== shown && now - moveAt > (MOVE + SWEEP) * 1000 + 80) {
          shown = want;
          morph(points(String(want), false), now);
          setValue(want);
        }
        if (shown === 100 && pct > 99.5 && settled && now - moveAt > (MOVE + SWEEP) * 1000 + 220) {
          phase = 'mark';
          phaseAt = now;
          pct = 100;
          morph(points(mark, true), now);
        }
      } else if (phase === 'mark' && now - phaseAt > (MOVE + SWEEP) * 1000 + 520) {
        startReveal(now);
      } else if (phase === 'reveal' && now - phaseAt > (reduced ? 400 : REVEAL + 50)) {
        html.style.overflow = overflow;
        setGone(true);
        done.current?.();
        return;
      }

      step(now);
      if (!(reduced && phase === 'reveal')) draw(now);
      if (reduced) timer = window.setTimeout(() => frame(performance.now()), 120);
      else raf = requestAnimationFrame(frame);
    };

    const skip = () => {
      if (skipped || phase === 'reveal') return;
      skipped = true;
      pct = 100;
      startReveal(performance.now());
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') skip();
    };
    el.addEventListener('click', skip);
    window.addEventListener('keydown', onKey);

    size();
    const go = () => {
      last = performance.now();
      if (reduced) frame(last);
      else raf = requestAnimationFrame(frame);
    };
    if (document.fonts?.status === 'loaded') go();
    else document.fonts?.ready.then(go);

    const ro = new ResizeObserver(() => {
      size();
      if (shown >= 0) {
        morph(
          points(phase === 'count' ? String(shown) : mark, phase !== 'count'),
          performance.now()
        );
      }
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      ro.disconnect();
      el.removeEventListener('click', skip);
      window.removeEventListener('keydown', onKey);
      html.style.overflow = overflow;
    };
  }, [mark, duration, color, accentColor, ground, weight]);

  if (gone) return null;

  return (
    <div
      ref={box}
      role="progressbar"
      aria-label="Loading next-depwatcher"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="fixed inset-0 z-[100] cursor-pointer font-display"
      style={{ background: ground }}
    >
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full" />
      {caption && (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-[calc(2.25rem+env(safe-area-inset-bottom))] flex flex-col items-center gap-1 text-center transition-opacity duration-300 ${
            captioned ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <p className="font-mono text-[11px] tracking-[0.04em] text-[#6E6E73] dark:text-[#8E95A2]">
            {caption}
          </p>
          <p className="text-[10.5px] text-[#AEAEB2] dark:text-[#5B6270]">
            next-depwatcher · click to skip
          </p>
        </div>
      )}
    </div>
  );
}

export default DotCount;
