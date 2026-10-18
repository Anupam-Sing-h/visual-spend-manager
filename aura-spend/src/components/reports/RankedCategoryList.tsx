"use client";

import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import type { SupportedCurrency } from "@/utils/money";
import { Money } from "@/components/common/Money";
import { formatBpAsPercent } from "@/utils/reportAggregates";
import { cn } from "@/lib/cn";

/**
 * RankedCategoryList — expense categories ranked by month spend
 * (S05-T04 · stitch da1c6014…). Pure presentational list; selection is
 * controlled so the donut, legend and this list tri-sync through one id.
 */

export interface RankedCategoryRow {
  id: string;
  name: string;
  icon: string;
  colorHex: string;
  cents: number;
  shareBp: number | null;
}

interface RankedCategoryListProps {
  rows: RankedCategoryRow[];
  currency: SupportedCurrency;
  activeId: string | null;
  onSelect: (id: string | null) => void;
  testId?: string;
}

export function RankedCategoryList({
  rows,
  currency,
  activeId,
  onSelect,
  testId = "ranked-list",
}: RankedCategoryListProps) {
  if (rows.length === 0) {
    return (
      <p className="text-body text-text-secondary" data-testid={`${testId}-empty`}>
        No categories with spend this month.
      </p>
    );
  }

  const maxCents = Math.max(...rows.map((r) => r.cents));

  return (
    <ol
      aria-label="Categories ranked by spend"
      data-testid={testId}
      className="flex flex-col"
    >
      {rows.map((row, index) => {
        const isActive = activeId === row.id;
        const barWidth = maxCents > 0 ? (row.cents / maxCents) * 100 : 0;
        return (
          <li key={row.id} className="border-t border-hairline first:border-t-0">
            <button
              type="button"
              aria-current={isActive ? "true" : undefined}
              data-testid={`ranked-row-${row.id}`}
              data-active={isActive ? "true" : "false"}
              onClick={() => onSelect(isActive ? null : row.id)}
              className={cn(
                "flex min-h-11 w-full items-center gap-3 py-2 text-left",
                isActive && "rounded-card bg-accent/10"
              )}
            >
              <CategoryIconBadge icon={row.icon} colorHex={row.colorHex} size={32} />
              <span className="min-w-0 flex-1 truncate text-body text-text-primary">
                {row.name}
              </span>
              <span className="text-body tabular text-text-secondary" data-testid={`ranked-share-${row.id}`}>
                {row.shareBp === null ? "—" : formatBpAsPercent(row.shareBp)}
              </span>
              <span className="shrink-0 text-right text-body tabular text-text-primary">
                <Money cents={row.cents} currency={currency} precision="auto" />
              </span>
            </button>
            <div
              aria-hidden="true"
              className="h-1 overflow-hidden rounded-full bg-hairline"
              data-testid={`ranked-bar-${row.id}`}
            >
              {/* P2-05: mounts from 0 (scaleX); 30 ms stagger capped at 8. */}
              <div
                className="chart-fill-x h-full rounded-full"
                style={{
                  width: `${barWidth}%`,
                  backgroundColor: row.colorHex,
                  animationDelay: `${Math.min(index, 7) * 30}ms`,
                }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
