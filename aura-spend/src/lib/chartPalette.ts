/**
 * Data-viz palette (PREMIUM_UX_ROADMAP §5.5, P1-03): 8 categorical hues at
 * equal OKLCH lightness (L = 0.62 for all eight; chroma 0.12, teal 0.105
 * to stay in sRGB gamut), so no hue dominates the donut. Values live as
 * `--viz-1 … --viz-8` CSS vars in the four v2 theme blocks (P3-boosted via
 * `@media (color-gamut: p3)`); this module maps rank → var reference.
 *
 * Freeze rule: legacy themes have no `--viz-*` vars, so charts there keep
 * their exact current rendering (category hexes, `bg-blue-500`/`bg-amber-500`).
 */

/** sRGB fallbacks of the eight hues (mirror the `--viz-*` vars). */
export const VIZ_HEXES = [
  "#c46761", // H 25 — terracotta
  "#ba7331", // H 60 — amber
  "#97871d", // H 100 — olive
  "#549957", // H 145 — green
  "#0e9a94", // H 190 — teal (C 0.105 for gamut)
  "#1292c0", // H 230 — blue
  "#727fce", // H 275 — periwinkle
  "#a66db3", // H 320 — purple
] as const;

/** Rank (0-based, biggest segment first) → CSS var reference. */
export function vizVarForRank(rank: number): string {
  const n = ((rank % VIZ_HEXES.length) + VIZ_HEXES.length) % VIZ_HEXES.length;
  return `var(--viz-${n + 1})`;
}

/** Opacity for non-selected segments while one is selected (§5.5). */
export const VIZ_DIMMED_OPACITY = 0.45;
