"use client";

import { useMemo } from "react";
import { format, parseISO } from "date-fns";
import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";import {
  useLiveBudgetForMonth,
  useLiveDailySpend,
  useLiveSettings,
  useLiveTransactionsByMonth,
} from "@/services/storage/live";
import { useCategoryForest } from "@/hooks/useCategoryTree";
import { useRollingNumber } from "@/hooks/useRollingNumber";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { MetricCard } from "./MetricCard";
import { GaugeArc } from "@/components/charts/GaugeArc";
import { useAppStore } from "@/stores/useAppStore";
import { currentIsoDate } from "@/hooks/useCalendarMatrix";
import { cn } from "@/lib/cn";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import { Money } from "@/components/common/Money";
import {
  daysElapsedFor,
  daysInYearMonth,
  KPI_STATUS_CLASS,
  kpiUsageStatus,
  projectEom,
  type KpiStatus,
} from "@/utils/projection";
import {
  computeDailyBurnCents,
  computeMonthCashflow,
  computePeakDay,
  formatBpAsPercent,
  rankTreeCategories,
} from "@/utils/reportAggregates";

/**
 * Overview sub-tab (S05-T02 · PRD FR-RPT-01 · stitch e0944ac7…).
 *
 * Every figure is derived through utils/reportAggregates + utils/projection
 * from the SAME live hooks the calendar uses — calendar ↔ reports figures
 * reconcile by construction (S04 report promise). Negative-net months
 * render with coral accents and explicit signs; empty months render calm
 * empty states (FR-X-02).
 */

/** Pace-verdict pill for the projection card (RC6-05c). Flat tints only. */
const PACE_PILL: Record<KpiStatus, { label: string; className: string }> = {
  ok: { label: "On track", className: "bg-mint/15 text-mint" },
  warn: { label: "Nearing budget", className: "bg-amber/15 text-amber" },
  limit: { label: "Projected at limit", className: "bg-coral/15 text-coral" },
  over: { label: "Projected over", className: "bg-coral/15 text-coral" },
};
export function OverviewSection() {
  const activeMonth = useAppStore((s) => s.activeMonth);
  const setReportsTab = useAppStore((s) => s.setReportsTab);

  const monthTransactions = useLiveTransactionsByMonth(activeMonth ?? "");
  const dailySpend = useLiveDailySpend(activeMonth ?? "");
  const budget = useLiveBudgetForMonth(activeMonth ?? "");
  const settings = useLiveSettings();
  const forest = useCategoryForest(activeMonth ?? undefined);

  const currency = (settings?.currencyCode ?? "USD") as SupportedCurrency;

  const [cashflow, topCategories, peakDay, dailyBurn] = useMemo(() => {
    if (!monthTransactions || !forest) return [null, null, null, null];
    const cashflow = computeMonthCashflow(monthTransactions);
    const top = rankTreeCategories(forest.roots, cashflow.expenseTotalCents, 3);
    const peak = computePeakDay(dailySpend ?? {});
    const daysInMonth = activeMonth === null ? 0 : daysInYearMonth(activeMonth);
    const elapsed =
      activeMonth === null ? 0 : daysElapsedFor(activeMonth, currentIsoDate(), daysInMonth);
    return [
      cashflow,
      top,
      peak,
      computeDailyBurnCents(cashflow.expenseTotalCents, elapsed),
    ] as const;
  }, [monthTransactions, forest, dailySpend, activeMonth]);

  // Shared S03-T04 projection semantics — same helper the calendar KPI uses.
  // Computed BEFORE the loading early-return: the P2-05 rolling-number
  // hooks below must run unconditionally (hooks-before-return). While
  // loading the targets fall back to 0; the values are identical to the
  // post-guard computation once data lands.
  const daysInMonthPre = activeMonth === null ? 0 : daysInYearMonth(activeMonth);
  const elapsedPre =
    activeMonth === null
      ? 0
      : daysElapsedFor(activeMonth, currentIsoDate(), daysInMonthPre);
  const capCents =
    budget && budget.totalBudgetCapCents > 0 ? budget.totalBudgetCapCents : null;
  const projectedEom =
    cashflow === null || activeMonth === null
      ? 0
      : projectEom(cashflow.expenseTotalCents, elapsedPre, daysInMonthPre);
  const gaugeRatio = capCents === null ? 0 : projectedEom / capCents;
  const projectedStatus = kpiUsageStatus(projectedEom, capCents);

  // P2-05: the gauge stays a static paint — only its number rolls (integer
  // cents, mount-exact, instant under reduced motion via the shared hook).
  // Screen readers get final values only: Money carries srCents={final} and
  // the gauge aria-label stays on the true figures (KpiCard pattern).
  const rolledProjected = useRollingNumber(projectedEom);
  const rolledGaugePct = useRollingNumber(Math.round(gaugeRatio * 100));

  if (cashflow === null || topCategories === null || activeMonth === null) {
    return (
      <div
        role="status"
        aria-label="Loading overview"
        aria-busy="true"
        data-testid="overview-loading"
        className="h-64 animate-pulse rounded-card border border-hairline bg-card"
      />
    );
  }

  const { incomeTotalCents, expenseTotalCents, netCents, netSavingsRateBp } =
    cashflow;

  // Outflow share of inflow for the hero's dual-segment bar (integer bp).
  const outflowShareBp =
    incomeTotalCents > 0
      ? Math.min(
          10_000,
          Math.round((expenseTotalCents * 10_000) / incomeTotalCents)
        )
      : expenseTotalCents > 0
        ? 10_000
        : 0;

  const netClass =
    netCents > 0 ? "text-mint" : netCents < 0 ? "text-coral" : "text-text-primary";

  const daysInMonth = daysInYearMonth(activeMonth);
  const elapsed = daysElapsedFor(activeMonth, currentIsoDate(), daysInMonth);
  const effectiveDailyCapCents =
    budget?.dailyBurnCapCents ??
    (budget && budget.totalBudgetCapCents > 0
      ? Math.round(budget.totalBudgetCapCents / daysInMonth)
      : null);
  const burnStatus = kpiUsageStatus(dailyBurn, effectiveDailyCapCents);

  // Pace verdict (RC6-05c): remaining days include today (same convention
  // as the calendar KPI's daily allowance); all integer math.
  const remainingDays = Math.max(1, daysInMonth - elapsed + 1);
  const allowedDailyCents =
    capCents === null
      ? null
      : Math.max(0, Math.round((capCents - expenseTotalCents) / remainingDays));
  const overPerDayCents =
    allowedDailyCents === null
      ? 0
      : Math.max(0, dailyBurn - allowedDailyCents);

  const peakTxCount =
    peakDay === null
      ? 0
      : (monthTransactions ?? []).filter(
          (tx) => !tx.isDeleted && tx.type === "expense" && tx.date === peakDay.isoDate
        ).length;

  return (
    <div data-testid="overview-section" className="flex flex-col gap-stack-gap">
      {/* Hero — net cashflow (FR-RPT-01) */}
      <section
        aria-label="Net cashflow"
        data-testid="overview-hero"
        className="rounded-hero border border-hairline bg-card p-card-padding"
      >
        <h3 className="text-label uppercase text-text-secondary">Net Savings</h3>
        <p
          data-testid="overview-net-rate"
          className={cn(
            "mt-1 flex items-center gap-1.5 text-headline tabular",
            netClass
          )}
        >
          {netSavingsRateBp === null ? (
            "—"
          ) : (
            <>
              {netSavingsRateBp < 0 ? (
                <TrendingDown size={20} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <TrendingUp size={20} strokeWidth={1.5} aria-hidden="true" />
              )}
              {formatBpAsPercent(netSavingsRateBp)}
            </>
          )}
        </p>
        <dl className="mt-stack-gap flex items-end justify-between gap-4">
          <div>
            <dt className="text-label uppercase text-text-secondary">Inflow</dt>
            <dd data-testid="overview-inflow" className="text-currency tabular text-mint">
              <Money cents={incomeTotalCents} currency={currency} precision="auto" />
            </dd>
          </div>
          <div className="text-right">
            <dt className="text-label uppercase text-text-secondary">Outflow</dt>
            <dd data-testid="overview-outflow" className="text-currency tabular text-text-primary">
              <Money cents={expenseTotalCents} currency={currency} precision="auto" />
            </dd>
          </div>
        </dl>
        <div
          role="img"
          aria-label={`Outflow is ${formatBpAsPercent(outflowShareBp)} of inflow`}
          className="mt-stack-gap flex h-2 overflow-hidden rounded-full bg-hairline"
          data-testid="overview-flow-bar"
        >
          <div
            className="chart-fill-x h-full bg-mint/80"
            style={{ width: `${(10_000 - outflowShareBp) / 100}%` }}
          />
          <div
            className="chart-fill-x h-full bg-coral/70"
            style={{
              width: `${outflowShareBp / 100}%`,
              transformOrigin: "right",
            }}
          />
        </div>
        <p className="mt-1 text-body tabular text-text-primary" data-testid="overview-net">
          Net <Money cents={netCents} currency={currency} precision="auto" />
        </p>
      </section>

      {/* KPI pair */}
      <div className="flex gap-stack-gap">
        <MetricCard
          testId="overview-burn"
          label="Daily Avg Burn"
          value={<><Money cents={dailyBurn} currency={currency} precision="auto" />/day</>}
          valueClass={KPI_STATUS_CLASS[burnStatus]}
          detail={
            effectiveDailyCapCents === null
              ? "No monthly budget set"
              : <>{formatBpAsPercent(
                  Math.round((dailyBurn * 10_000) / effectiveDailyCapCents)
                )} of <Money cents={effectiveDailyCapCents} currency={currency} precision="auto" /> cap</>
          }
        />
        <MetricCard
          testId="overview-peak"
          label="Highest Spend Day"
          value={peakDay === null ? <Money cents={0} currency={currency} precision="auto" /> : <Money cents={peakDay.cents} currency={currency} precision="auto" />}
          valueClass={peakDay === null ? undefined : "text-coral"}
          detail={
            peakDay === null
              ? "No expenses logged"
              : `${format(parseISO(peakDay.isoDate), "MMM d")} · ${peakTxCount} tx`
          }
        />
      </div>

      {/* Burn-rate projection (FR-RPT-01 · S05-T03 · RC6-05c redesign):
          verdict pill + hero figure + gauge + daily-pace strip. */}
      <section
        aria-label="Burn rate projection"
        data-testid="overview-gauge"
        className="rounded-card border border-hairline bg-card p-card-padding"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-label uppercase text-text-secondary">
            Projected End of Month
          </h3>
          {capCents !== null && (
            <span
              data-testid="overview-pace-pill"
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                PACE_PILL[projectedStatus].className
              )}
            >
              {PACE_PILL[projectedStatus].label}
            </span>
          )}
        </div>
        {capCents === null ? (
          <p className="mt-stack-gap text-body text-text-secondary">
            Set a monthly budget to see your burn-rate projection.
          </p>
        ) : (
          <>
            <p
              data-testid="overview-projected"
              className={cn(
                "mt-2 text-currency tabular",
                KPI_STATUS_CLASS[projectedStatus]
              )}
            >
              <Money cents={rolledProjected} currency={currency} precision="auto" srCents={projectedEom} />
            </p>
            <p className="mt-1 text-body tabular text-text-secondary">
              {Math.round(gaugeRatio * 100)}% of <Money cents={capCents} currency={currency} precision="auto" />{" "}
              cap
            </p>
            <div className="mt-stack-gap">
              <GaugeArc
                ratio={gaugeRatio}
                label={`${rolledGaugePct}%`}
                sublabel={`${formatCents(projectedEom, currency)} projected`}
                ariaLabel={`Projected end-of-month burn ${formatCents(
                  projectedEom,
                  currency
                )} vs ${formatCents(capCents, currency)} cap`}
                monthLabel={activeMonth}
                projectedCents={projectedEom}
                capCents={capCents}
                currency={currency}
              />
            </div>
            <div
              data-testid="overview-pace-strip"
              className="mt-stack-gap flex items-center justify-between rounded-xl bg-hairline/60 px-3 py-2 text-[12px]"
            >
              <span className="text-text-secondary">
                {remainingDays}d left in{" "}
                {format(parseISO(`${activeMonth}-01`), "MMM")}
              </span>
              <span
                className={cn(
                  "font-semibold tabular",
                  projectedStatus === "over"
                    ? "text-coral"
                    : "text-text-primary"
                )}
              >
                {projectedStatus === "over"
                  ? <>over by <Money cents={overPerDayCents} currency={currency} precision="auto" />/day</>
                  : <><Money cents={allowedDailyCents ?? 0} currency={currency} precision="auto" />/day to finish in cap</>}
              </span>
            </div>
            <p className="mt-2 text-center text-[12px] text-text-secondary">
              Ticks mark 75% · 100% of cap
            </p>
          </>
        )}
      </section>

      {/* Top-3 category preview */}
      <section
        aria-label="Top spending categories"
        data-testid="overview-top3"
        className="rounded-card border border-hairline bg-card p-card-padding"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-title text-text-primary">Top Categories</h3>
          <button
            type="button"
            data-testid="overview-see-all"
            onClick={() => setReportsTab("categories")}
            className="flex min-h-11 items-center gap-1 text-body text-accent"
          >
            See All
            <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        {topCategories.length === 0 ? (
          <p className="mt-stack-gap text-body text-text-secondary" data-testid="overview-top3-empty">
            No expenses this month yet — log one to see your top categories.
          </p>
        ) : (
          <ol className="mt-stack-gap flex flex-col">
            {topCategories.map((entry, index) => (
              <li
                key={entry.categoryId}
                data-testid="overview-top3-row"
                className="flex items-center gap-3 border-t border-hairline py-2 first:border-t-0 first:pt-0 last:pb-0"
              >
                <span className="w-4 text-body tabular text-text-secondary">
                  {index + 1}.
                </span>
                <CategoryIconBadge icon={entry.icon} colorHex={entry.colorHex} />
                <span className="min-w-0 flex-1 truncate text-body text-text-primary">
                  {entry.name}
                </span>
                <span className="text-body tabular text-text-secondary" data-testid="overview-top3-share">
                  {entry.shareBp === null ? "—" : formatBpAsPercent(entry.shareBp)}
                </span>
                <span className="shrink-0 text-right text-body tabular text-text-primary">
                  <Money cents={entry.totalCents} currency={currency} precision="auto" />
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
