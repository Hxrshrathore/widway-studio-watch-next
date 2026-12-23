import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

const ENTER_DELAY_MS = 45;
const LEAVE_DELAY_MS = 90;

/**
 * Single-open accordion controller tuned for smooth hover-to-expand / exit-to-collapse
 * on pointer devices while keeping click/tap toggling effortless on touch and keyboard.
 */
export function useHoverAccordion(initialOpenId = '') {
  const [openId, setOpenId] = useState<string>(initialOpenId);
  const enterTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);
  const suppressedIdRef = useRef<string | null>(null);

  const clearTimers = useCallback(() => {
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const getItemProps = useCallback(
    (id: string) => ({
      onPointerEnter: (e: React.PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        clearTimers();
        if (suppressedIdRef.current === id) return;
        enterTimerRef.current = window.setTimeout(() => {
          enterTimerRef.current = null;
          setOpenId(id);
        }, ENTER_DELAY_MS);
      },
      onPointerLeave: (e: React.PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        clearTimers();
        if (suppressedIdRef.current === id) suppressedIdRef.current = null;
        leaveTimerRef.current = window.setTimeout(() => {
          leaveTimerRef.current = null;
          setOpenId((cur) => (cur === id ? '' : cur));
        }, LEAVE_DELAY_MS);
      },
    }),
    [clearTimers]
  );

  const toggle = useCallback(
    (id: string) => {
      clearTimers();
      setOpenId((cur) => {
        const closing = cur === id;
        suppressedIdRef.current = closing ? id : null;
        return closing ? '' : id;
      });
    },
    [clearTimers]
  );

  return { openId, getItemProps, toggle };
}
