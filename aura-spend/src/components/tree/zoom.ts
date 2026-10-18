/**
 * Pinch-to-zoom math for the tree canvas (P2-06 · D11) — PURE, DOM-free.
 *
 * Decision record (D11, owner 2026-10-11): pinch scale clamped to 0.5–1.5
 * and the step buttons extended to the same bounds so every reachable
 * scale is button-accessible (gesture/keyboard parity, no gesture-only
 * state). 0.5 is the pre-existing MIN_FIT_SCALE floor — the 44px/90px
 * hit-zone proof holds exactly there; 1.5 caps before the phone canvas
 * becomes a keyhole.
 *
 * Lives in `components/tree/` (not `utils/`): the 100%-branch-gated util
 * files must gain zero branches.
 */

export const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5] as const;
/** Index of the default zoom (0.75× — denser entry fits parent + child
 *  columns on phones without panning; derive, never a literal). */
export const DEFAULT_ZOOM_INDEX = ZOOM_STEPS.indexOf(0.75);

/** Pinch-factor bounds (D11). */
export const PINCH_MIN = 0.5;
export const PINCH_MAX = 1.5;

/** Clamp the final render product, never the factors alone: fit × step ×
 *  pinch can otherwise slip under the hit-zone floor on narrow canvases. */
export function clampRenderScale(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(PINCH_MAX, Math.max(PINCH_MIN, value));
}

export interface ZoomPoint {
  x: number;
  y: number;
}

/**
 * Focal-stable zoom step (pan layer is `origin-top-left` — the formula is
 * locked to that origin): the content point under `focal` stays under it.
 * Absolute-from-baseline math (no chained deltas), so long pinches never
 * drift. Non-positive/NaN factors are no-ops.
 */
export function zoomAtPoint(args: {
  scale: number;
  pan: ZoomPoint;
  focal: ZoomPoint;
  factor: number;
}): { scale: number; pan: ZoomPoint } {
  const { scale, pan, focal, factor } = args;
  if (!Number.isFinite(factor) || factor <= 0) return { scale, pan };
  const newScale = clampRenderScale(scale * factor);
  const ratio = newScale / scale;
  return {
    scale: newScale,
    pan: {
      x: focal.x - (focal.x - pan.x) * ratio,
      y: focal.y - (focal.y - pan.y) * ratio,
    },
  };
}

/** Nearest step with ties-up, for snapping a continuous value on press. */
export function nearestZoomStepIndex(value: number): number {
  let best = 0;
  for (let i = 1; i < ZOOM_STEPS.length; i++) {
    if (Math.abs(ZOOM_STEPS[i]! - value) <= Math.abs(ZOOM_STEPS[best]! - value)) {
      best = i;
    }
  }
  return best;
}
