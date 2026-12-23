'use client';

import { useEffect, useId, useRef } from 'react';

export type MascotMood =
  | 'idle'
  | 'curious'
  | 'excited'
  | 'thinking'
  | 'listening'
  | 'celebrate'
  | 'sleepy';

interface GooeyMascotProps {
  mood?: MascotMood;
  size?: number;
  className?: string;
  interactive?: boolean;
  /** Incrementing this integer triggers an immediate squash-and-stretch hop impulse. */
  pokeToken?: number;
  /** Incrementing this triggers a subtle conversational perk/pop when speaking a bubble. */
  perkToken?: number;
  /** Optional normalized target override (-1..1) when user is typing in an input. */
  lookTarget?: { x: number; y: number } | null;
}

interface SpringScalar {
  x: number;
  v: number;
}

interface SpringVec2 {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

function stepScalar(s: SpringScalar, target: number, k: number, d: number, dt: number) {
  const f = (target - s.x) * k - s.v * d;
  s.v += f * dt;
  s.x += s.v * dt;
}

function stepVec2(
  s: SpringVec2,
  tx: number,
  ty: number,
  k: number,
  d: number,
  dt: number
) {
  const fx = (tx - s.x) * k - s.vx * d;
  const fy = (ty - s.y) * k - s.vy * d;
  s.vx += fx * dt;
  s.vy += fy * dt;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
}

function clamp(val: number, min: number, max: number) {
  return val < min ? min : val > max ? max : val;
}

/**
 * Tactile 60fps SVG gooey metaball character with true spring physics,
 * volume-preserving squash-and-stretch, overlapping secondary motion,
 * dual-axis cursor eye tracking, and organic blinking.
 * All per-frame motion mutates DOM/SVG attributes directly inside rAF
 * for zero React re-renders.
 */
export function GooeyMascot({
  mood = 'idle',
  size = 76,
  className = '',
  interactive = true,
  pokeToken = 0,
  perkToken = 0,
  lookTarget = null,
}: GooeyMascotProps) {
  const rawId = useId();
  const safeId = rawId.replace(/[:]/g, '');
  const gooFilterId = `way-goo-${safeId}`;
  const bodyGradId = `way-body-grad-${safeId}`;
  const limeGradId = `way-lime-grad-${safeId}`;
  const shadowGradId = `way-shadow-grad-${safeId}`;
  const eyeClipLId = `way-eye-clip-l-${safeId}`;
  const eyeClipRId = `way-eye-clip-r-${safeId}`;

  const rootRef = useRef<HTMLDivElement>(null);
  const bodyGroupRef = useRef<SVGGElement>(null);
  const mainBlobRef = useRef<SVGEllipseElement>(null);
  const lobeRefs = useRef<(SVGCircleElement | null)[]>([]);
  const earLRef = useRef<SVGCircleElement>(null);
  const earRRef = useRef<SVGCircleElement>(null);
  const limeDropRef = useRef<SVGGElement>(null);
  const limeOrbRef = useRef<SVGCircleElement>(null);
  const limeTrailRef = useRef<SVGCircleElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);

  const faceGroupRef = useRef<SVGGElement>(null);
  const eyeLWrapRef = useRef<SVGGElement>(null);
  const eyeRWrapRef = useRef<SVGGElement>(null);
  const eyeLScleraRef = useRef<SVGEllipseElement>(null);
  const eyeRScleraRef = useRef<SVGEllipseElement>(null);
  const pupilLRef = useRef<SVGCircleElement>(null);
  const pupilRRef = useRef<SVGCircleElement>(null);
  const glintLRef = useRef<SVGCircleElement>(null);
  const glintRRef = useRef<SVGCircleElement>(null);
  const lidLRef = useRef<SVGRectElement>(null);
  const lidRRef = useRef<SVGRectElement>(null);
  const happyEyesRef = useRef<SVGGElement>(null);
  const cheekLRef = useRef<SVGEllipseElement>(null);
  const cheekRRef = useRef<SVGEllipseElement>(null);
  const mouthRef = useRef<SVGPathElement>(null);
  const sparkleBurstRef = useRef<SVGGElement>(null);
  const burstDotRefs = useRef<(SVGCircleElement | null)[]>([]);

  const moodRef = useRef<MascotMood>(mood);
  const lookTargetRef = useRef<{ x: number; y: number } | null>(lookTarget);
  const interactiveRef = useRef(interactive);

  const animRef = useRef({
    pointerX: 0,
    pointerY: 0,
    hasPointer: false,
    lastPointerMove: 0,
    hovering: false,
    dragging: false,
    dragOriginX: 0,
    dragOriginY: 0,
    dragOffsetX: 0,
    dragOffsetY: 0,

    // Core springs
    pos: { x: 0, y: 0, vx: 0, vy: 0 } as SpringVec2,
    squashY: { x: 1, v: 0 } as SpringScalar,
    rot: { x: 0, v: 0 } as SpringScalar,

    // Secondary gooey lobes (4 perimeter blobs with staggered spring rates)
    lobes: [
      { x: -13, y: 9, vx: 0, vy: 0 },
      { x: 13, y: 9, vx: 0, vy: 0 },
      { x: -9, y: -11, vx: 0, vy: 0 },
      { x: 9, y: -11, vx: 0, vy: 0 },
    ] as SpringVec2[],

    // Overlapping action ears / droplet nubs
    earL: { x: -14, y: -17, vx: 0, vy: 0 } as SpringVec2,
    earR: { x: 14, y: -17, vx: 0, vy: 0 } as SpringVec2,

    // Expressive acid-lime drop orbiting / perched on crown
    lime: { x: 16, y: -20, vx: 0, vy: 0 } as SpringVec2,
    limeTrail: { x: 13, y: -16, vx: 0, vy: 0 } as SpringVec2,

    // Smooth dual-axis eye tracking
    gaze: { x: 0, y: 0, vx: 0, vy: 0 } as SpringVec2,
    pupilScale: { x: 1, v: 0 } as SpringScalar,

    // Blinking state
    nextBlinkAt: 0,
    blinkTimer: -1, // >= 0 while blinking
    doubleBlinkQueued: false,

    // Celebration / poke burst timer (0..1 decaying)
    happyTimer: 0,
    burstProgress: 0,
    surpriseTimer: 0,
    wasSleepy: false,

    // Reduced motion
    reducedMotion: false,
  });

  useEffect(() => {
    moodRef.current = mood;
    const a = animRef.current;
    if (mood === 'excited') {
      a.pos.vy -= 130;
      a.squashY.v += 4.2;
      a.happyTimer = Math.max(a.happyTimer, 0.95);
      a.burstProgress = 0.001;
    } else if (mood === 'celebrate') {
      a.pos.vy -= 210;
      a.squashY.v += 6.2;
      a.rot.v += 180;
      a.happyTimer = 2.0;
      a.burstProgress = 0.001;
    } else if (mood === 'curious') {
      a.rot.v += 45;
      a.squashY.v += 1.6;
    }
  }, [mood]);

  useEffect(() => {
    lookTargetRef.current = lookTarget;
  }, [lookTarget]);

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    if (pokeToken === 0) return;
    const a = animRef.current;
    a.pos.vy -= 175;
    a.pos.vx += (Math.random() - 0.5) * 90;
    a.squashY.x = 0.72; // anticipation squish
    a.squashY.v = 7.8; // snappy rebound
    a.rot.v += (Math.random() > 0.5 ? 1 : -1) * 140;
    a.happyTimer = Math.max(a.happyTimer, 1.05);
    a.burstProgress = 0.001;
    // Kick lobes outward for juicy jelly impact
    a.lobes.forEach((l, i) => {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      l.vx += Math.cos(ang) * 120;
      l.vy += Math.sin(ang) * 120;
    });
    a.lime.vy -= 160;
    a.lime.vx += 60;
  }, [pokeToken]);

  useEffect(() => {
    if (perkToken === 0) return;
    const a = animRef.current;
    a.pos.vy -= 72;
    a.squashY.v += 3.2;
    a.rot.v -= 52;
    a.earL.vy -= 95;
    a.earR.vy -= 115;
    a.lime.vy -= 90;
    a.lime.vx -= 35;
    a.surpriseTimer = Math.max(a.surpriseTimer, 0.22);
  }, [perkToken]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const a = animRef.current;
    a.reducedMotion = mq.matches;
    a.lastPointerMove = performance.now();
    a.nextBlinkAt = performance.now() + 1800 + Math.random() * 2400;

    const handleMq = (e: MediaQueryListEvent) => {
      a.reducedMotion = e.matches;
    };
    mq.addEventListener('change', handleMq);

    const handlePointerMove = (e: PointerEvent) => {
      a.pointerX = e.clientX;
      a.pointerY = e.clientY;
      a.hasPointer = true;
      a.lastPointerMove = performance.now();

      if (a.wasSleepy) {
        a.wasSleepy = false;
        a.surpriseTimer = 0.45;
        a.pos.vy -= 85;
        a.squashY.v += 3.2;
      }

      if (a.dragging) {
        a.dragOffsetX = clamp(e.clientX - a.dragOriginX, -26, 26);
        a.dragOffsetY = clamp(e.clientY - a.dragOriginY, -26, 26);
      }
    };

    const handlePointerUp = () => {
      if (a.dragging) {
        a.dragging = false;
        // Release velocity gives a satisfying elastic snap-back
        a.pos.vx -= a.dragOffsetX * 5.2;
        a.pos.vy -= a.dragOffsetY * 5.2;
        a.squashY.v += 3.0;
        a.dragOffsetX = 0;
        a.dragOffsetY = 0;
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', handlePointerUp, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.032);
      lastTime = now;
      const t = now * 0.001;

      const rootEl = rootRef.current;
      if (!rootEl) {
        rafId = requestAnimationFrame(loop);
        return;
      }

      const currentMood = moodRef.current;
      const rect = rootEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;

      // Compute normalized gaze vector toward cursor (or override lookTarget)
      let rawDx = 0;
      let rawDy = 0;
      let dist = 9999;

      if (lookTargetRef.current) {
        rawDx = clamp(lookTargetRef.current.x, -1, 1);
        rawDy = clamp(lookTargetRef.current.y, -1, 1);
        dist = 140;
      } else if (a.hasPointer) {
        const dx = a.pointerX - cx;
        const dy = a.pointerY - cy;
        dist = Math.hypot(dx, dy);
        // Smooth asymptotic curve so near-cursor tracking is nimble & far feels natural
        const norm = Math.tanh(dist / 190);
        if (dist > 0.01) {
          rawDx = (dx / dist) * norm;
          rawDy = (dy / dist) * norm;
        }
      } else {
        // Gentle idle look-around before first pointer move
        rawDx = Math.sin(t * 0.55) * 0.28;
        rawDy = Math.cos(t * 0.37) * 0.14;
      }

      // Auto-sleepy after 20s idle pointer when mood is idle
      const idleSeconds = (now - a.lastPointerMove) * 0.001;
      const isSleepy =
        currentMood === 'sleepy' ||
        (currentMood === 'idle' && idleSeconds > 20 && !a.hovering && !a.dragging);
      if (isSleepy) a.wasSleepy = true;

      // Decay timers
      if (a.happyTimer > 0) a.happyTimer = Math.max(0, a.happyTimer - dt);
      if (a.surpriseTimer > 0) a.surpriseTimer = Math.max(0, a.surpriseTimer - dt);
      if (a.burstProgress > 0) {
        a.burstProgress += dt * 1.45;
        if (a.burstProgress >= 1) a.burstProgress = 0;
      }

      // Target body offset (magnetic pull toward cursor when close + organic breathing float)
      const nearFactor =
        interactiveRef.current && dist < 240 && !isSleepy
          ? Math.pow(1 - dist / 240, 1.35)
          : 0;
      const bobY = a.reducedMotion
        ? 0
        : isSleepy
          ? Math.sin(t * 1.15) * 1.8
          : Math.sin(t * 2.1) * 3.0 + Math.sin(t * 4.2) * 0.45;
      const bobX = a.reducedMotion ? 0 : Math.sin(t * 1.05) * 1.1;

      const magneticX = a.reducedMotion ? 0 : rawDx * (a.hovering ? 7.5 : nearFactor * 5.2);
      const magneticY = a.reducedMotion ? 0 : rawDy * (a.hovering ? 5.5 : nearFactor * 4.0);

      let targetX = bobX + magneticX + (a.dragging ? a.dragOffsetX : 0);
      let targetY = bobY + magneticY + (a.dragging ? a.dragOffsetY : 0);

      if (currentMood === 'listening' && !a.reducedMotion) {
        targetY += 2.0;
      } else if (currentMood === 'thinking' && !a.reducedMotion) {
        targetX += Math.sin(t * 1.8) * 2.2;
        targetY += Math.cos(t * 2.6) * 2.4 - 1.5;
      } else if (currentMood === 'celebrate' && !a.reducedMotion) {
        targetY -= Math.abs(Math.sin(t * 6.5)) * 7.5;
      }

      // Step core springs
      stepVec2(a.pos, targetX, targetY, a.dragging ? 260 : 120, a.dragging ? 20 : 13, dt);

      // Subtle breathing squash-and-stretch + velocity stretch
      const breatheSq = a.reducedMotion
        ? 1
        : isSleepy
          ? 1 + Math.sin(t * 1.15) * 0.032
          : 1 + Math.sin(t * 2.1 - 0.6) * 0.026;
      const speedStretch = clamp(Math.abs(a.pos.vy) * 0.0014 - Math.abs(a.pos.vx) * 0.0008, -0.14, 0.16);
      const targetSqY = a.reducedMotion ? 1 : breatheSq + speedStretch + (a.hovering ? 0.04 : 0);
      stepScalar(a.squashY, targetSqY, 190, 14, dt);
      const sy = clamp(a.squashY.x, 0.68, 1.32);
      const sx = clamp(1 / sy, 0.76, 1.42); // volume preservation!

      // Head tilt toward cursor + velocity banking
      let targetRot = a.reducedMotion ? 0 : rawDx * 9.5 + a.pos.vx * 0.045;
      if (currentMood === 'curious' && !a.reducedMotion) targetRot += 6.5;
      if (currentMood === 'thinking' && !a.reducedMotion) targetRot -= 8.0;
      if (isSleepy && !a.reducedMotion) targetRot = -10 + Math.sin(t * 0.8) * 2.5;
      stepScalar(a.rot, targetRot, 110, 13, dt);

      // Secondary trailing gooey lobes (overlapping action!)
      const lobeTargets = [
        { x: -12.5, y: 8.5 + Math.sin(t * 2.7) * 1.4 },
        { x: 12.5, y: 8.5 + Math.cos(t * 2.5) * 1.4 },
        { x: -9.5 + Math.sin(t * 1.9) * 1.1, y: -9.5 },
        { x: 9.5 + Math.cos(t * 2.1) * 1.1, y: -9.5 },
      ];
      const lobeStiffness = [75, 68, 86, 80];
      const lobeDamping = [9.5, 9.0, 10.2, 9.8];

      for (let i = 0; i < 4; i++) {
        const lt = lobeTargets[i];
        // Slight inertia lag behind main body velocity
        const lagX = lt.x - a.pos.vx * 0.032 + (a.dragging ? -a.dragOffsetX * 0.14 : 0);
        const lagY = lt.y - a.pos.vy * 0.032 + (a.dragging ? -a.dragOffsetY * 0.14 : 0);
        stepVec2(a.lobes[i], lagX, lagY, lobeStiffness[i], lobeDamping[i], dt);
      }

      // Cute droplet ears with playful secondary bounce
      const earLift = a.hovering || currentMood === 'curious' ? -2.4 : isSleepy ? 2.4 : 0;
      stepVec2(
        a.earL,
        -13.5 - a.pos.vx * 0.038 + Math.sin(t * 2.4) * 0.7,
        -15.5 + earLift - a.pos.vy * 0.042,
        105,
        10,
        dt
      );
      stepVec2(
        a.earR,
        13.5 - a.pos.vx * 0.038 - Math.sin(t * 2.4 + 0.5) * 0.7,
        -15.5 + earLift - a.pos.vy * 0.042,
        96,
        9.5,
        dt
      );

      // Acid-lime companion drop (perched cheerfully at upper right, orbits when thinking/celebrating)
      let limeTx = 17 + rawDx * 2.5 + Math.sin(t * 2.8) * 1.4;
      let limeTy = -19 + rawDy * 2.0 + Math.cos(t * 2.2) * 1.8;
      if (currentMood === 'thinking' && !a.reducedMotion) {
        limeTx = Math.cos(t * 3.1) * 23;
        limeTy = -19 + Math.sin(t * 3.1) * 5.5;
      } else if (a.happyTimer > 0 && !a.reducedMotion) {
        limeTx = 19 + Math.sin(t * 8.5) * 4.5;
        limeTy = -23 + Math.cos(t * 8.5) * 3.2;
      } else if (isSleepy) {
        limeTx = 18;
        limeTy = -14;
      }
      stepVec2(a.lime, limeTx, limeTy, 78, 9.2, dt);
      stepVec2(a.limeTrail, a.lime.x * 0.76, a.lime.y * 0.78, 60, 10, dt);

      // Smooth eye gaze
      let targetGazeX = rawDx;
      let targetGazeY = rawDy;
      if (currentMood === 'thinking') {
        targetGazeX = -0.58 + Math.sin(t * 1.4) * 0.14;
        targetGazeY = -0.55;
      } else if (isSleepy) {
        targetGazeX = 0;
        targetGazeY = 0.25;
      }
      stepVec2(a.gaze, targetGazeX, targetGazeY, 210, 21, dt);

      // Pupil dilation (excited/curious dilates slightly!)
      const pTarget =
        a.surpriseTimer > 0
          ? 0.82
          : a.hovering || currentMood === 'curious' || currentMood === 'listening'
            ? 1.14
            : 1.0;
      stepScalar(a.pupilScale, pTarget, 180, 16, dt);

      // Blink scheduler
      if (now >= a.nextBlinkAt && a.blinkTimer < 0) {
        a.blinkTimer = 0;
        a.doubleBlinkQueued = !isSleepy && Math.random() < 0.26;
        a.nextBlinkAt = now + (isSleepy ? 4200 : 2800 + Math.random() * 3400);
      }
      let blinkAmt = 0;
      if (a.blinkTimer >= 0) {
        const dur = 0.155;
        a.blinkTimer += dt;
        const p = a.blinkTimer / dur;
        if (p >= 1) {
          if (a.doubleBlinkQueued) {
            a.doubleBlinkQueued = false;
            a.blinkTimer = -0.055; // tiny gap before second blink
          } else {
            a.blinkTimer = -1;
          }
        } else if (p > 0) {
          // Asymmetric Pixar blink: snap shut fast, open slightly softer
          blinkAmt = p < 0.38 ? p / 0.38 : 1 - (p - 0.38) / 0.62;
          blinkAmt = blinkAmt * blinkAmt * (3 - 2 * blinkAmt);
        }
      }

      // Override lid droop when sleepy
      const lidRatio = isSleepy ? Math.max(blinkAmt, 0.56) : blinkAmt;
      const showHappyEyes = a.happyTimer > 0 && !isSleepy;

      // ---- Write transforms & attributes directly to SVG DOM (zero React re-renders!) ----
      if (bodyGroupRef.current) {
        bodyGroupRef.current.setAttribute(
          'transform',
          `translate(${a.pos.x.toFixed(2)} ${a.pos.y.toFixed(2)}) rotate(${a.rot.x.toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`
        );
      }
      if (mainBlobRef.current) {
        mainBlobRef.current.setAttribute('rx', '21.5');
        mainBlobRef.current.setAttribute('ry', '19.5');
      }
      for (let i = 0; i < 4; i++) {
        const el = lobeRefs.current[i];
        if (el) {
          el.setAttribute('cx', a.lobes[i].x.toFixed(2));
          el.setAttribute('cy', a.lobes[i].y.toFixed(2));
        }
      }
      if (earLRef.current) {
        earLRef.current.setAttribute('cx', a.earL.x.toFixed(2));
        earLRef.current.setAttribute('cy', a.earL.y.toFixed(2));
      }
      if (earRRef.current) {
        earRRef.current.setAttribute('cx', a.earR.x.toFixed(2));
        earRRef.current.setAttribute('cy', a.earR.y.toFixed(2));
      }
      if (limeDropRef.current) {
        limeDropRef.current.setAttribute(
          'transform',
          `translate(${(a.pos.x * 0.65).toFixed(2)} ${(a.pos.y * 0.65).toFixed(2)})`
        );
      }
      if (limeOrbRef.current) {
        limeOrbRef.current.setAttribute('cx', a.lime.x.toFixed(2));
        limeOrbRef.current.setAttribute('cy', a.lime.y.toFixed(2));
        const r =
          a.happyTimer > 0
            ? 5.9 + Math.sin(t * 14) * 0.7
            : currentMood === 'listening'
              ? 5.6
              : 5.0;
        limeOrbRef.current.setAttribute('r', r.toFixed(2));
      }
      if (limeTrailRef.current) {
        limeTrailRef.current.setAttribute('cx', a.limeTrail.x.toFixed(2));
        limeTrailRef.current.setAttribute('cy', a.limeTrail.y.toFixed(2));
      }

      // Ground contact shadow reacts inverse to bounce height
      if (shadowRef.current) {
        const lift = clamp(-a.pos.y, -10, 20);
        const shadowScale = clamp(1 - lift * 0.022, 0.56, 1.15);
        const shadowOp = clamp(0.45 - lift * 0.014, 0.14, 0.55);
        shadowRef.current.setAttribute('rx', (18 * shadowScale).toFixed(2));
        shadowRef.current.setAttribute('opacity', shadowOp.toFixed(2));
      }

      // Unfiltered razor-sharp Face Rig (with parallax curvature)
      const faceX = a.gaze.x * 4.4;
      const faceY = a.gaze.y * 3.1;
      if (faceGroupRef.current) {
        faceGroupRef.current.setAttribute(
          'transform',
          `translate(${(a.pos.x + faceX).toFixed(2)} ${(a.pos.y + faceY).toFixed(2)}) rotate(${(a.rot.x * 0.92).toFixed(2)}) scale(${(1 + (sx - 1) * 0.5).toFixed(3)} ${(1 + (sy - 1) * 0.5).toFixed(3)})`
        );
      }

      // Eyes open vs happy arcs
      const pupilX = a.gaze.x * 2.55;
      const pupilY = a.gaze.y * 2.0;
      const scleraRy = a.surpriseTimer > 0 ? 7.6 : 6.4;
      const scleraRx = a.surpriseTimer > 0 ? 5.6 : 5.1;

      if (eyeLWrapRef.current && eyeRWrapRef.current && happyEyesRef.current) {
        eyeLWrapRef.current.setAttribute('opacity', showHappyEyes ? '0' : '1');
        eyeRWrapRef.current.setAttribute('opacity', showHappyEyes ? '0' : '1');
        happyEyesRef.current.setAttribute('opacity', showHappyEyes ? '1' : '0');
      }
      if (eyeLScleraRef.current && eyeRScleraRef.current) {
        eyeLScleraRef.current.setAttribute('rx', scleraRx.toFixed(2));
        eyeLScleraRef.current.setAttribute('ry', scleraRy.toFixed(2));
        eyeRScleraRef.current.setAttribute('rx', scleraRx.toFixed(2));
        eyeRScleraRef.current.setAttribute('ry', scleraRy.toFixed(2));
      }
      const pRadius = 3.05 * clamp(a.pupilScale.x, 0.78, 1.25);
      if (pupilLRef.current && pupilRRef.current) {
        pupilLRef.current.setAttribute('cx', pupilX.toFixed(2));
        pupilLRef.current.setAttribute('cy', pupilY.toFixed(2));
        pupilLRef.current.setAttribute('r', pRadius.toFixed(2));
        pupilRRef.current.setAttribute('cx', pupilX.toFixed(2));
        pupilRRef.current.setAttribute('cy', pupilY.toFixed(2));
        pupilRRef.current.setAttribute('r', pRadius.toFixed(2));
      }
      if (glintLRef.current && glintRRef.current) {
        glintLRef.current.setAttribute('cx', (pupilX + 1.05).toFixed(2));
        glintLRef.current.setAttribute('cy', (pupilY - 1.15).toFixed(2));
        glintRRef.current.setAttribute('cx', (pupilX + 1.05).toFixed(2));
        glintRRef.current.setAttribute('cy', (pupilY - 1.15).toFixed(2));
      }
      // Eyelid shutters matching cobalt body hue for clean organic blink
      const lidH = lidRatio * (scleraRy * 2 + 2);
      if (lidLRef.current && lidRRef.current) {
        lidLRef.current.setAttribute('y', (-scleraRy - 1).toFixed(2));
        lidLRef.current.setAttribute('height', lidH.toFixed(2));
        lidRRef.current.setAttribute('y', (-scleraRy - 1).toFixed(2));
        lidRRef.current.setAttribute('height', lidH.toFixed(2));
      }

      // Cute cheek blushes appear softly on hover, curious, happy, or celebrate
      const cheekOp =
        showHappyEyes
          ? 0.58
          : a.hovering || currentMood === 'curious' || currentMood === 'listening'
            ? 0.34
            : 0.14;
      if (cheekLRef.current && cheekRRef.current) {
        cheekLRef.current.setAttribute('opacity', cheekOp.toFixed(2));
        cheekRRef.current.setAttribute('opacity', cheekOp.toFixed(2));
      }

      // Subtle expressive mouth morph
      if (mouthRef.current) {
        if (showHappyEyes) {
          mouthRef.current.setAttribute('d', 'M -4.2 5.2 Q 0 9.4 4.2 5.2');
        } else if (a.surpriseTimer > 0) {
          mouthRef.current.setAttribute('d', 'M -2.2 6.0 Q 0 8.5 2.2 6.0 Q 0 3.8 -2.2 6.0');
        } else if (currentMood === 'thinking') {
          mouthRef.current.setAttribute('d', 'M -2.4 6.2 Q 0.4 5.6 2.8 6.8');
        } else if (isSleepy) {
          mouthRef.current.setAttribute('d', 'M -2.0 6.6 Q 0 7.1 2.0 6.6');
        } else if (a.hovering || currentMood === 'curious' || currentMood === 'listening') {
          mouthRef.current.setAttribute('d', 'M -3.5 5.6 Q 0 8.2 3.5 5.6');
        } else {
          mouthRef.current.setAttribute('d', 'M -2.6 5.9 Q 0 7.3 2.6 5.9');
        }
      }

      // Tiny acid-lime droplet pop burst on poke / celebrate
      if (sparkleBurstRef.current) {
        if (a.burstProgress > 0 && !a.reducedMotion) {
          sparkleBurstRef.current.setAttribute('opacity', (1 - a.burstProgress).toFixed(2));
          const easeOut = 1 - Math.pow(1 - a.burstProgress, 3);
          const distBurst = 19 + easeOut * 19;
          const angles = [-2.5, -1.9, -1.15, -0.45, 0.35, 2.75];
          angles.forEach((ang, idx) => {
            const dot = burstDotRefs.current[idx];
            if (!dot) return;
            dot.setAttribute('cx', (Math.cos(ang) * distBurst).toFixed(2));
            dot.setAttribute('cy', (Math.sin(ang) * distBurst - 3).toFixed(2));
            dot.setAttribute('r', ((1 - easeOut) * (idx % 2 === 0 ? 3.2 : 2.1)).toFixed(2));
          });
        } else {
          sparkleBurstRef.current.setAttribute('opacity', '0');
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      mq.removeEventListener('change', handleMq);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  const handlePointerEnter = () => {
    if (!interactiveRef.current) return;
    animRef.current.hovering = true;
    animRef.current.squashY.v += 2.2;
  };

  const handlePointerLeave = () => {
    animRef.current.hovering = false;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveRef.current) return;
    const a = animRef.current;
    a.dragging = true;
    a.dragOriginX = e.clientX;
    a.dragOriginY = e.clientY;
    a.squashY.x = 0.84;
    a.squashY.v = -1.5;
  };

  return (
    <div
      ref={rootRef}
      style={{ width: size, height: size }}
      className={`relative select-none ${interactive ? 'cursor-pointer' : 'pointer-events-none'} ${className}`}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
    >
      <svg
        viewBox="-44 -44 88 88"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          {/* Crisp liquid gooey metaball filter */}
          <filter
            id={gooFilterId}
            x="-60%"
            y="-60%"
            width="220%"
            height="220%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation="4.4" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>

          {/* Sculpted Wideway Cobalt body gradient (subtle depth, matte-ink feel) */}
          <radialGradient id={bodyGradId} cx="35%" cy="28%" r="76%">
            <stop offset="0%" stopColor="#3B6FFF" />
            <stop offset="58%" stopColor="#1D53E6" />
            <stop offset="100%" stopColor="#0E34A1" />
          </radialGradient>

          {/* Accent Acid-Lime companion drop gradient */}
          <radialGradient id={limeGradId} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#C4FF54" />
            <stop offset="65%" stopColor="#A0FB00" />
            <stop offset="100%" stopColor="#6EAF00" />
          </radialGradient>

          {/* Ground contact shadow */}
          <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>

          {/* Clean elliptical clips so eyelids never spill past sclera edges */}
          <clipPath id={eyeClipLId}>
            <ellipse cx="0" cy="0" rx="5.15" ry="6.45" />
          </clipPath>
          <clipPath id={eyeClipRId}>
            <ellipse cx="0" cy="0" rx="5.15" ry="6.45" />
          </clipPath>
        </defs>

        {/* Grounded contact shadow */}
        <ellipse
          ref={shadowRef}
          cx="0"
          cy="27"
          rx="18"
          ry="4.2"
          fill={`url(#${shadowGradId})`}
          opacity="0.45"
        />

        {/* Gooey Metaball Body Layer */}
        <g ref={bodyGroupRef}>
          <g filter={`url(#${gooFilterId})`}>
            {/* Main soft core */}
            <ellipse
              ref={mainBlobRef}
              cx="0"
              cy="1"
              rx="21.5"
              ry="19.5"
              fill={`url(#${bodyGradId})`}
            />
            {/* 4 independent spring-damped trailing liquid lobes */}
            <circle
              ref={(el) => {
                lobeRefs.current[0] = el;
              }}
              cx="-12.5"
              cy="8.5"
              r="11.2"
              fill="#1544CC"
            />
            <circle
              ref={(el) => {
                lobeRefs.current[1] = el;
              }}
              cx="12.5"
              cy="8.5"
              r="11.2"
              fill="#1544CC"
            />
            <circle
              ref={(el) => {
                lobeRefs.current[2] = el;
              }}
              cx="-9.5"
              cy="-9.5"
              r="10.2"
              fill="#2B61F5"
            />
            <circle
              ref={(el) => {
                lobeRefs.current[3] = el;
              }}
              cx="9.5"
              cy="-9.5"
              r="10.2"
              fill="#2B61F5"
            />
            {/* Cute droplet nubs / ears */}
            <circle ref={earLRef} cx="-13.5" cy="-15.5" r="7.2" fill="#2A60F4" />
            <circle ref={earRRef} cx="13.5" cy="-15.5" r="7.2" fill="#2A60F4" />
          </g>

          {/* Subtle top specular arc for tactile studio lighting */}
          <path
            d="M -11 -12 Q -3 -16.5 5 -13.5"
            fill="none"
            stroke="#9BB8FF"
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.38"
          />
        </g>

        {/* Secondary Acid-Lime liquid accent drop (separate crisp color) */}
        <g ref={limeDropRef} filter={`url(#${gooFilterId})`}>
          <circle ref={limeTrailRef} cx="13" cy="-16" r="3.1" fill="#A0FB00" />
          <circle ref={limeOrbRef} cx="17" cy="-19" r="5.0" fill={`url(#${limeGradId})`} />
        </g>

        {/* Celebratory acid-lime droplet pop burst */}
        <g ref={sparkleBurstRef} opacity="0">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <circle
              key={idx}
              ref={(el) => {
                burstDotRefs.current[idx] = el;
              }}
              cx="0"
              cy="0"
              r="2.6"
              fill={idx % 2 === 0 ? '#A0FB00' : '#DBE1FF'}
            />
          ))}
        </g>

        {/* Razor-sharp Unfiltered Face & Eye Tracking Rig */}
        <g ref={faceGroupRef}>
          {/* Subtle lime-warm cheek tint */}
          <ellipse
            ref={cheekLRef}
            cx="-12.5"
            cy="5.2"
            rx="3.4"
            ry="1.8"
            fill="#A0FB00"
            opacity="0.14"
          />
          <ellipse
            ref={cheekRRef}
            cx="12.5"
            cy="5.2"
            rx="3.4"
            ry="1.8"
            fill="#A0FB00"
            opacity="0.14"
          />

          {/* Left Eye */}
          <g ref={eyeLWrapRef} transform="translate(-8.1 -1.5)">
            <ellipse
              ref={eyeLScleraRef}
              cx="0"
              cy="0"
              rx="5.1"
              ry="6.4"
              fill="#F5F7FA"
            />
            <circle ref={pupilLRef} cx="0" cy="0" r="3.05" fill="#0A0B0E" />
            <circle ref={glintLRef} cx="1.05" cy="-1.15" r="1.05" fill="#FFFFFF" />
            <rect
              ref={lidLRef}
              x="-6.4"
              y="-7.4"
              width="12.8"
              height="0"
              fill="#1D53E6"
              clipPath={`url(#${eyeClipLId})`}
            />
          </g>

          {/* Right Eye */}
          <g ref={eyeRWrapRef} transform="translate(8.1 -1.5)">
            <ellipse
              ref={eyeRScleraRef}
              cx="0"
              cy="0"
              rx="5.1"
              ry="6.4"
              fill="#F5F7FA"
            />
            <circle ref={pupilRRef} cx="0" cy="0" r="3.05" fill="#0A0B0E" />
            <circle ref={glintRRef} cx="1.05" cy="-1.15" r="1.05" fill="#FFFFFF" />
            <rect
              ref={lidRRef}
              x="-6.4"
              y="-7.4"
              width="12.8"
              height="0"
              fill="#1D53E6"
              clipPath={`url(#${eyeClipRId})`}
            />
          </g>

          {/* Happy Crescent Arc Eyes (poke / excited / celebrate) */}
          <g ref={happyEyesRef} opacity="0">
            <path
              d="M -12.4 -0.4 Q -8.1 -6.2 -3.8 -0.4"
              fill="none"
              stroke="#F5F7FA"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M 3.8 -0.4 Q 8.1 -6.2 12.4 -0.4"
              fill="none"
              stroke="#F5F7FA"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </g>

          {/* Minimal expressive smile */}
          <path
            ref={mouthRef}
            d="M -2.6 5.9 Q 0 7.3 2.6 5.9"
            fill="none"
            stroke="#DBE1FF"
            strokeWidth="1.75"
            strokeLinecap="round"
            opacity="0.92"
          />
        </g>
      </svg>
    </div>
  );
}
