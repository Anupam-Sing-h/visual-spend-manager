"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";
import { tween } from "@/lib/motion";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import type { SupportedCurrency } from "@/utils/money";
import { Money } from "@/components/common/Money";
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
  currency: SupportedCurrency;
  onSelect: () => void;
  onToggleExpand: () => void;
}

/**
 * Scale-compensated touch target (PRD §8.4, ≥44pt). The canvas may render
 * below 1× (fit-to-width / zoom-out), which would shrink a plain h-11
 * button's real hit area. This invisible, centred ::after zone is sized
 * `44px / --tree-scale` in layout px, so on screen it is always ≥44×44pt
 * while the visual card stays untouched. `--tree-scale` is set on the pan
 * layer by LinearTreeGraph (defaults to 1 outside it).
 */
const HIT_ZONE =
  "after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:h-[max(100%,calc(44px/var(--tree-scale,1)))] after:w-[max(100%,calc(44px/var(--tree-scale,1)))]";

/**
 * One spatial node card (stitch screen-8 anatomy, horizontal tree): pale-tint
 * icon badge, name, tabular rollup line; 2px accent ring when selected.
 * Rendered as absolutely-positioned HTML above the SVG layer so focus,
 * screen readers and press springs stay native. Mounts with a soft
 * fade/slide from the parent side (transform/opacity only, stillness under
 * reduced motion); unmount on collapse is instant so pruning tests stay
 * synchronous. The chevron already reads LTR: right = children folded away
 * to the right, down = expanded.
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
  const reduceMotion = useReducedMotion();
  const shareLabel =
    spendSharePercent !== null && spendSharePercent > 0
      ? `${item.name}, ${spendSharePercent}% of monthly spend`
      : `${item.name}, no spend this month`;

  return (
    <motion.div
      role="treeitem"
      aria-label={shareLabel}
      aria-selected={selected}
      aria-expanded={hasChildren ? expanded : undefined}
      aria-level={item.depth + 1}
      style={{ left: x, top: y, width: "auto" }}
      className="absolute"
      initial={reduceMotion ? false : { opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={reduceMotion ? { duration: 0 } : tween.tree}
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
          className={cn(
            "relative flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left",
            HIT_ZONE
          )}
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
              <Money cents={item.totalMonthlySpentCents} currency={currency} precision="auto" />
              {item.totalBudgetCapCents > 0 && (
                <> / <Money cents={item.totalBudgetCapCents} currency={currency} precision="auto" /></>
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
            className={cn(
              "relative flex h-11 w-8 items-center justify-center text-text-secondary",
              HIT_ZONE
            )}
          >
            {expanded ? (
              <ChevronDown size={16} strokeWidth={1.5} />
            ) : (
              <ChevronRight size={16} strokeWidth={1.5} />
            )}
          </button>
        )}
      </div>
    </motion.div>
  );
}
