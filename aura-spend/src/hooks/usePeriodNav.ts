"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { shiftYearMonth } from "@/utils/projection";
import { addIsoDays } from "@/utils/weekDates";
import { useAppStore } from "@/stores/useAppStore";

export type SlideDir = 1 | -1;
/** Fallback enter gate (the out phase lives in the View Transitions path). */
export type SlidePhase = "in" | null;

/** Minimum predominantly-horizontal travel that counts as a swipe (D5). */
export const SWIPE_THRESHOLD_PX = 45;

/**
 * Pure swipe classifier (D5 · P1-06): horizontal swipes move to the
 * previous/next period, anything else (vertical drift, short travel) is
 * ignored. Positive dx (swipe right) goes BACK, negative dx goes FORWARD.
 */
export function swipeDirection(
  start: { x: number; y: number },
  end: { x: number; y: number }
): SlideDir | 0 {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) <= Math.abs(dy) || Math.abs(dx) <= SWIPE_THRESHOLD_PX) return 0;
  return dx < 0 ? 1 : -1;
}

function supportsViewTransitions(): boolean {
  return (
    typeof document !== "undefined" &&
    "startViewTransition" in document &&
    typeof document.startViewTransition === "function"
  );
}

/**
 * Month-only commit for the header chevrons/keys: they always move the
 * visible month, in either view mode (existing behavior, kept).
 */
function commitMonth(dir: SlideDir): void {
  const state = useAppStore.getState();
  const current = state.activeMonth;
  if (current !== null) state.setActiveMonth(shiftYearMonth(current, dir));
}

/**
 * One swipe model (P1-06 · D5): horizontal swipes move to the previous/next
 * PERIOD (month in month view, week in week view). Mode switches happen
 * only through the toggle — the old swipe-to-switch-mode is gone.
 *
 * Transitions: View Transitions API with directional slide when available,
 * a CSS slide-in fallback otherwise, and an instant commit under reduced
 * motion. `contentKey` remounts the period content per period so the enter
 * keyframes replay; the label cross-slides through its `vt-label` name.
 */
export function usePeriodNav() {
  const reduceMotion = useReducedMotion();
  const [slidePhase, setSlidePhase] = useState<SlidePhase>(null);
  const [slideDir, setSlideDir] = useState<SlideDir>(1);
  const [contentKey, setContentKey] = useState(0);
  const timers = useRef<number[]>([]);

  useEffect(() => () => {
    for (const t of timers.current) window.clearTimeout(t);
  }, []);

  const commit = useCallback((dir: SlideDir) => {
    const state = useAppStore.getState();
    if (state.viewMode === "month") {
      commitMonth(dir);
    } else {
      const current = state.activeDate;
      if (current !== null) state.setActiveDate(addIsoDays(current, dir * 7));
    }
  }, []);

  const navigate = useCallback(
    (dir: SlideDir, apply: (dir: SlideDir) => void): void => {
    if (reduceMotion) {
      apply(dir);
      return;
    }
    if (!supportsViewTransitions()) {
      // CSS fallback: synchronous commit (tests and rapid taps observe the
      // store flip instantly) + remount so the directional slide-in
      // keyframes replay. The 160 ms out phase lives in the VT path, which
      // covers all modern mobile browsers.
      setSlideDir(dir);
      apply(dir);
      setContentKey((k) => k + 1);
      setSlidePhase("in");
      timers.current.push(window.setTimeout(() => setSlidePhase(null), 260));
      return;
    }
    // View Transitions path: direction rides on <html> for the keyframes.
    setSlideDir(dir);
    document.documentElement.dataset.transitionDir = dir < 0 ? "prev" : "next";
    document.documentElement.style.setProperty("--vt-x", dir < 0 ? "16px" : "-16px");
    document.startViewTransition(() => {
      apply(dir);
    });
  }, [reduceMotion]);

  const goPeriod = useCallback(
    (dir: SlideDir) => {
      navigate(dir, commit);
    },
    [commit, navigate]
  );

  const goMonthPeriod = useCallback(
    (dir: SlideDir) => {
      navigate(dir, commitMonth);
    },
    [navigate]
  );

  const goPrev = useCallback(() => goPeriod(-1), [goPeriod]);
  const goNext = useCallback(() => goPeriod(1), [goPeriod]);
  const goMonthPrev = useCallback(() => goMonthPeriod(-1), [goMonthPeriod]);
  const goMonthNext = useCallback(() => goMonthPeriod(1), [goMonthPeriod]);

  return { goPeriod, goPrev, goNext, goMonthPeriod, goMonthPrev, goMonthNext, slidePhase, slideDir, contentKey };
}
