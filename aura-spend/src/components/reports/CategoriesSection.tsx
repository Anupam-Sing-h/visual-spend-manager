"use client";

import { useMemo } from "react";
import {
  useLiveSettings,
  useLiveTransactionsByMonth,
} from "@/services/storage/live";
import { useCategoryForest } from "@/hooks/useCategoryTree";
import { useAppStore } from "@/stores/useAppStore";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import {
  computeMonthCashflow,
  rankTreeCategories,
} from "@/utils/reportAggregates";
import { DonutChart, type DonutSegment } from "@/components/charts/DonutChart";
import { RankedCategoryList } from "./RankedCategoryList";

/**
 * Categories sub-tab — interactive donut ⇄ legend ⇄ ranked list tri-sync
 * (S05-T04 · FR-RPT-02 display half · stitch da1c6014…).
 *
 * Source: the shared forest rollups (S04-T01) plus the cashflow cashflow
 * derivation — both integer-cents — so donut shares reconcile to the ledger
 * and overview by construction. Selection is the store's
 * `reportsSegmentId` (one id across all three surfaces).
 */
export function CategoriesSection() {
  const activeMonth = useAppStore((s) => s.activeMonth);
  const activeSegmentId = useAppStore((s) => s.reportsSegmentId);
  const setActiveSegment = useAppStore((s) => s.setReportsSegment);

  const monthTransactions = useLiveTransactionsByMonth(activeMonth ?? "");
  const settings = useLiveSettings();
  const forest = useCategoryForest(activeMonth ?? undefined);

  const currency = (settings?.currencyCode ?? "USD") as SupportedCurrency;

  const derived = useMemo(() => {
    if (!monthTransactions || !forest) return null;
    const cashflow = computeMonthCashflow(monthTransactions);
    const ranked = rankTreeCategories(
      forest.roots,
      cashflow.expenseTotalCents,
      forest.roots.length
    ).filter((r) => r.totalCents > 0);
    const segments: DonutSegment[] = ranked.map((r) => ({
      id: r.categoryId,
      name: r.name,
      cents: r.totalCents,
      colorHex: r.colorHex,
    }));
    return { cashflow, ranked, segments };
  }, [monthTransactions, forest]);

  if (derived === null || activeMonth === null) {
    return (
      <div
        role="status"
        aria-label="Loading categories"
        aria-busy="true"
        data-testid="categories-loading"
        className="h-64 animate-pulse rounded-card border border-hairline bg-card"
      />
    );
  }

  const { cashflow, ranked, segments } = derived;

  return (
    <div data-testid="categories-section" className="flex flex-col gap-stack-gap">
      <section
        aria-label="Spending distribution"
        data-testid="categories-donut-card"
        className="rounded-card border border-hairline bg-card p-card-padding"
      >
        <DonutChart
          segments={segments}
          totalCents={cashflow.expenseTotalCents}
          activeId={activeSegmentId}
          onSelect={setActiveSegment}
          centerLabel={formatCents(cashflow.expenseTotalCents, currency)}
          centerSublabel="Total Outflow"
          ariaLabel={`Spending distribution for ${activeMonth}: ${segments
            .map((s) => `${s.name} ${((s.cents / (cashflow.expenseTotalCents || 1)) * 100).toFixed(1)}%`)
            .join(", ")}`}
        />
        {segments.length > 0 ? (
          <div
            role="list"
            aria-label="Category legend"
            data-testid="donut-legend"
            className="mt-stack-gap flex flex-wrap gap-2"
          >
            {ranked.map((row) => {
              const isActive = activeSegmentId === row.categoryId;
              return (
                <button
                  key={row.categoryId}
                  type="button"
                  role="listitem"
                  aria-current={isActive ? "true" : undefined}
                  data-testid={`donut-legend-${row.categoryId}`}
                  data-active={isActive ? "true" : "false"}
                  onClick={() =>
                    setActiveSegment(isActive ? null : row.categoryId)
                  }
                  className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-body ${
                    isActive
                      ? "border-accent bg-accent text-white"
                      : "border-hairline bg-card text-text-secondary"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: row.colorHex }}
                  />
                  {row.name} {row.shareBp === null ? "—" : `${(row.shareBp / 100).toFixed(1)}%`}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      <section
        aria-label="Categories ranked by spend"
        data-testid="categories-ranked-card"
        className="rounded-card border border-hairline bg-card p-card-padding"
      >
        <RankedCategoryList
          rows={ranked.map((r) => ({
            id: r.categoryId,
            name: r.name,
            icon: r.icon,
            colorHex: r.colorHex,
            cents: r.totalCents,
            shareBp: r.shareBp,
          }))}
          currency={currency}
          activeId={activeSegmentId}
          onSelect={setActiveSegment}
        />
      </section>
    </div>
  );
}
