import { useMemo, useState } from "react";
import { addDays, format, getDaysInMonth } from "date-fns";

/**
 * Calendar matrix generator (PRD FR-CAL-01 · TECH §3.3 — date-fns v4).
 *
 * Monday-start 7-column grids with leading/trailing context days for any
 * month/year (leap years included). Pure builder exported for golden tests;
 * the hook wraps it in a render-stable memo so 31-cell grids never rebuild
 * between renders of the same month.
 */

export interface CalendarCell {
  /** Timezone-naive ISO date, YYYY-MM-DD. */
  isoDate: string;
  /** False for leading/trailing context days from adjacent months. */
  inMonth: boolean;
  /** True when this cell is the injected/actual today. */
  isToday: boolean;
}

export type CalendarMatrix = CalendarCell[][];

const YEAR_MONTH_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/**
 * Build a Monday-start month matrix.
 *
 * @param yearMonth month key, YYYY-MM
 * @param todayIso  injected today (YYYY-MM-DD) — keeps tests time-independent
 * @returns weeks × 7 cells; row count is always ceil-to-week (4–6)
 */
export function buildCalendarMatrix(
  yearMonth: string,
  todayIso: string
): CalendarMatrix {
  if (!YEAR_MONTH_PATTERN.test(yearMonth)) {
    throw new RangeError(`yearMonth must match YYYY-MM, received '${yearMonth}'`);
  }

  const year = Number(yearMonth.slice(0, 4));
  const month = Number(yearMonth.slice(5, 7));
  const monthStart = new Date(year, month - 1, 1);

  // Monday-start offset regardless of locale
  const leading = (monthStart.getDay() + 6) % 7;
  const daysInMonth = getDaysInMonth(monthStart);
  const totalCells = Math.ceil((leading + daysInMonth) / 7) * 7;
  const weeks = totalCells / 7;

  const gridStart = addDays(monthStart, -leading);

  const matrix: CalendarMatrix = [];
  for (let week = 0; week < weeks; week++) {
    const row: CalendarCell[] = [];
    for (let day = 0; day < 7; day++) {
      const cellDate = addDays(gridStart, week * 7 + day);
      const isoDate = format(cellDate, "yyyy-MM-dd");
      row.push({
        isoDate,
        inMonth: isoDate.startsWith(yearMonth),
        isToday: isoDate === todayIso,
      });
    }
    matrix.push(row);
  }
  return matrix;
}

/** Injected-clock seam so grids/sheets stay time-deterministic in tests. */
export function currentIsoDate(): string {
  return format(new Date(), "yyyy-MM-dd");
}

/**
 * React seam: memoized matrix keyed by month (+captured today). Same inputs
 * guarantee the SAME array reference across renders — the render-perf
 * contract for 31-cell grids.
 */
export function useCalendarMatrix(yearMonth: string): CalendarMatrix {
  const [today] = useState(currentIsoDate);
  return useMemo(
    () => buildCalendarMatrix(yearMonth, today),
    [yearMonth, today]
  );
}
