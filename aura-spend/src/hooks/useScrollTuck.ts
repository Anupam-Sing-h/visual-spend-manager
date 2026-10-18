"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";

/** Scroll travel that commits to a direction (flap hysteresis). */
export const SCROLL_TUCK_DY_PX = 8;
/** Never tuck near the top of the page. */
export const SCROLL_TUCK_TOP_PX = 64;

/**
 * Tuck signal for shell chrome (P2-04): true once the user scrolls down
 * past the top zone, false again on any upward travel past hysteresis.
 *
 * Reduced-motion users never tuck — static chrome is the calm contract
 * (hiding chrome is a context-loss trigger); the call-site still hides
 * behind open drawers, which is positional truth, not motion.
 *
 * Window scroll only: routes have no page-level scroll containers
 * (P0-09 clearance work). One passive listener, boolean state — cheap
 * enough to skip rAF (same-value sets bail out; flips are rare).
 */
export function useScrollTuck(): boolean {
  const reduceMotion = useReducedMotion();
  const [tucked, setTucked] = useState(false);

  useEffect(() => {
    if (reduceMotion) {
      setTucked(false);
      return;
    }
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      if (Math.abs(dy) < SCROLL_TUCK_DY_PX) return;
      setTucked(dy > 0 && y > SCROLL_TUCK_TOP_PX);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [reduceMotion]);

  return tucked;
}
