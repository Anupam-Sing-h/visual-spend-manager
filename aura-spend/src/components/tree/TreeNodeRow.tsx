"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { formatCents } from "@/utils/money";
import type { CategoryTreeItem } from "@/types/models";

interface TreeNodeRowProps {
  item: CategoryTreeItem;
  x: number;
  y: number;
  selected: boolean;
  expanded: boolean;
  hasChildren: boolean;
  /** Share of the month's total spend, for the accessible name. */
  spendSharePercent: number | null;
  currency: Parameters<typeof formatCents>[1];
  onSelect: () => void;
  onToggleExpand: () => void;
}

/**
 * One spatial node card (stitch screen-8 anatomy): pale-tint icon badge,
 * name, tabular rollup line; 2px accent ring when selected. Rendered as
 * absolutely-positioned HTML above the SVG layer so focus, screen readers
 * and press springs stay native.
 */
export function TreeNodeRow({
  item,
  x,
  y,
  selected,
  expanded,
  hasChildren,
  spendSharePercent,
  currency,
  onSelect,
  onToggleExpand,
}: TreeNodeRowProps) {
  const shareLabel =
    spendSharePercent !== null && spendSharePercent > 0
      ? `${item.name}, ${spendSharePercent}% of monthly spend`
      : `${item.name}, no spend this month`;

  return (
    <div
      role="treeitem"
      aria-label={shareLabel}
      aria-selected={selected}
      aria-expanded={hasChildren ? expanded : undefined}
      aria-level={item.depth + 1}
      style={{ left: x, top: y, width: "auto" }}
      className="absolute"
    >
      <div
        className={cn(
          "flex items-center gap-3 rounded-xl border bg-card px-3 py-2",
          selected
            ? "border-accent ring-2 ring-accent/30"
            : "border-hairline"
        )}
      >
        <button
          type="button"
          onClick={onSelect}
          data-testid={`tree-node-${item.name}`}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left"
        >
          <CategoryIconBadge
            icon={item.icon}
            colorHex={item.colorHex}
            size={34}
          />
          <span className="min-w-0">
            <span className="block max-w-[104px] truncate text-title text-text-primary">
              {item.name}
            </span>
            <span className="block text-body tabular text-text-secondary">
              {formatCents(item.totalMonthlySpentCents, currency)}
              {item.totalBudgetCapCents > 0 && (
                <> / {formatCents(item.totalBudgetCapCents, currency)}</>
              )}
            </span>
          </span>
        </button>
        {hasChildren && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand();
            }}
            aria-label={
              expanded
                ? `Collapse ${item.name}`
                : `Expand ${item.name}`
            }
            data-testid={`tree-toggle-${item.name}`}
            className="flex h-11 w-8 items-center justify-center text-text-secondary"
          >
            {expanded ? (
              <ChevronDown size={16} strokeWidth={1.5} />
            ) : (
              <ChevronRight size={16} strokeWidth={1.5} />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
