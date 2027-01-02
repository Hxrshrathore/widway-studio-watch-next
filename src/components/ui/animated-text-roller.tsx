'use client';

import { useEffect, useState } from 'react';
import { cn } from '../../lib/utils';

export interface TextRollerItem {
  text: string;
  color: string;
}

export const NEXT_WATCH_LOGIN_STEPS: readonly TextRollerItem[] = [
  { text: 'Checking session…', color: 'text-[#0071E3] dark:text-[#7AA2FF]' },
  { text: 'Verifying OAuth & auth…', color: 'text-[#C93400] dark:text-[#FB923C]' },
  { text: 'Securing workspace…', color: 'text-[#248A3D] dark:text-[#4ADE80]' },
  { text: 'System ready', color: 'text-[#0EA5E9] dark:text-[#38BDF8]' },
];

export const NEXT_WATCH_DASHBOARD_STEPS: readonly TextRollerItem[] = [
  { text: 'Initializing…', color: 'text-[#0071E3] dark:text-[#7AA2FF]' },
  { text: 'Fetching npm & OSV…', color: 'text-[#C93400] dark:text-[#FB923C]' },
  { text: 'Rendering graph…', color: 'text-[#248A3D] dark:text-[#4ADE80]' },
  { text: 'System ready', color: 'text-[#0EA5E9] dark:text-[#38BDF8]' },
];

export interface AnimatedTextRollerProps {
  prefix?: string;
  items?: readonly TextRollerItem[];
  intervalMs?: number;
  loop?: boolean;
  onIndexChange?: (index: number) => void;
  className?: string;
}

export function AnimatedTextRoller({
  prefix = 'next-depwatcher',
  items = NEXT_WATCH_DASHBOARD_STEPS,
  intervalMs = 460,
  loop = false,
  onIndexChange,
  className,
}: AnimatedTextRollerProps) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
    onIndexChange?.(0);
    if (items.length <= 1) return;

    const timer = window.setInterval(() => {
      setIndex((prev) => {
        if (prev >= items.length - 1) {
          if (loop) {
            onIndexChange?.(0);
            return 0;
          }
          window.clearInterval(timer);
          return prev;
        }
        const next = prev + 1;
        onIndexChange?.(next);
        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [items, intervalMs, loop, onIndexChange]);

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1',
        className
      )}
    >
      <p className="font-display text-xl font-semibold tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F2F3F5] sm:text-2xl">
        {prefix}
      </p>
      <div className="h-10 overflow-hidden text-left">
        <div
          className="transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateY(-${index * 2.5}rem)` }}
        >
          {items.map((item, i) => (
            <p
              key={`${item.text}-${i}`}
              className={cn(
                'flex h-10 items-center justify-start whitespace-nowrap font-display text-xl font-medium tracking-[-0.02em] sm:text-2xl',
                item.color
              )}
            >
              {item.text}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

export default AnimatedTextRoller;
