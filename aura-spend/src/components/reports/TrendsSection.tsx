"use client";

import { useCallback, useMemo, useState } from "react";
import {
  useLiveBudgetForMonth,
  useLiveDailySpend,
  useLiveSettings,
} from "@/services/storage/live";
import { useAppStore } from "@/stores/useAppStore";
import { currentIsoDate } from "@/hooks/useCalendarMatrix";
import {
  daysElapsedFor,
  daysInYearMonth,
  projectEom,
} from "@/utils/projection";
import {
  buildCumulativeSeries,
  computePeakDays,
  computeVelocityBuckets,
} from "@/utils/reportAggregates";
import { CumulativeLine } from "@/components/charts/CumulativeLine";
import { VelocityBars, type VelocityBucketId } from "@/components/charts/VelocityBars";
import { PeakDaysList } from "@/components/charts/PeakDaysList";

/**
 * Trends sub-tab — cumulative pace vs budget ceiling plus velocity
 * (S05-T06/T07 · PRD FR-RPT-03a/b · stitch 2390ae6d…).
 */
export function TrendsSection() {
  const activeMonth = useAppStore((s) => s.activeMonth);
  const dailySpend = useLiveDailySpend(activeMonth ?? "");
  const budget = useLiveBudgetForMonth(activeMonth ?? "");
  const settings = useLiveSettings();

  const currency = (settings?.currencyCode ?? "USD") as never;

  const [activeBucket, setActiveBucket] = useState<VelocityBucketId | null>(null);
  const [activePeakDate, setActivePeakDate] = useState<string | null>(null);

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
    return { series, cap, projected, buckets, peakDays };
  }, [dailySpend, activeMonth, budget]);

  const handleBucketSelect = useCallback(
    (bucket: VelocityBucketId | null) => {
      setActiveBucket(bucket);
      if (bucket === null) return;
      if (!derived) return;
      // Highlight the first peak day that falls in the selected bucket.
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

  const { series, cap, projected, buckets, peakDays } = derived;

  return (
    <div data-testid="trends-section" className="flex flex-col gap-stack-gap max-w-full overflow-hidden">
      <section
        aria-label="Daily pace"
        data-testid="trends-cumulative-card"
        className="rounded-card border border-hairline bg-card p-card-padding max-w-full overflow-hidden"
      >
        <h3 className="text-title text-text-primary">Daily Pace</h3>
        <p className="text-body text-text-secondary">
          Cumulative spend vs budget ceiling
        </p>
        <div className="mt-stack-gap">
          <CumulativeLine
            series={series}
            capCents={cap}
            showProjection={cap !== null}
            projectedCents={projected}
            ariaLabel={`Cumulative spend for ${activeMonth}`}
            currency={currency}
            monthLabel={activeMonth}
          />
        </div>
      </section>

      <section
        aria-label="Spending velocity"
        data-testid="trends-velocity-card"
        className="rounded-card border border-hairline bg-card p-card-padding max-w-full overflow-hidden"
      >
        <h3 className="text-title text-text-primary">Weekday vs Weekend</h3>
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
    </div>
  );
}
