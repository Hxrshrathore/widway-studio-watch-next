import React, { useEffect, useRef } from 'react';
import { computeWaveBarLevels, type VoicePhase } from '../shared/voiceSequence';

interface VoiceWaveVisualizerProps {
  phase: VoicePhase;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  className?: string;
}

const BAR_COUNT = 36;

/**
 * 60fps Canvas audio visualizer that morphs seamlessly across every stage of
 * the voice-to-AI sequence:
 *  - connecting: waking acoustic rings & soft baseline
 *  - listening: real-time Web Audio FFT bars + layered fluid voice ribbons
 *  - transcribing: sweeping prism-scan wave across the center axis
 *  - thinking: harmonic dual-ribbon AI processing wave
 *  - result / error: calm settled horizon line
 */
export const VoiceWaveVisualizer: React.FC<VoiceWaveVisualizerProps> = ({
  phase,
  analyserRef,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<VoicePhase>(phase);
  const smoothBarsRef = useRef<number[]>(new Array(BAR_COUNT).fill(0.08));
  const smoothEnergyRef = useRef(0.08);
  const binsRef = useRef<Uint8Array<ArrayBuffer> | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const startTime = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(120, Math.round(rect.width));
      const height = Math.max(64, Math.round(rect.height));
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { width, height };
    };

    const drawFrame = (now: number) => {
      const { width, height } = resize();
      const midY = height / 2;
      const currentPhase = phaseRef.current;
      const t = (now - startTime) / 1000;

      // Read live FFT frequency bytes without triggering React re-renders
      let activeBins: Uint8Array | null = null;
      const analyser = analyserRef.current;
      if (analyser && currentPhase === 'listening') {
        if (!binsRef.current || binsRef.current.length !== analyser.frequencyBinCount) {
          binsRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        }
        analyser.getByteFrequencyData(binsRef.current);
        activeBins = binsRef.current;
      }

      const targetBars = computeWaveBarLevels(activeBins, BAR_COUNT, t, currentPhase);
      const smoothBars = smoothBarsRef.current;
      let energySum = 0;
      const lerp = currentPhase === 'listening' ? 0.34 : 0.14;
      for (let i = 0; i < BAR_COUNT; i++) {
        const next = smoothBars[i] + (targetBars[i] - smoothBars[i]) * lerp;
        smoothBars[i] = next;
        energySum += next;
      }
      const avgEnergy = energySum / BAR_COUNT;
      smoothEnergyRef.current += (avgEnergy - smoothEnergyRef.current) * 0.16;
      const energy = smoothEnergyRef.current;

      ctx.clearRect(0, 0, width, height);

      // Subtle center baseline gradient
      const lineGrad = ctx.createLinearGradient(0, midY, width, midY);
      if (currentPhase === 'error') {
        lineGrad.addColorStop(0, 'rgba(215, 0, 21, 0)');
        lineGrad.addColorStop(0.5, 'rgba(215, 0, 21, 0.35)');
        lineGrad.addColorStop(1, 'rgba(215, 0, 21, 0)');
      } else {
        lineGrad.addColorStop(0, 'rgba(0, 113, 227, 0)');
        lineGrad.addColorStop(0.2, 'rgba(0, 113, 227, 0.18)');
        lineGrad.addColorStop(0.5, 'rgba(14, 165, 233, 0.42)');
        lineGrad.addColorStop(0.8, 'rgba(37, 99, 235, 0.18)');
        lineGrad.addColorStop(1, 'rgba(0, 113, 227, 0)');
      }
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();

      // Ambient radial aura pulsing gently with speech/AI energy
      const auraRadius = Math.max(width * 0.24, 90) + energy * 48;
      const aura = ctx.createRadialGradient(
        width / 2,
        midY,
        4,
        width / 2,
        midY,
        auraRadius
      );
      if (currentPhase === 'error') {
        aura.addColorStop(0, 'rgba(215, 0, 21, 0.12)');
        aura.addColorStop(1, 'rgba(215, 0, 21, 0)');
      } else if (currentPhase === 'thinking') {
        aura.addColorStop(0, `rgba(14, 165, 233, ${0.14 + energy * 0.16})`);
        aura.addColorStop(0.55, `rgba(37, 99, 235, ${0.06 + energy * 0.08})`);
        aura.addColorStop(1, 'rgba(0, 113, 227, 0)');
      } else {
        aura.addColorStop(0, `rgba(0, 113, 227, ${0.1 + energy * 0.2})`);
        aura.addColorStop(0.55, `rgba(56, 189, 248, ${0.05 + energy * 0.1})`);
        aura.addColorStop(1, 'rgba(0, 113, 227, 0)');
      }
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, width, height);

      // Connecting concentric sonar rings
      if (currentPhase === 'connecting' && !prefersReduced) {
        for (let r = 0; r < 3; r++) {
          const cycle = (t * 0.85 + r * 0.33) % 1;
          const radius = 14 + cycle * (height * 0.9);
          ctx.beginPath();
          ctx.arc(width / 2, midY, radius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(0, 113, 227, ${(1 - cycle) * 0.28})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Layered fluid sine ribbons behind the crisp bars
      const ribbonCount = currentPhase === 'error' ? 1 : 3;
      const ribbonColors =
        currentPhase === 'error'
          ? ['rgba(215, 0, 21, 0.38)']
          : currentPhase === 'thinking'
            ? ['rgba(14, 165, 233, 0.58)', 'rgba(37, 99, 235, 0.44)', 'rgba(56, 189, 248, 0.34)']
            : ['rgba(0, 113, 227, 0.46)', 'rgba(37, 99, 235, 0.32)', 'rgba(14, 165, 233, 0.28)'];

      for (let r = 0; r < ribbonCount; r++) {
        const freq = 2.6 + r * 1.15;
        const speed = currentPhase === 'thinking' ? 3.8 + r * 0.9 : 2.6 + r * 0.7;
        const phaseOffset = r * 1.4;
        const ampScale =
          currentPhase === 'listening'
            ? height * (0.14 + energy * 0.44)
            : currentPhase === 'thinking'
              ? height * (0.2 + 0.08 * Math.sin(t * 2.2 + r))
              : currentPhase === 'transcribing'
                ? height * 0.14
                : height * 0.08;

        ctx.beginPath();
        const steps = 64;
        for (let s = 0; s <= steps; s++) {
          const nx = s / steps;
          const x = nx * width;
          const windowBell = Math.sin(nx * Math.PI);
          const scanBoost =
            currentPhase === 'transcribing'
              ? 0.45 + 1.45 * Math.exp(-Math.pow((nx - (((t * 1.15) % 1.4) - 0.2)) * 5.2, 2))
              : 1;
          const y =
            midY +
            Math.sin(nx * Math.PI * freq + t * speed + phaseOffset) *
              Math.pow(windowBell, 1.4) *
              ampScale *
              (1 - r * 0.18) *
              scanBoost;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = ribbonColors[r];
        ctx.lineWidth = r === 0 ? 2.2 : 1.4;
        ctx.stroke();
      }

      // Symmetrical crisp rounded frequency bars
      const horizontalPad = Math.max(16, width * 0.08);
      const drawWidth = width - horizontalPad * 2;
      const gap = Math.max(3, drawWidth / BAR_COUNT * 0.42);
      const barWidth = Math.max(2.5, (drawWidth - gap * (BAR_COUNT - 1)) / BAR_COUNT);
      const maxBarHeight = height * 0.78;

      const barGrad = ctx.createLinearGradient(horizontalPad, 0, width - horizontalPad, 0);
      if (currentPhase === 'error') {
        barGrad.addColorStop(0, '#D70015');
        barGrad.addColorStop(1, '#FF453A');
      } else if (currentPhase === 'thinking') {
        barGrad.addColorStop(0, '#0071E3');
        barGrad.addColorStop(0.5, '#0EA5E9');
        barGrad.addColorStop(1, '#2563EB');
      } else {
        barGrad.addColorStop(0, '#0071E3');
        barGrad.addColorStop(0.5, '#2563EB');
        barGrad.addColorStop(1, '#0EA5E9');
      }
      ctx.fillStyle = barGrad;

      for (let i = 0; i < BAR_COUNT; i++) {
        const x = horizontalPad + i * (barWidth + gap);
        const level = smoothBars[i];
        const barHeight = Math.max(4, level * maxBarHeight);
        const y = midY - barHeight / 2;
        const radius = Math.min(barWidth / 2, barHeight / 2);

        ctx.globalAlpha = currentPhase === 'error' ? 0.55 : 0.45 + level * 0.55;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, radius);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [analyserRef]);

  const heightClass =
    phase === 'error' ? 'h-[48px]' : 'h-[88px]';

  return (
    <canvas
      ref={canvasRef}
      data-testid="voice-wave-canvas"
      data-phase={phase}
      aria-hidden="true"
      className={`block w-full transition-[height] duration-300 ease-out ${heightClass} ${className}`}
    />
  );
};
