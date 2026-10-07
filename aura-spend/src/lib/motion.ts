import type { Transition } from "motion/react";

/**
 * Motion tokens — single source of motion truth (PREMIUM_UX_ROADMAP §7.1,
 * P1-01). The ONLY place spring/tween literals may live; a guard test
 * (`motion-tokens.test.ts`) fails if stiffness/damping literals appear in
 * any other source file.
 *
 * CSS durations/easings mirror these in `globals.css` (`--dur-*`,
 * `--ease-*`). Rules: transform + opacity only; exits ≈70% of enter;
 * reduced motion = ≤100 ms opacity or nothing (handled per call-site via
 * `useReducedMotion`).
 */

/** Framer-motion springs. `press` covers FAB, GlassButton and tab pills. */
export const spring = {
  press: { type: "spring", stiffness: 500, damping: 30 } as Transition,
  pill: { type: "spring", stiffness: 400, damping: 34 } as Transition,
} as const;

/** Tree expand/collapse tween (was inline in `TreeNodeRow`). */
export const tween = {
  tree: { duration: 0.18, ease: "easeOut" } as Transition,
} as const;

/** Durations in seconds for `motion` transitions (mirror `--dur-*`). */
export const dur = {
  press: 0.09,
  quick: 0.16,
  base: 0.24,
  roll: 0.32,
  slow: 0.36,
} as const;

/** Canonical press scale for `whileTap` / `active:scale` interactions. */
export const PRESS_SCALE = 0.97;
