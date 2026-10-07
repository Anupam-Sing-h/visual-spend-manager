"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { dur } from "@/lib/motion";

/**
 * Rolling number (PREMIUM_UX_ROADMAP §7.2, P1-05): interpolates towards
 * `targetCents` in integer-cent steps over 320 ms with an ease-out cubic,
 * driven by rAF. Display-only over integer cents (I01); tabular digits so
 * the width never jitters (I16, pair with `.tabular`).
 *
 * The mount render is EXACT (no entrance animation) — motion only plays on
 * target changes, so first paint and SSR stay honest. Reduced motion (or no
 * rAF, e.g. SSR) snaps instantly.
 */
export function useRollingNumber(targetCents: number): number {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(targetCents);
  const displayRef = useRef(targetCents);
  const rafRef = useRef(0);

  useEffect(() => {
    const from = displayRef.current;
    if (from === targetCents) return;
    if (reduceMotion || typeof requestAnimationFrame !== "function") {
      displayRef.current = targetCents;
      setDisplay(targetCents);
      return;
    }
    const durationMs = dur.roll * 1000; // 320 ms (§7.2)
    let start = -1;
    const tick = (now: number) => {
      if (start < 0) start = now;
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - t) ** 3;
      const value = Math.round(from + (targetCents - from) * eased);
      displayRef.current = value;
      setDisplay(value);
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [targetCents, reduceMotion]);

  return display;
}
