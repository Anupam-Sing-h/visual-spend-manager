"use client";

import { useMemo } from "react";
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
import { buildCumulativeSeries } from "@/utils/reportAggregates";
import { CumulativeLine } from "@/components/charts/CumulativeLine";

/**
 * Trends sub-tab — cumulative pace vs budget ceiling plus velocity
 * (S05-T06/T07 · PRD FR-RPT-03a/b · stitch 2390ae6d…).
 *
 * T06 delivers the cumulative polyline; T07 adds the weekday/weekend
 * velocity bars beneath it. Until T07 the velocity slot is a stub.
 */
export function TrendsSection() {
  const activeMonth = useAppStore((s) => s.activeMonth);
  const dailySpend = useLiveDailySpend(activeMonth ?? "");
  const budget = useLiveBudgetForMonth(activeMonth ?? "");
  const settings = useLiveSettings();

  const currency = (settings?.currencyCode ?? "USD") as never;

  const derived = useMemo(() => {
    if (!dailySpend || activeMonth === null) return null;
    const series = buildCumulativeSeries(dailySpend, activeMonth);
    const expenseTotal = Object.values(dailySpend).reduce((a, b) => a + b, 0);
    const daysInMonth = daysInYearMonth(activeMonth);
    const elapsed = daysElapsedFor(activeMonth, currentIsoDate(), daysInMonth);
    const projected = projectEom(expenseTotal, elapsed, daysInMonth);
    const cap = budget?.totalBudgetCapCents ?? null;
    return { series, cap, projected };
  }, [dailySpend, activeMonth, budget]);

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

  const { series, cap, projected } = derived;

  return (
    <div data-testid="trends-section" className="flex flex-col gap-stack-gap">
      <section
        aria-label="Daily pace"
        data-testid="trends-cumulative-card"
        className="rounded-card border border-hairline bg-card p-card-padding"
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
          />
        </div>
      </section>
      <section
        aria-label="Spending velocity"
        data-testid="trends-velocity-placeholder"
        className="rounded-card border border-hairline bg-card p-card-padding text-body text-text-secondary"
      >
        Weekday/weekend velocity bars land with S05-T07.
      </section>
    </div>
  );
}
