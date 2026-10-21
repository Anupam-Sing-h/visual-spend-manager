import type { Cents } from "@/types/models";

/**
 * KPI math helpers (PRD FR-CAL-05 · S03-T04).
 *
 * All functions are pure, integer-cents end-to-end (I01), and timezone-naive
 * (string dates only). The Reports overview (Sprint 05) consumes the SAME
 * exports so calendar and report figures can never diverge.
 */

/**
 * Straight-line end-of-month projection: `spent ÷ daysElapsed × daysInMonth`,
 * computed as a single integer-rounded rational (`round(spent·dim/elapsed)`).
 *
 * Golden edges:
 * - daysElapsed ≤ 0 (future month) → 0 — nothing observed, nothing projected.
 * - daysElapsed == daysInMonth (last day / past month) → exactly `spent`.
 * - day 1 → the whole month scales from one day of data.
 */
export function projectEom(
  spentCents: Cents,
  daysElapsed: number,
  daysInMonth: number
): Cents {
  if (!Number.isInteger(daysElapsed) || !Number.isInteger(daysInMonth)) {
    throw new RangeError("day counts must be integers");
  }
  if (daysInMonth <= 0) {
    throw new RangeError("daysInMonth must be positive");
  }
  if (daysElapsed <= 0) return 0;
  if (daysElapsed >= daysInMonth) return spentCents;
  return Math.round((spentCents * daysInMonth) / daysElapsed);
}

/** Observed-day count for a month relative to today (string-date math only). */
export function daysElapsedFor(
  yearMonth: string,
  todayIso: string,
  daysInMonth: number
): number {
  if (yearMonth < todayIso.slice(0, 7)) return daysInMonth; // past month
  if (yearMonth > todayIso.slice(0, 7)) return 0; // future month
  return Number(todayIso.slice(8, 10)); // current month
}

export type KpiStatus = "ok" | "warn" | "limit" | "over";

/**
 * Budget-usage status ladder with EXACT boundaries (FR-CAL-05):
 *   usage < 75%        → 'ok'   (accent-free)
 *   75% ≤ usage < 100% → 'warn' (amber)
 *   usage = 100%       → 'limit' (coral)
 *   usage > 100%       → 'over' (coral)
 *
 * Cross-multiplied in integers — no float division ever touches the compare:
 * warn when used·100 ≥ 75·cap; only actual excess is over.
 */
export function kpiUsageStatus(usedCents: Cents, capCents: Cents | null): KpiStatus {
  if (capCents === null || capCents <= 0) return "ok";
  if (usedCents <= 0) return "ok";
  const scaled = usedCents * 100;
  if (usedCents > capCents) return "over";
  if (usedCents === capCents) return "limit";
  if (scaled >= capCents * 75) return "warn";
  return "ok";
}

export const KPI_STATUS_CLASS: Record<KpiStatus, string> = {
  ok: "text-text-primary",
  warn: "text-amber",
  limit: "text-coral",
  over: "text-coral",
};

/** Shift a YYYY-MM key by an integer month delta (clamping day-agnostic). */
export function shiftYearMonth(yearMonth: string, delta: number): string {
  const year = Number(yearMonth.slice(0, 4));
  const month = Number(yearMonth.slice(5, 7));
  const zeroBased = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = (zeroBased % 12) + 1;
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}`;
}

/** Integer day count of a YYYY-MM month (leap-aware, string math). */
export function daysInYearMonth(yearMonth: string): number {
  const year = Number(yearMonth.slice(0, 4));
  const month = Number(yearMonth.slice(5, 7));
  return new Date(year, month, 0).getDate();
}
