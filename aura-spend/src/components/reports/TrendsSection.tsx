"use client";

import { useCallback, useMemo, useState } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import {
  useLiveBudgetForMonth,
  useLiveDailySpend,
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

/**
 * Trends sub-tab — 3-card structure matching reference UI:
 * Card 1: Spending Velocity (Weekday vs Weekend)
 * Card 2: Daily Pace (7-day activity bar chart + Cumulative pace trend)
 * Card 3: Month over Month (Category velocity & transaction volume)
 */
export function TrendsSection() {
  const activeMonth = useAppStore((s) => s.activeMonth);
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

    // Build last 7 days points for DailyBarChart
    const allDays = Object.keys(dailySpend).sort();
    const recent7Days = allDays.slice(-7);
    const sevenDayPoints: DailyBarPoint[] = recent7Days.map((iso) => {
      const [y, m, d] = iso.split("-").map(Number);
      const dateObj = new Date(Date.UTC(y!, m! - 1, d));
      const dayInitial = DAY_INITIALS[dateObj.getUTCDay()] ?? "D";
      return {
        dayLabel: dayInitial,
        dateLabel: `${m}/${d}`,
        isoDate: iso,
        cents: dailySpend[iso] ?? 0,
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
  }, [dailySpend, activeMonth, budget]);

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

  return (
    <div data-testid="trends-section" className="flex flex-col gap-stack-gap max-w-full overflow-hidden">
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
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-title text-text-primary">Daily Pace</h3>
            <p className="text-body text-text-secondary">
              {paceViewMode === "bars" ? "Last 7 days" : "Cumulative spend vs budget ceiling"}
            </p>
          </div>
          <div className="flex rounded-full border border-hairline bg-canvas/80 p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setPaceViewMode("bars")}
              className={cn(
                "rounded-full px-2.5 py-1 transition-colors",
                paceViewMode === "bars" ? "bg-card text-text-primary shadow-sm" : "text-text-secondary"
              )}
            >
              7 Days
            </button>
            <button
              type="button"
              onClick={() => setPaceViewMode("cumulative")}
              className={cn(
                "rounded-full px-2.5 py-1 transition-colors",
                paceViewMode === "cumulative" ? "bg-card text-text-primary shadow-sm" : "text-text-secondary"
              )}
            >
              Month
            </button>
          </div>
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
