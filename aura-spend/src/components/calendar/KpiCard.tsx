"use client";

import { useMemo } from "react";
import {
  useLiveBudgetForMonth,
  useLiveDailySpend,
  useLiveSettings,
} from "@/services/storage/live";
import { formatCents } from "@/utils/money";
import {
  daysElapsedFor,
  daysInYearMonth,
  KPI_STATUS_CLASS,
  kpiUsageStatus,
  projectEom,
} from "@/utils/projection";
import { cn } from "@/lib/cn";

interface KpiCardProps {
  yearMonth: string;
  todayIso: string;
}

/**
 * Month-at-a-glance KPI card (PRD FR-CAL-05 · stitch weekly-budget card
 * promoted to the month scope): Spent MTD · Remaining · Projected EOM.
 *
 * Status ladder (exact boundaries proven in projection.test.ts):
 * usage <75% ok · ≥75% amber · ≥100% coral. Flat material only (I18);
 * figures are integer-cent derived with tabular numerals (I01/I16).
 * The SAME selectors feed Sprint-05's overview so the two views can never
 * disagree on "Spent".
 */
export function KpiCard({ yearMonth, todayIso }: KpiCardProps) {
  const dailySpend = useLiveDailySpend(yearMonth);
  const budget = useLiveBudgetForMonth(yearMonth);
  const settings = useLiveSettings();

  const currency = settings?.currencyCode ?? "USD";

  const spentCents = useMemo(() => {
    if (!dailySpend) return null;
    let sum = 0;
    for (const key of Object.keys(dailySpend)) sum += dailySpend[key] as number;
    return sum;
  }, [dailySpend]);

  const capCents = budget ? budget.totalBudgetCapCents : null;

  const projectedCents = useMemo(() => {
    if (spentCents === null) return null;
    const dim = daysInYearMonth(yearMonth);
    const elapsed = daysElapsedFor(yearMonth, todayIso, dim);
    return projectEom(spentCents, elapsed, dim);
  }, [spentCents, yearMonth, todayIso]);

  const spentStatus =
    spentCents === null ? "ok" : kpiUsageStatus(spentCents, capCents);
  const projectedStatus =
    projectedCents === null ? "ok" : kpiUsageStatus(projectedCents, capCents);

  const remainingDays = useMemo(() => {
    const dim = daysInYearMonth(yearMonth);
    const elapsed = daysElapsedFor(yearMonth, todayIso, dim);
    return Math.max(1, dim - elapsed + 1);
  }, [yearMonth, todayIso]);

  const dailyAllowanceCents = useMemo(() => {
    if (capCents === null || spentCents === null) return null;
    const remaining = capCents - spentCents;
    if (remaining <= 0) return 0;
    return Math.round(remaining / remainingDays);
  }, [capCents, spentCents, remainingDays]);

  const usedPercent =
    spentCents !== null && capCents !== null && capCents > 0 && spentCents > 0
      ? Math.min(100, Math.round((spentCents / capCents) * 100))
      : null;

  return (
    <section
      aria-label="Month budget summary"
      data-testid="kpi-card"
      className="rounded-hero border border-hairline bg-card p-card-padding"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-label uppercase text-text-secondary">Spent</span>
        <span
          className={cn("text-currency tabular currency-sensitive", KPI_STATUS_CLASS[spentStatus])}
          data-status={spentCents === null ? undefined : spentStatus}
        >
          {spentCents === null ? "—" : formatCents(spentCents, currency)}
        </span>
      </div>

      {/* Usage bar — flat tint fill; budget-health scale only (§3.1). */}
      <div className="mt-stack-gap h-2 overflow-hidden rounded-full bg-hairline">
        {usedPercent !== null && (
          <div
            role="progressbar"
            aria-label="Monthly budget used"
            aria-valuenow={usedPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            data-testid="kpi-progress"
            className={cn(
              "h-full rounded-full transition-[width]",
              spentStatus === "over"
                ? "bg-coral/70"
                : spentStatus === "warn"
                  ? "bg-amber/80"
                  : "bg-mint/90"
            )}
            style={{ width: `${Math.max(2, usedPercent)}%` }}
          />
        )}
      </div>

      <dl className="mt-stack-gap grid grid-cols-2 gap-stack-gap">
        <div>
          <dt className="text-label uppercase text-text-secondary">Remaining</dt>
          <dd
            className={cn(
              "mt-1 text-title tabular currency-sensitive",
              KPI_STATUS_CLASS[spentStatus]
            )}
          >
            {capCents === null || spentCents === null
              ? "—"
              : formatCents(capCents - spentCents, currency)}
          </dd>
        </div>
        <div className="text-right">
          <dt className="text-label uppercase text-text-secondary">
            Projected EOM
          </dt>
          <dd
            className={cn(
              "mt-1 text-title tabular currency-sensitive",
              KPI_STATUS_CLASS[projectedStatus]
            )}
            data-projected-status={projectedCents === null ? undefined : projectedStatus}
          >
            {projectedCents === null
              ? "—"
              : formatCents(projectedCents, currency)}
          </dd>
        </div>
      </dl>

      {dailyAllowanceCents !== null && (
        <div
          data-testid="kpi-daily-allowance"
          className="mt-stack-gap flex items-center justify-between rounded-xl bg-hairline/60 px-3 py-2 text-[12px]"
        >
          <span className="text-text-secondary">
            Daily Allowance ({remainingDays}d left)
          </span>
          <span
            className={cn(
              "font-semibold tabular currency-sensitive",
              spentStatus === "over" ? "text-coral" : "text-text-primary"
            )}
          >
            {formatCents(dailyAllowanceCents, currency)}/day
          </span>
        </div>
      )}

      <p className="mt-stack-gap text-right text-label text-text-secondary">
        {usedPercent === null ? (
          "No monthly budget set"
        ) : (
          <>
            {usedPercent}% of budget used
          </>
        )}
      </p>
    </section>
  );
}
