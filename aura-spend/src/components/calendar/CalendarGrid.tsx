"use client";

import { useCallback, useMemo } from "react";
import { getDaysInMonth } from "date-fns";
import { buildCalendarMatrix, currentIsoDate } from "@/hooks/useCalendarMatrix";
import {
  useLiveActiveBills,
  useLiveBudgetForMonth,
  useLiveDailySpend,
  useLiveSettings,
} from "@/services/storage/live";
import { formatCents, formatDayTotal } from "@/utils/money";
import {
  buildHeatBands,
  effectiveDailyCapCents,
  HEAT_BAND_CLASS,
} from "@/utils/heatBands";
import { projectBillDots, shiftDays } from "@/utils/billProjection";
import { useAppStore } from "@/stores/useAppStore";
import { DayCell } from "./DayCell";

const WEEKDAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"] as const;

interface CalendarGridProps {
  yearMonth: string;
  /** Test/dev clock override; production captures the real today once. */
  todayIso?: string;
}

/**
 * Monday-start month matrix (PRD FR-CAL-01/02 · stitch screen 1).
 *
 * Data flows exclusively through the live seam (I10/I11): the matrix is a
 * render-stable memo and daily totals arrive as one map per month — so a
 * transaction write repaints exactly the affected cells without rebuilding
 * the grid identity. All figures are integer-cent derived (I01) rendered
 * through Intl with tabular numerals (I16).
 */
export function CalendarGrid({ yearMonth, todayIso }: CalendarGridProps) {
  const matrix = useMemo(
    () => buildCalendarMatrix(yearMonth, todayIso ?? currentIsoDate()),
    [yearMonth, todayIso]
  );

  const dailySpend = useLiveDailySpend(yearMonth);
  const budget = useLiveBudgetForMonth(yearMonth);
  const settings = useLiveSettings();
  const openDayDetail = useAppStore((s) => s.openDayDetail);
  // P1-04: the selected day carries a hairline ring (DayCell `selected`).
  const activeDate = useAppStore((s) => s.activeDate);
  // P1-05 log→land: the stamped date's cell plays the receive pulse.
  const lastLoggedAt = useAppStore((s) => s.lastLoggedAt);

  /**
   * Band resolution is memoized per (month data, cap) — recomputed once per
   * dataset change, never per cell render (S03-T03 verification #4).
   */
  const dailyCap = useMemo(
    () =>
      effectiveDailyCapCents(
        {
          dailyBurnCapCents: budget?.dailyBurnCapCents,
          totalBudgetCapCents: budget?.totalBudgetCapCents,
        },
        getDaysInMonth(new Date(Number(yearMonth.slice(0, 4)), Number(yearMonth.slice(5, 7)) - 1, 1))
      ),
    [budget, yearMonth]
  );

  const heatBands = useMemo(
    () => buildHeatBands(dailySpend ?? {}, dailyCap),
    [dailySpend, dailyCap]
  );

  // Bill commitment dots (FR-CAL-04 · S03-T13): memoized per (bills, month).
  const activeBills = useLiveActiveBills();
  const billDotCells = useMemo(() => {
    if (activeBills === undefined) return undefined;
    return projectBillDots(
      activeBills,
      `${yearMonth}-01`,
      shiftDays(`${yearMonth}-01`, 40), // covers any 31-day month window
      todayIso ?? currentIsoDate()
    );
  }, [activeBills, yearMonth, todayIso]);

  const handleSelect = useCallback(
    (isoDate: string) => {
      openDayDetail(isoDate);
    },
    [openDayDetail]
  );

  return (
    <section
      aria-label={`Calendar for ${yearMonth}`}
      data-testid="calendar-grid"
      className="rounded-card border border-hairline bg-card p-3"
    >
      <div className="mb-2 grid grid-cols-7 gap-1" aria-hidden="true">
        {WEEKDAY_LABELS.map((label, index) => (
          <div
            key={index}
            className="text-center text-label font-semibold uppercase text-text-secondary"
          >
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {matrix.flatMap((week, row) =>
          week.map((cell, col) => {
            const total = dailySpend?.[cell.isoDate];
            return (
              <DayCell
                key={cell.isoDate}
                isoDate={cell.isoDate}
                dayNumber={Number(cell.isoDate.slice(8, 10))}
                inMonth={cell.inMonth}
                isToday={cell.isToday}
                selected={cell.isoDate === activeDate}
                receiveKey={
                  lastLoggedAt !== null && lastLoggedAt.date === cell.isoDate
                    ? lastLoggedAt.at
                    : null
                }
                bloomRow={row}
                bloomCol={col}
                totalLabel={
                  total === undefined || total === 0
                    ? null
                    : formatDayTotal(total, settings?.currencyCode ?? "USD")
                }
                totalExactLabel={
                  total === undefined || total === 0
                    ? undefined
                    : formatCents(total, settings?.currencyCode ?? "USD")
                }
                heatClassName={
                  cell.inMonth && total !== undefined && total > 0
                    ? HEAT_BAND_CLASS[heatBands[cell.isoDate] ?? "neutral"]
                    : "heat-neutral"
                }
                billDots={billDotCells?.get(cell.isoDate)}
                onSelect={handleSelect}
              />
            );
          })
        )}
      </div>
    </section>
  );
}
