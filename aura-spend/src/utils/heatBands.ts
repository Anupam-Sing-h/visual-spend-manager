import type { Cents } from "@/types/models";

/**
 * Velocity heatmap engine (PRD FR-CAL-03 · S03-T03).
 *
 * Bands map spend against the effective daily cap D:
 *
 *   D = dailyBurnCapCents ?? floor(totalBudgetCapCents / daysInMonth)
 *
 *   spent = 0        -> 'neutral'
 *   0 < spent ≤ ⌊D/4⌋   -> 'tint-1'   (≤ 25% of D)
 *       spent ≤ ⌊D/2⌋   -> 'tint-2'   (≤ 50% of D)
 *       spent ≤ D       -> 'tint-3'   (≤ 100% of D)
 *       spent > D       -> 'over'     (coral)
 *
 * INTEGER EXACTNESS (I01): all inputs are integer cents. Floor thresholds
 * are classification-exact for integer spend — for a non-integral threshold
 * t, `spent ≤ t ⟺ spent ≤ ⌊t⌋` holds whenever `spent` is an integer, so the
 * off-by-one boundary table (0 / exactly-25% / 25%+1¢ / …) is provable.
 * No float ever crosses this module's API.
 *
 * Cap fallback (unit-proven): when only a monthly budget exists, D is the
 * FLOOR of the division — e.g., $750 across 31 days → 2419¢/day.
 * No budget configured (or a non-positive one): every cell stays neutral —
 * an uncalibrated grid must not scream coral at its owner.
 */

export type HeatBand = "neutral" | "tint-1" | "tint-2" | "tint-3" | "over";

/** CSS class per band; token values resolve through [data-theme] vars. */
export const HEAT_BAND_CLASS: Record<HeatBand, string> = {
  neutral: "heat-neutral",
  "tint-1": "heat-band-1",
  "tint-2": "heat-band-2",
  "tint-3": "heat-band-3",
  over: "heat-over",
};

export interface HeatCapSource {
  dailyBurnCapCents?: Cents;
  totalBudgetCapCents?: Cents;
}

/**
 * Effective daily cap in integer cents (PRD FR-CAL-03 formula).
 * Returns null when no calibration exists (→ permanently neutral bands).
 */
export function effectiveDailyCapCents(
  source: HeatCapSource | null | undefined,
  daysInMonth: number
): Cents | null {
  if (!Number.isInteger(daysInMonth) || daysInMonth <= 0) return null;
  const daily = source?.dailyBurnCapCents;
  if (daily !== undefined) {
    return Number.isInteger(daily) && daily > 0 ? daily : null;
  }
  const monthly = source?.totalBudgetCapCents;
  if (monthly === undefined || !Number.isInteger(monthly) || monthly <= 0) {
    return null;
  }
  return Math.floor(monthly / daysInMonth);
}

export function resolveHeatBand(
  spentCents: Cents,
  capCents: Cents | null
): HeatBand {
  if (capCents === null || capCents <= 0) return "neutral";
  if (!Number.isInteger(spentCents) || spentCents <= 0) return "neutral";

  const quarter = Math.floor(capCents / 4);
  const half = Math.floor(capCents / 2);

  if (spentCents <= quarter) return "tint-1";
  if (spentCents <= half) return "tint-2";
  if (spentCents <= capCents) return "tint-3";
  return "over";
}

/** CSS class lookup — the only string the DayCell consumes. */
export function heatBandClass(spentCents: Cents, capCents: Cents | null): string {
  return HEAT_BAND_CLASS[resolveHeatBand(spentCents, capCents)];
}

/**
 * Whole-month band map (S03-T03 verification: memoize per dataset).
 * Computed ONCE per (dailySpend, cap) change by the caller's useMemo —
 * never inside a cell render.
 */
export function buildHeatBands(
  dailySpend: Record<string, Cents>,
  capCents: Cents | null
): Record<string, HeatBand> {
  const bands: Record<string, HeatBand> = {};
  for (const date of Object.keys(dailySpend)) {
    bands[date] = resolveHeatBand(dailySpend[date] as Cents, capCents);
  }
  return bands;
}
