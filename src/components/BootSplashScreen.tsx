'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BrandLogo } from './BrandLogo';
import {
  AnimatedTextRoller,
  NEXT_WATCH_DASHBOARD_STEPS,
  NEXT_WATCH_LOGIN_STEPS,
} from './ui/animated-text-roller';
import { EASE_APPLE } from '../lib/motion';

export type BootSplashMode = 'login' | 'dashboard';

interface BootSplashScreenProps {
  mode: BootSplashMode;
  userLabel?: string;
  loop?: boolean;
  onComplete?: () => void;
}

const STEP_INTERVAL_MS = 460;
const FINAL_HOLD_MS = 400;

export const BootSplashScreen: React.FC<BootSplashScreenProps> = ({
  mode,
  userLabel,
  loop = false,
  onComplete,
}) => {
  const steps = mode === 'login' ? NEXT_WATCH_LOGIN_STEPS : NEXT_WATCH_DASHBOARD_STEPS;
  const totalMs = (steps.length - 1) * STEP_INTERVAL_MS + FINAL_HOLD_MS;
  const [stepIdx, setStepIdx] = useState(0);

  const prefix =
    mode === 'dashboard' && userLabel ? `Hello, ${userLabel}` : 'next-depwatcher';

  useEffect(() => {
    if (loop || !onComplete) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timeout = window.setTimeout(onComplete, prefersReduced ? 180 : totalMs);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        onComplete();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [loop, onComplete, totalMs]);

  const progress = Math.min(100, Math.round(((stepIdx + 1) / steps.length) * 100));

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label={mode === 'login' ? 'Preparing sign-in' : 'Loading next-depwatcher dashboard'}
      onClick={() => {
        if (!loop && onComplete) onComplete();
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.99 }}
      transition={{ duration: 0.24, ease: EASE_APPLE }}
      className="fixed inset-0 z-[80] flex min-h-dvh cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#F5F5F7] px-6 text-[#1D1D1F] dark:bg-[#0F1013] dark:text-[#F2F3F5]"
    >
      {/* Soft brand radial ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_42%_at_50%_46%,rgba(0,113,227,0.1)_0%,rgba(0,113,227,0)_72%)] dark:bg-[radial-gradient(ellipse_55%_42%_at_50%_46%,rgba(79,124,255,0.16)_0%,rgba(79,124,255,0)_72%)]"
      />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        {/* Squircle brand mark */}
        <motion.div
          initial={{ opacity: 0, scale: 0.88, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.42, ease: EASE_APPLE }}
          className="apple-card flex h-16 w-16 items-center justify-center rounded-[20px] bg-white dark:bg-[#16181D]"
        >
          <BrandLogo size={38} title="next-depwatcher logo" />
        </motion.div>

        {/* Animated brand roller */}
        <div className="mt-6">
          <AnimatedTextRoller
            prefix={prefix}
            items={steps}
            intervalMs={STEP_INTERVAL_MS}
            loop={loop}
            onIndexChange={setStepIdx}
          />
        </div>

        {/* Hairline progress rail */}
        <div className="mt-6 h-[2px] w-48 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.12]">
          <motion.div
            initial={{ width: '12%' }}
            animate={{ width: `${loop ? 55 : progress}%` }}
            transition={{ duration: 0.42, ease: EASE_APPLE }}
            className="h-full rounded-full bg-gradient-to-r from-[#0071E3] via-[#38BDF8] to-[#248A3D]"
          />
        </div>

        <p className="mt-4 font-mono text-[11px] tracking-[0.02em] text-[#86868B] dark:text-[#767C87]">
          {mode === 'login'
            ? 'Zero-script auth · next-depwatcher'
            : 'Every dependency. Even the hidden ones.'}
        </p>

        {!loop && onComplete && (
          <p className="mt-5 text-[11px] text-[#AEAEB2] dark:text-[#6B7280]">
            Click anywhere to continue immediately
          </p>
        )}
      </div>
    </motion.div>
  );
};
