import type { BillDefinition, BillFrequency } from "@/types/models";
import { isRealCalendarDate } from "./validation";

/**
 * Recurring-bill projection engine (PRD FR-CAL-04 · FR-BILL-01..03 · S03-T13).
 *
 * Pure, TIMEZONE-NAIVE string-date math throughout: parts are parsed
 * numerically, arithmetic runs on Date.UTC fields, and results re-format
 * from those same UTC fields — no local-time parsing anywhere, so TZ drift
 * is impossible by construction.
 *
 * Month-end clamping rule (documented behavior, asserted): the ANCHOR is the
 * original day-of-month; each monthly step lands on min(anchorDay,
 * daysInTargetMonth). Jan 31 monthly → Feb 28 → Mar 31 (the anchor survives
 * clamped months). Yearly behaves identically across leap years: Feb 29
 * 2028 → Feb 28 2029 → Feb 29 2030.
 */

export const BILL_HORIZON_DAYS = 90;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseParts(isoDate: string): [number, number, number] {
  const match = DATE_PATTERN.exec(isoDate);
  if (!match || !isRealCalendarDate(isoDate)) {
    throw new RangeError(
      `date must be a real YYYY-MM-DD day, received '${isoDate}'`
    );
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function formatUtc(year: number, month: number, day: number): string {
  return (
    `${String(year).padStart(4, "0")}-` +
    `${String(month).padStart(2, "0")}-` +
    `${String(day).padStart(2, "0")}`
  );
}

function daysInMonthOf(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** n whole days after isoDate (UTC arithmetic only). */
export function shiftDays(isoDate: string, days: number): string {
  const [year, month, day] = parseParts(isoDate);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return formatUtc(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate()
  );
}

/** Whole-day difference b − a (both real YYYY-MM-DD strings). */
export function diffDays(a: string, b: string): number {
  const [ay, am, ad] = parseParts(a);
  const [by, bm, bd] = parseParts(b);
  return Math.round(
    (Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000
  );
}

/**
 * The occurrence strictly AFTER `isoDate`, honoring frequency semantics and
 * month-end clamping against the ORIGINAL anchor day.
 */
export function advanceOccurrence(
  isoDate: string,
  frequency: BillFrequency,
  anchorDay: number
): string {
  const [year, month, day] = parseParts(isoDate);

  if (frequency === "weekly") {
    return shiftDays(isoDate, 7);
  }

  if (frequency === "monthly") {
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const targetDay = Math.min(anchorDay, daysInMonthOf(nextYear, nextMonth));
    return formatUtc(nextYear, nextMonth, targetDay);
  }

  // yearly — anchor month/day, clamped for non-leap Februaries
  const nextYear = year + 1;
  const targetDay = Math.min(day, daysInMonthOf(nextYear, month));
  return formatUtc(nextYear, month, targetDay);
}

export interface ProjectedOccurrences {
  /** Occurrence dates within the window, ascending. */
  dates: string[];
}

/**
 * Project ONE bill's occurrences from its nextDueDate up to and including
 * `rangeEnd`. The 90-day visibility horizon must be enforced by the CALLER
 * via rangeEnd (min(rangeEnd, today+90)) — see projectBillDots.
 */
export function projectOccurrences(
  bill: Pick<BillDefinition, "frequency" | "nextDueDate">,
  rangeStart: string,
  rangeEnd: string
): ProjectedOccurrences {
  if (rangeStart > rangeEnd) return { dates: [] };

  const dates: string[] = [];
  let cursor = bill.nextDueDate;
  // The anchor is the ORIGINAL day-of-month; clamped months never erode it.
  const anchorDay = Number(bill.nextDueDate.slice(8, 10));
  // Hard iteration cap: even pathological ranges must terminate.
  let guard = 0;

  while (cursor <= rangeEnd && guard < 400) {
    if (cursor >= rangeStart) dates.push(cursor);
    cursor = advanceOccurrence(cursor, bill.frequency, anchorDay);
    guard++;
  }

  return { dates };
}

export interface BillDotCell {
  /** Up to MAX_VISIBLE_DOTS color tints (in due order). */
  colors: string[];
  /** Count beyond the visible dots, rendered as "+n". */
  overflow: number;
  /** True when this occurrence date is past today (unpaid). */
  hasOverdue: boolean;
}

const MAX_VISIBLE_DOTS = 3;

/**
 * Aggregate ACTIVE bills into per-cell dot payloads for a calendar window.
 * The returned shape matches `DayCellProps.billDots` structurally.
 *
 * - Dots: ≤3 visible tints per cell + overflow count (FR-CAL-04).
 * - Overdue: an active, unpaid bill whose nextDueDate is BEFORE today marks
 *   ITS due-date cell with the coral accent (FR-BILL-03) until Mark Paid
 *   or Skip advances it.
 * - Horizon: occurrences beyond today+90 days are never projected
 *   (strict ≤90-day visibility, boundary-tested).
 */
export function projectBillDots(
  bills: readonly BillDefinition[],
  rangeStart: string,
  rangeEnd: string,
  todayIso: string
): Map<string, BillDotCell> {
  const cells = new Map<string, BillDotCell>();
  const horizonEnd = shiftDays(todayIso, BILL_HORIZON_DAYS);
  const effectiveEnd = rangeEnd < horizonEnd ? rangeEnd : horizonEnd;

  for (const bill of bills) {
    if (!bill.isActive || bill.isDeleted) continue;
    if (bill.nextDueDate > effectiveEnd) continue;

    const { dates } = projectOccurrences(bill, rangeStart, effectiveEnd);

    for (const date of dates) {
      const cell = cells.get(date) ?? {
        colors: [],
        overflow: 0,
        hasOverdue: false,
      };
      if (cell.colors.length < MAX_VISIBLE_DOTS) {
        cell.colors.push(bill.colorHex);
      } else {
        cell.overflow += 1;
      }
      if (date < todayIso) cell.hasOverdue = true;
      cells.set(date, cell);
    }
  }

  return cells;
}
