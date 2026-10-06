"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Lightbulb, TrendingDown, TrendingUp } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import {
  useLiveBudgetForMonth,
  useLiveDailySpend,
  useLiveDailySpendForMonths,
  useLiveSettings,
  useLiveTransactionsByMonth,
} from "@/services/storage/live";
import { useCategoryForest } from "@/hooks/useCategoryTree";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { useAppStore } from "@/stores/useAppStore";
import { currentIsoDate } from "@/hooks/useCalendarMatrix";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import {
  daysElapsedFor,
  daysInYearMonth,
  projectEom,
  shiftYearMonth,
} from "@/utils/projection";
import { addIsoDays, weekDatesFor } from "@/utils/weekDates";
import {
  buildCumulativeSeries,
  computePeakDays,
  computeVelocityBuckets,
} from "@/utils/reportAggregates";
import { CumulativeLine } from "@/components/charts/CumulativeLine";
import { DailyBarChart, type DailyBarPoint } from "@/components/charts/DailyBarChart";
import { VelocityBars, type VelocityBucketId } from "@/components/charts/VelocityBars";
import { PeakDaysList } from "@/components/charts/PeakDaysList";
import { formatMonthLabel } from "./ReportsHome";
import { cn } from "@/lib/cn";

const DAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

export function formatWeekRange(dates: string[]): string {
  if (!dates.length) return "";
  const start = dates[0]!;
  const end = dates[dates.length - 1]!;
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const startMonthName = new Date(Date.UTC(sy!, sm! - 1, sd)).toLocaleString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
  const endMonthName = new Date(Date.UTC(ey!, em! - 1, ed)).toLocaleString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
  if (sm === em && sy === ey) {
    return `${startMonthName} ${sd} – ${ed}, ${sy}`;
  }
  if (sy === ey) {
    return `${startMonthName} ${sd} – ${endMonthName} ${ed}, ${sy}`;
  }
  return `${startMonthName} ${sd}, ${sy} – ${endMonthName} ${ed}, ${ey}`;
}

/**
 * Trends sub-tab — 3-card structure matching reference UI:
 * Card 1: Spending Velocity (Weekday vs Weekend)
 * Card 2: Daily Pace (7-day activity bar chart + Cumulative pace trend)
 * Card 3: Month over Month (Category velocity & transaction volume)
 */
export function TrendsSection() {
  const activeMonth = useAppStore((s) => s.activeMonth);
  const setActiveMonth = useAppStore((s) => s.setActiveMonth);
  const reduceMotion = useReducedMotion();
  const dailySpend = useLiveDailySpend(activeMonth ?? "");
  const budget = useLiveBudgetForMonth(activeMonth ?? "");
  const settings = useLiveSettings();
  const forest = useCategoryForest(activeMonth ?? undefined);

  const prevMonth = activeMonth ? shiftYearMonth(activeMonth, -1) : "";
  const currentMonthTransactions = useLiveTransactionsByMonth(activeMonth ?? "");
  const prevMonthTransactions = useLiveTransactionsByMonth(prevMonth);

  const currency = (settings?.currencyCode ?? "USD") as SupportedCurrency;

  const [activeBucket, setActiveBucket] = useState<VelocityBucketId | null>(null);
  const [activePeakDate, setActivePeakDate] = useState<string | null>(null);
  const [paceViewMode, setPaceViewMode] = useState<"bars" | "cumulative">("bars");
  const [selectedWeekAnchor, setSelectedWeekAnchor] = useState<string>(() => currentIsoDate());

  const weekDates = useMemo(() => weekDatesFor(selectedWeekAnchor), [selectedWeekAnchor]);
  const weekMonths = useMemo(
    () => Array.from(new Set(weekDates.map((d) => d.slice(0, 7)))),
    [weekDates]
  );
  const weekSpend = useLiveDailySpendForMonths(weekMonths);

  const handlePrevWeek = useCallback(() => {
    setSelectedWeekAnchor((prev) => {
      const next = addIsoDays(prev, -7);
      const nextMonth = next.slice(0, 7);
      if (nextMonth !== useAppStore.getState().activeMonth) {
        useAppStore.getState().setActiveMonth(nextMonth);
      }
      return next;
    });
  }, []);

  const handleNextWeek = useCallback(() => {
    setSelectedWeekAnchor((prev) => {
      const next = addIsoDays(prev, 7);
      const nextMonth = next.slice(0, 7);
      if (nextMonth !== useAppStore.getState().activeMonth) {
        useAppStore.getState().setActiveMonth(nextMonth);
      }
      return next;
    });
  }, []);

  // Synchronize week anchor when activeMonth changes from header or month navigator
  useEffect(() => {
    if (!activeMonth) return;
    const currentAnchorMonth = selectedWeekAnchor.slice(0, 7);
    if (currentAnchorMonth !== activeMonth && !weekMonths.includes(activeMonth)) {
      const today = currentIsoDate();
      if (today.slice(0, 7) === activeMonth) {
        setSelectedWeekAnchor(today);
      } else {
        setSelectedWeekAnchor(`${activeMonth}-01`);
      }
    }
  }, [activeMonth, weekMonths, selectedWeekAnchor]);

  const derived = useMemo(() => {
    if (!dailySpend || activeMonth === null) return null;
    const series = buildCumulativeSeries(dailySpend, activeMonth);
    const expenseTotal = Object.values(dailySpend).reduce((a, b) => a + b, 0);
    const daysInMonth = daysInYearMonth(activeMonth);
    const elapsed = daysElapsedFor(activeMonth, currentIsoDate(), daysInMonth);
    const projected = projectEom(expenseTotal, elapsed, daysInMonth);
    const cap = budget?.totalBudgetCapCents ?? null;
    const buckets = computeVelocityBuckets(dailySpend, activeMonth);
    const peakDays = computePeakDays(dailySpend, 5);

    // Build 7-day points for the selected week (reactive to weekSpend)
    const sevenDayPoints: DailyBarPoint[] = weekDates.map((iso) => {
      const [y, m, d] = iso.split("-").map(Number);
      const dateObj = new Date(Date.UTC(y!, m! - 1, d));
      const dayInitial = DAY_INITIALS[dateObj.getUTCDay()] ?? "D";
      const cents = weekSpend ? (weekSpend[iso] ?? 0) : (dailySpend?.[iso] ?? 0);
      return {
        dayLabel: dayInitial,
        dateLabel: `${m}/${d}`,
        isoDate: iso,
        cents,
      };
    });
    const avg7DayCents =
      sevenDayPoints.length > 0
        ? Math.round(
            sevenDayPoints.reduce((acc, p) => acc + p.cents, 0) /
              sevenDayPoints.length
          )
        : 0;

    return { series, cap, projected, buckets, peakDays, sevenDayPoints, avg7DayCents };
  }, [dailySpend, activeMonth, budget, weekDates, weekSpend]);

  // Month over Month category velocity
  const momCategories = useMemo(() => {
    if (!forest || !currentMonthTransactions || !activeMonth) return [];

    const prevTotals = new Map<string, number>();
    (prevMonthTransactions ?? []).forEach((tx) => {
      if (!tx.isDeleted && tx.type === "expense") {
        prevTotals.set(
          tx.categoryId,
          (prevTotals.get(tx.categoryId) ?? 0) + tx.amountCents
        );
      }
    });

    const rows = forest.roots
      .map((root) => {
        const curCents = root.totalMonthlySpentCents;
        const txCount = (currentMonthTransactions ?? []).filter(
          (tx) => !tx.isDeleted && tx.type === "expense" && (tx.categoryId === root.id || root.children.some((c) => c.id === tx.categoryId))
        ).length;

        let prevCents = prevTotals.get(root.id) ?? 0;
        root.children.forEach((child) => {
          prevCents += prevTotals.get(child.id) ?? 0;
        });

        let deltaPercent: number | null = null;
        if (prevCents > 0) {
          deltaPercent = Math.round(((curCents - prevCents) / prevCents) * 100);
        } else if (curCents > 0) {
          deltaPercent = 100;
        }

        return {
          id: root.id,
          name: root.name,
          icon: root.icon,
          colorHex: root.colorHex,
          curCents,
          txCount,
          deltaPercent,
        };
      })
      .filter((r) => r.curCents > 0 || r.txCount > 0)
      .sort((a, b) => b.curCents - a.curCents);

    return rows;
  }, [forest, currentMonthTransactions, prevMonthTransactions, activeMonth]);

  const handleBucketSelect = useCallback(
    (bucket: VelocityBucketId | null) => {
      setActiveBucket(bucket);
      if (bucket === null) return;
      if (!derived) return;
      const match = derived.peakDays.find((d) => {
        const [y, m, day] = d.isoDate.split("-").map(Number);
        const dow = new Date(Date.UTC(y!, m! - 1, day)).getUTCDay();
        const isWeekend = dow === 0 || dow === 6;
        return (bucket === "weekend" && isWeekend) || (bucket === "weekday" && !isWeekend);
      });
      if (match) setActivePeakDate(match.isoDate);
    },
    [derived]
  );

  const handlePeakSelect = useCallback((isoDate: string | null) => {
    setActivePeakDate(isoDate);
    if (isoDate === null) {
      setActiveBucket(null);
      return;
    }
    const [y, m, day] = isoDate.split("-").map(Number);
    const dow = new Date(Date.UTC(y!, m! - 1, day)).getUTCDay();
    const isWeekend = dow === 0 || dow === 6;
    setActiveBucket(isWeekend ? "weekend" : "weekday");
  }, []);

  if (derived === null || activeMonth === null) {
    return (
      <div
        role="status"
        aria-label="Loading trends"
        aria-busy="true"
        data-testid="trends-loading"
        className="h-64 animate-pulse rounded-card border border-hairline bg-card"
      />
    );
  }

  const { series, cap, projected, buckets, peakDays, sevenDayPoints, avg7DayCents } = derived;

  let velocityInsight: string | null = null;
  const { weekdayAvgCents, weekendAvgCents } = buckets;
  if (weekdayAvgCents > 0 || weekendAvgCents > 0) {
    if (weekendAvgCents > weekdayAvgCents && weekdayAvgCents > 0) {
      const diffPct = Math.round(((weekendAvgCents - weekdayAvgCents) / weekdayAvgCents) * 100);
      velocityInsight = `Weekend spending averages ${diffPct}% higher than weekdays (${formatCents(weekendAvgCents, currency)} vs ${formatCents(weekdayAvgCents, currency)})`;
    } else if (weekdayAvgCents > weekendAvgCents && weekendAvgCents > 0) {
      const diffPct = Math.round(((weekdayAvgCents - weekendAvgCents) / weekendAvgCents) * 100);
      velocityInsight = `Weekday spending averages ${diffPct}% higher than weekends (${formatCents(weekdayAvgCents, currency)} vs ${formatCents(weekendAvgCents, currency)})`;
    } else {
      velocityInsight = `Spending is evenly balanced between weekdays and weekends (${formatCents(weekdayAvgCents, currency)}/day)`;
    }
  }

  return (
    <div data-testid="trends-section" className="flex flex-col gap-stack-gap max-w-full overflow-hidden">
      {velocityInsight && (
        <aside
          aria-label="Financial takeaway"
          data-testid="trends-insight-banner"
          className="flex items-center gap-2 rounded-card border border-accent/25 bg-accent/5 p-3 text-body text-text-primary"
        >
          <Lightbulb size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0 text-accent" />
          <span className="text-[13px] font-medium leading-snug">
            {velocityInsight}
          </span>
        </aside>
      )}

      {/* Card 1: Spending Velocity */}
      <section
        aria-label="Spending velocity"
        data-testid="trends-velocity-card"
        className="rounded-card border border-hairline bg-card p-card-padding max-w-full overflow-hidden"
      >
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-title text-text-primary">Spending Velocity</h3>
            <p className="text-body text-text-secondary">
              Weekday vs Weekend averages
            </p>
          </div>
        </div>

        <div className="mt-stack-gap">
          <VelocityBars
            weekdayAvgCents={buckets.weekdayAvgCents}
            weekendAvgCents={buckets.weekendAvgCents}
            activeBucket={activeBucket}
            onSelect={handleBucketSelect}
            currency={currency}
            monthLabel={activeMonth}
            peakDays={peakDays}
          />
        </div>

        <div className="mt-stack-gap border-t border-hairline pt-4">
          <h4 className="mb-2 text-label uppercase tracking-wider text-text-secondary">
            Peak Spending Days
          </h4>
          <PeakDaysList
            days={peakDays}
            activeDate={activePeakDate}
            onSelect={handlePeakSelect}
            currency={currency}
          />
        </div>
      </section>

      {/* Card 2: Daily Pace */}
      <section
        aria-label="Daily pace"
        data-testid="trends-cumulative-card"
        className="rounded-card border border-hairline bg-card p-card-padding max-w-full overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-title text-text-primary">Daily Pace</h3>
            <p className="text-body text-text-secondary min-h-[20px]">
              {paceViewMode === "bars" ? "Weekly activity & daily averages" : "Cumulative spend vs budget ceiling"}
            </p>
          </div>
          <div
            role="tablist"
            aria-label="Daily pace view"
            className="relative flex shrink-0 items-center overflow-hidden rounded-full border border-hairline bg-card p-1 text-label font-medium shadow-sm"
          >
            <button
              type="button"
              role="tab"
              aria-selected={paceViewMode === "bars"}
              onClick={() => setPaceViewMode("bars")}
              data-testid="pace-mode-7days"
              className={cn(
                "relative z-10 flex h-7 min-w-[62px] shrink-0 items-center justify-center rounded-full px-2.5 text-center text-[12px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent",
                paceViewMode === "bars"
                  ? "text-on-accent font-semibold"
                  : "text-text-secondary hover:text-text-primary"
              )}
            >
              {paceViewMode === "bars" && (
                <motion.span
                  layoutId="pace-mode-segment-pill"
                  className="absolute inset-0 rounded-full bg-accent shadow-sm"
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 350, damping: 28 }
                  }
                />
              )}
              <span className="relative z-10">7 Days</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={paceViewMode === "cumulative"}
              onClick={() => setPaceViewMode("cumulative")}
              data-testid="pace-mode-month"
              className={cn(
                "relative z-10 flex h-7 min-w-[62px] shrink-0 items-center justify-center rounded-full px-2.5 text-center text-[12px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent",
                paceViewMode === "cumulative"
                  ? "text-on-accent font-semibold"
                  : "text-text-secondary hover:text-text-primary"
              )}
            >
              {paceViewMode === "cumulative" && (
                <motion.span
                  layoutId="pace-mode-segment-pill"
                  className="absolute inset-0 rounded-full bg-accent shadow-sm"
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 350, damping: 28 }
                  }
                />
              )}
              <span className="relative z-10">Month</span>
            </button>
          </div>
        </div>

        {/* Date Navigator Strip (Week switcher or Month switcher) */}
        <div className="mt-3 flex items-center justify-between rounded-lg border border-hairline bg-card/60 px-2 py-1 text-body">
          {paceViewMode === "bars" ? (
            <>
              <button
                type="button"
                onClick={handlePrevWeek}
                aria-label="Previous week"
                data-testid="pace-prev-week"
                className="flex h-7 w-7 items-center justify-center rounded-full text-text-secondary hover:bg-card hover:text-text-primary active:scale-95 transition-all"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="font-medium text-text-primary text-[12px] sm:text-[13px] select-none">
                {formatWeekRange(weekDates)}
              </span>
              <button
                type="button"
                onClick={handleNextWeek}
                aria-label="Next week"
                data-testid="pace-next-week"
                className="flex h-7 w-7 items-center justify-center rounded-full text-text-secondary hover:bg-card hover:text-text-primary active:scale-95 transition-all"
              >
                <ChevronRight size={16} />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => activeMonth && setActiveMonth(shiftYearMonth(activeMonth, -1))}
                aria-label="Previous month"
                data-testid="pace-prev-month"
                className="flex h-7 w-7 items-center justify-center rounded-full text-text-secondary hover:bg-card hover:text-text-primary active:scale-95 transition-all"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="font-medium text-text-primary text-[12px] sm:text-[13px] select-none">
                {activeMonth ? formatMonthLabel(activeMonth) : ""}
              </span>
              <button
                type="button"
                onClick={() => activeMonth && setActiveMonth(shiftYearMonth(activeMonth, 1))}
                aria-label="Next month"
                data-testid="pace-next-month"
                className="flex h-7 w-7 items-center justify-center rounded-full text-text-secondary hover:bg-card hover:text-text-primary active:scale-95 transition-all"
              >
                <ChevronRight size={16} />
              </button>
            </>
          )}
        </div>

        <div className="mt-stack-gap">
          {paceViewMode === "bars" && sevenDayPoints.length > 0 ? (
            <DailyBarChart
              points={sevenDayPoints}
              avgCents={avg7DayCents}
              currency={currency}
              ariaLabel={`Last 7 days spend for ${activeMonth}`}
            />
          ) : (
            <CumulativeLine
              series={series}
              capCents={cap}
              showProjection={cap !== null}
              projectedCents={projected}
              ariaLabel={`Cumulative spend for ${activeMonth}`}
              currency={currency}
              monthLabel={activeMonth}
            />
          )}
        </div>
      </section>

      {/* Card 3: Month over Month */}
      {momCategories.length > 0 && (
        <section
          aria-label="Month over month category trends"
          data-testid="trends-mom-card"
          className="rounded-card border border-hairline bg-card p-card-padding max-w-full overflow-hidden"
        >
          <h3 className="text-title text-text-primary">Month over Month</h3>
          <p className="text-body text-text-secondary">
            Compared to {prevMonth ? formatMonthLabel(prevMonth) : "previous month"}
          </p>

          <div className="mt-stack-gap flex flex-col divide-y divide-hairline">
            {momCategories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CategoryIconBadge
                    icon={cat.icon}
                    colorHex={cat.colorHex}
                    size={36}
                  />
                  <div className="min-w-0">
                    <p className="text-body font-medium text-text-primary truncate">
                      {cat.name}
                    </p>
                    <p className="text-label uppercase tracking-wider text-text-secondary">
                      {cat.txCount} {cat.txCount === 1 ? "TRANSACTION" : "TRANSACTIONS"}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-body font-semibold tabular text-text-primary">
                    {formatCents(cat.curCents, currency)}
                  </p>
                  {cat.deltaPercent !== null ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold tabular",
                        cat.deltaPercent > 0
                          ? "bg-[var(--tint-coral-bg)] text-[var(--tint-coral-fg)]"
                          : "bg-[var(--tint-mint-bg)] text-[var(--tint-mint-fg)]"
                      )}
                    >
                      {cat.deltaPercent > 0 ? (
                        <TrendingUp size={12} strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <TrendingDown size={12} strokeWidth={2} aria-hidden="true" />
                      )}
                      {cat.deltaPercent > 0 ? `+${cat.deltaPercent}%` : `${cat.deltaPercent}%`}
                    </span>
                  ) : (
                    <span className="text-[11px] text-text-secondary">—</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
