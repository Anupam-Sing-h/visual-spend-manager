"use client";

import { useMemo } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useLiveSettings,
  useLiveTransactionsByMonth,
} from "@/services/storage/live";
import { useCategoryForest } from "@/hooks/useCategoryTree";
import { useAppStore } from "@/stores/useAppStore";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import { Money } from "@/components/common/Money";
import {
  computeMonthCashflow,
  rankTreeCategories,
} from "@/utils/reportAggregates";
import { DonutChart, type DonutSegment } from "@/components/charts/DonutChart";
import { RankedCategoryList } from "./RankedCategoryList";
import { collectSubtreeIds } from "@/utils/categoryTree";
import { cn } from "@/lib/cn";
import { isV2Theme } from "@/lib/theme-config";
import { useThemeStore } from "@/stores/useThemeStore";

/**
 * Categories sub-tab — interactive donut ⇄ legend ⇄ ranked list tri-sync
 * plus sub-category drill-down and ledger deep-link (S05-T04/T05 ·
 * PRD FR-RPT-02 · stitch da1c6014…).
 *
 * Deep-link contract (S05-T05 → S05-T09): this panel produces a
 * `{ categoryId subtree }` filter by calling
 * `useAppStore.setSubtreeFilter(categoryId)` and routing to `/ledger`.
 * The ledger page consumes `subtreeFilterId` and expands it to the full
 * subtree via `collectSubtreeIds` (same helper used here to count the
 * button label), so report selection and manual chip selection are proven
 * identical (T05/T09 parity tests).
 */
export function CategoriesSection() {
  const activeMonth = useAppStore((s) => s.activeMonth);
  const activeSegmentId = useAppStore((s) => s.reportsSegmentId);
  const setActiveSegment = useAppStore((s) => s.setReportsSegment);
  const setSubtreeFilter = useAppStore((s) => s.setSubtreeFilter);
  // #42 a11y sweep: v2 palettes drop the 90% dim on the legend share —
  // porcelain secondary at 90% over the chip misses AA. Legacy keeps it.
  const v2 = isV2Theme(useThemeStore((s) => s.theme));
  // Next's App Router throws outside its provider (e.g., jsdom unit tests that
  // render this section through ReportsHome without a router mock). The
  // fallback keeps those tests green; real navigation still uses the router.
  let router: ReturnType<typeof useRouter>;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    router = useRouter();
  } catch {
    router = { push: () => undefined } as unknown as ReturnType<typeof useRouter>;
  }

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

  // Hooks below must stay unconditional (before any early return) — Rules of Hooks.
  const drilledItem =
    activeSegmentId !== null ? (forest?.byId.get(activeSegmentId) ?? null) : null;

  // Sub-category breakdown for the drilled parent (S05-T05).
  const drillRows = useMemo(() => {
    if (!drilledItem) return null;
    const children = drilledItem.children;
    const parentTotal = drilledItem.totalMonthlySpentCents;
    const rows = children.map((child) => ({
      id: child.id,
      name: child.name,
      icon: child.icon,
      colorHex: child.colorHex,
      cents: child.totalMonthlySpentCents,
      shareBp:
        parentTotal > 0
          ? Math.round((child.totalMonthlySpentCents * 10_000) / parentTotal)
          : null,
    }));
    const childrenSum = children.reduce(
      (sum, c) => sum + c.totalMonthlySpentCents,
      0
    );
    const directCents = parentTotal - childrenSum;
    if (directCents > 0) {
      rows.push({
        id: `${drilledItem.id}::direct`,
        name: `${drilledItem.name} (direct)`,
        icon: drilledItem.icon,
        colorHex: drilledItem.colorHex,
        cents: directCents,
        shareBp: Math.round((directCents * 10_000) / parentTotal),
      });
    }
    rows.sort(
      (a, b) => b.cents - a.cents || a.name.localeCompare(b.name)
    );
    return rows;
  }, [drilledItem]);

  const drillSubtreeCount = useMemo(() => {
    if (!drilledItem || !monthTransactions) return 0;
    const subtreeIds = collectSubtreeIds(drilledItem);
    subtreeIds.add(drilledItem.id);
    return monthTransactions.filter(
      (tx) => !tx.isDeleted && subtreeIds.has(tx.categoryId)
    ).length;
  }, [drilledItem, monthTransactions]);

  const handleViewLedger = () => {
    if (!drilledItem) return;
    setSubtreeFilter(drilledItem.id);
    router.push("/ledger");
  };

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
  const isDrilled =
    drilledItem !== null && drilledItem.children.length > 0;

  return (
    <div data-testid="categories-section" className="flex flex-col gap-stack-gap max-w-full overflow-hidden">
      <section
        aria-label="Spending distribution"
        data-testid="categories-donut-card"
        className="rounded-card border border-hairline bg-card p-card-padding max-w-full overflow-hidden"
      >
        {(() => {
          const activeSeg = segments.find((s) => s.id === activeSegmentId);
          const activeSharePct =
            activeSeg === undefined
              ? null
              : ((activeSeg.cents / (cashflow.expenseTotalCents || 1)) * 100).toFixed(1);
          const dynamicCenterLabel = activeSeg
            ? formatCents(activeSeg.cents, currency)
            : formatCents(cashflow.expenseTotalCents, currency);
          // Hole-safe: the donut hole only ever holds two short numbers
          // (amount + share). The name lives in the HTML caption below,
          // where it truncates gracefully instead of bleeding under the
          // ring — long names like "Housing & Utilities" overlapped the
          // arcs at 9px SVG type.
          const dynamicCenterSublabel =
            activeSharePct === null ? "Total Outflow" : `${activeSharePct}%`;
          return (
            <DonutChart
              segments={segments}
              totalCents={cashflow.expenseTotalCents}
              activeId={activeSegmentId}
              onSelect={setActiveSegment}
              centerLabel={dynamicCenterLabel}
              centerSublabel={dynamicCenterSublabel}
              ariaLabel={`Spending distribution for ${activeMonth}: ${segments
                .map((s) => `${s.name} ${((s.cents / (cashflow.expenseTotalCents || 1)) * 100).toFixed(1)}%`)
                .join(", ")}`}
              monthLabel={activeMonth}
              currency={currency}
            />
          );
        })()}
        {activeSegmentId !== null &&
          (() => {
            const activeSeg = segments.find((s) => s.id === activeSegmentId);
            if (!activeSeg) return null;
            return (
              <p
                data-testid="donut-active-caption"
                aria-live="polite"
                className="mt-3 flex min-w-0 items-center justify-center gap-2 text-body text-text-primary"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: activeSeg.colorHex }}
                />
                <span className="min-w-0 truncate font-medium">
                  {activeSeg.name}
                </span>
              </p>
            );
          })()}
        {segments.length > 0 ? (
          <ul
            aria-label="Category legend"
            data-testid="donut-legend"
            className="mt-4 grid grid-cols-2 gap-2"
          >
            {ranked.map((row) => {
              const isActive = activeSegmentId === row.categoryId;
              return (
                <li key={row.categoryId} className="min-w-0">
                  <button
                    type="button"
                    aria-pressed={isActive}
                    data-testid={`donut-legend-${row.categoryId}`}
                    data-active={isActive ? "true" : "false"}
                    onClick={() =>
                      setActiveSegment(isActive ? null : row.categoryId)
                    }
                    className={`flex w-full min-h-11 items-center justify-between gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all ${
                      isActive
                        ? "border-accent bg-accent text-on-accent shadow-sm ring-1 ring-accent"
                        : "border-hairline bg-card/60 text-text-secondary hover:text-text-primary hover:border-hairline/80"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: row.colorHex }}
                      />
                      <span className="truncate">{row.name}</span>
                    </div>
                    <span
                      className={cn(
                        "tabular text-[11px] font-semibold shrink-0 ml-1",
                        !v2 && "opacity-90",
                      )}
                    >
                      {row.shareBp === null ? "—" : `${(row.shareBp / 100).toFixed(1)}%`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      {isDrilled && drillRows !== null ? (
        <section
          aria-label={`Sub-categories of ${drilledItem.name}`}
          data-testid="drilldown-card"
          className="rounded-card border border-hairline bg-card p-card-padding"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              data-testid="drilldown-back"
              onClick={() => setActiveSegment(null)}
              className="flex min-h-11 items-center gap-1 text-body text-accent"
            >
              <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
              Back
            </button>
            <h3 className="text-title text-text-primary">
              {drilledItem.name} <Money cents={drilledItem.totalMonthlySpentCents} currency={currency} precision="auto" />
            </h3>
          </div>
          <div className="mt-stack-gap">
            <RankedCategoryList
              rows={drillRows}
              currency={currency}
              activeId={null}
              onSelect={() => undefined}
              testId="drilldown-list"
            />
          </div>
          <button
            type="button"
            data-testid="view-in-ledger"
            onClick={handleViewLedger}
            className="mt-stack-gap flex min-h-11 w-full items-center justify-between rounded-card border border-hairline bg-card px-3 text-body text-accent"
          >
            <span>View Filtered Transactions ({drillSubtreeCount})</span>
            <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </section>
      ) : (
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
      )}
    </div>
  );
}
