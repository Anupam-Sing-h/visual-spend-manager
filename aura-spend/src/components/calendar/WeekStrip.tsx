"use client";

import { useMemo } from "react";
import { format, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, Leaf } from "lucide-react";
import { useLiveDailySpend, useLiveSettings, useLiveBudgetForMonth } from "@/services/storage/live";
import { useAppStore } from "@/stores/useAppStore";
import { isV2Theme } from "@/lib/theme-config";
import { useThemeStore } from "@/stores/useThemeStore";
import { addIsoDays, mondayOf } from "@/utils/weekDates";
import { daysInYearMonth } from "@/utils/projection";
import { cn } from "@/lib/cn";

const WEEKDAY_INITIALS = ["M", "T", "W", "T", "F", "S", "S"] as const;

/** Compact whole-currency badge (Intl-driven — never a manual symbol map). */
function compactBadge(
  cents: number,
  currencyCode: "USD" | "EUR" | "GBP" | "INR"
): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/**
 * Horizontal 7-day selector (PRD FR-WEEK-01..03 · stitch screen 2).
 *
 * Two-way sync: the strip renders the week containing `activeDate`, and a
 * tap writes straight back to it — so returning to month view lands on the
 * same day. Day-total badges come from the SAME live summary map the month
 * grid consumes; they can never disagree with it.
 */
export function WeekStrip({ todayIso }: { todayIso: string }) {
  const activeDate = useAppStore((s) => s.activeDate);
  const setActiveDate = useAppStore((s) => s.setActiveDate);
  const dailySpend = useLiveDailySpend(activeDate?.slice(0, 7) ?? "");
  const budget = useLiveBudgetForMonth(activeDate?.slice(0, 7) ?? "");
  const settings = useLiveSettings();
  const currencyCode = settings?.currencyCode ?? "USD";
  // P1-04 (v2 only): today is a filled accent disc behind the number.
  const v2 = isV2Theme(useThemeStore((s) => s.theme));

  const days = useMemo(() => {
    if (activeDate === null) return [];
    return Array.from({ length: 7 }, (_, index) =>
      addIsoDays(mondayOf(activeDate), index)
    );
  }, [activeDate]);

  const capCents = budget?.totalBudgetCapCents ?? null;

  const isCalmWeek = useMemo(() => {
    if (!activeDate || capCents === null || capCents <= 0 || days.length === 0) return false;
    const dim = daysInYearMonth(activeDate.slice(0, 7));
    const dailyCap = Math.round(capCents / dim);

    const elapsedDays = days.filter((d) => d <= todayIso);
    if (elapsedDays.length === 0) return false;

    const anyDayOver = elapsedDays.some((d) => (dailySpend?.[d] ?? 0) > dailyCap);
    if (anyDayOver) return false;

    const totalSpentThisWeek = elapsedDays.reduce(
      (sum, d) => sum + (dailySpend?.[d] ?? 0),
      0
    );
    return totalSpentThisWeek <= dailyCap * elapsedDays.length;
  }, [activeDate, capCents, days, todayIso, dailySpend]);

  if (activeDate === null) return null;

  const shiftWeek = (direction: 1 | -1) => {
    setActiveDate(addIsoDays(activeDate, direction * 7));
  };

  return (
    <div data-testid="week-strip">
      <div className="mb-stack-gap flex items-center justify-between">
        <button
          type="button"
          onClick={() => shiftWeek(-1)}
          aria-label="Previous week"
          data-testid="week-prev"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-text-secondary hover:bg-hairline hover:text-text-primary"
        >
          <ChevronLeft size={20} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <div className="flex flex-col items-center">
          <span className="text-label uppercase text-text-secondary" suppressHydrationWarning>
            {format(parseISO(days[0]), "MMM d")} – {format(parseISO(days[6]), "MMM d, yyyy")}
          </span>
          {isCalmWeek && (
            <span
              data-testid="calm-week-badge"
              className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent animate-in fade-in"
            >
              <Leaf size={11} strokeWidth={1.5} aria-hidden="true" />
              Calm Week — On Track
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => shiftWeek(1)}
          aria-label="Next week"
          data-testid="week-next"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-text-secondary hover:bg-hairline hover:text-text-primary"
        >
          <ChevronRight size={20} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Week days"
        className="grid grid-cols-7 gap-0.5"
      >
        {days.map((isoDate, index) => {
          const selected = isoDate === activeDate;
          const isToday = isoDate === todayIso;
          const total = dailySpend?.[isoDate];
          return (
            <button
              key={isoDate}
              type="button"
              role="tab"
              aria-selected={selected}
              data-testid="week-day"
              data-iso-date={isoDate}
              onClick={() => setActiveDate(isoDate)}
              className={cn(
                "flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5 transition-colors",
                selected
                  ? "border-accent bg-accent/10 text-text-primary"
                  : "border-hairline bg-card text-text-secondary hover:bg-hairline",
                isToday && !selected && !v2 && "ring-1 ring-accent"
              )}
            >
              <span className="text-[10px] font-semibold uppercase">
                {WEEKDAY_INITIALS[index]}
              </span>
              <span
                className={cn(
                  "tabular leading-none text-body",
                  v2 && isToday
                    ? "flex h-7 w-7 items-center justify-center rounded-full bg-accent font-semibold text-on-accent"
                    : isToday
                      ? "font-semibold text-accent"
                      : undefined
                )}
              >
                {Number(isoDate.slice(8, 10))}
              </span>
              <span
                className="max-w-full truncate text-[9px] leading-none tabular"
                data-testid="week-day-total"
              >
                {total === undefined || total === 0
                  ? "—"
                  : compactBadge(total, currencyCode)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
