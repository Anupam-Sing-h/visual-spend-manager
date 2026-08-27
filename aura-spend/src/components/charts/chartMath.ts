/**
 * Shared pure SVG geometry for the chart kit (TECH §15 · S05-T03).
 *
 * Display-domain float math ONLY — storage amounts stay integer cents and
 * cross into these helpers as pre-derived ratios. Angles are degrees in
 * screen space (y down): 0° = +x axis, 90° = down, 270° = up; arcs sweep
 * clockwise. GaugeArc and DonutChart share these helpers so their arc math
 * has exactly one implementation.
 */

export interface Point {
  x: number;
  y: number;
}

export function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angleDeg: number
): Point {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

/**
 * Circular arc path from `startDeg` to `endDeg` (clockwise).
 * `sweep` flag is always 1 (clockwise); `largeArc` when Δ > 180°.
 * A zero-or-negative sweep yields an empty path (callers render no arc).
 */
export function arcPath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  if (endDeg - startDeg <= 0) return "";
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

/** Unit interval clamp — display ratios never escape [0, 1]. */
export function clamp01(ratio: number): number {
  return Math.min(1, Math.max(0, ratio));
}

/** Shortest line segment across an arc at `ratio` of a sweep — tick marks. */
export function tickLine(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  angleDeg: number
): { from: Point; to: Point } {
  return {
    from: polarToCartesian(cx, cy, innerR, angleDeg),
    to: polarToCartesian(cx, cy, outerR, angleDeg),
  };
}
