"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";
import { tween } from "@/lib/motion";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import type { SupportedCurrency } from "@/utils/money";
import { Money } from "@/components/common/Money";
import { budgetProgress, fillPercent } from "@/utils/budgetProgress";
import type { CategoryTreeItem } from "@/types/models";
import { displayCents } from "@/components/categories/displayCents";
import { NODE_W } from "./layout";
import { hasOverAllocation, hasOverTargetDescendant } from "@/utils/budgetPlanning";

/** Badge-ring geometry (P2-06): 3px arc painted INSIDE the 34px avatar. */
const RING_R = 14.5;
const RING_CIRC = 2 * Math.PI * RING_R;

interface TreeNodeRowProps {
  item: CategoryTreeItem;
  x: number;
  y: number;
  /** Card width from layout (folded nodes stretch to FOLDED_W). */
  w: number;  selected: boolean;
  expanded: boolean;
  hasChildren: boolean;
  /** Folded summary card (count pill + ring). Expanded and leaf
   *  nodes render the original anatomy byte-identically. */
  folded: boolean;
  /** Direct-children count from the UNPRUNED forest (pruning wipes them). */
  childCount: number;
  /** Sibling order for the 30 ms entrance stagger (capped at 8). */
  staggerIndex: number;
  /** Entrance travel: parent right edge → child left edge (roots: -10). */
  enterDx: number;
  /** CSS-only closing state (P2-06 exit): inert, fades toward the parent. */
  closing: boolean;
  /** Domino cascade delay in ms (Reset leaves-inward), 0 otherwise. */
  cascadeDelay: number;
  /** Spotlight dim (P2-06): non-path nodes rest at reduced opacity. */
  dimmed: boolean;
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
 * screen readers and press springs stay native.
 *
 * P2-06: folded cards stretch (name truncates only at the card edge) and
 * carry a child-count pill plus a badge health ring (thin inner arc, folded
 * only — expanded/leaf anatomy is byte-identical; the ring owns budget
 * health, so no bar is rendered). Children mount sliding
 * from the parent edge with a capped sibling stagger; collapse runs a
 * CSS-only closing state (inert, toward the parent) instead of an instant
 * unmount. One motion `animate` drives open/dimmed/closing (no specificity
 * fights); stillness under reduced motion. The chevron already reads LTR:
 * right = children folded away to the right, down = expanded.
 */
export function TreeNodeRow({
  item,
  x,
  y,
  w,
  selected,
  expanded,
  hasChildren,
  folded,
  childCount,
  staggerIndex,
  enterDx,
  closing,
  cascadeDelay,
  dimmed,
  spendSharePercent,
  currency,
  onSelect,
  onToggleExpand,
}: TreeNodeRowProps) {
  const reduceMotion = useReducedMotion();
  const summary = folded && hasChildren;
  const progress = budgetProgress(
    item.totalMonthlySpentCents,
    item.totalBudgetCapCents
  );
  const ringBand = summary && progress.band !== null ? progress.band : null;
  const ringFill = progress.percent === null ? 0 : fillPercent(progress);
  // Budget-health tokens are mint/amber/coral; the band ladder is
  // under/near/over (same mapping as BudgetBar's fills).
  const ringColor =
    ringBand === "over" || ringBand === "limit"
      ? "var(--tint-coral-fg)"
      : ringBand === "near"
        ? "var(--tint-amber-fg)"
        : "var(--tint-mint-fg)";
  const shareLabel =
    spendSharePercent !== null && spendSharePercent > 0
      ? `${item.name}, ${spendSharePercent}% of monthly spend`
      : `${item.name}, no spend this month`;
  const accessibleLabel = summary
    ? `${shareLabel}, ${childCount} ${
        childCount === 1 ? "subcategory" : "subcategories"
      }`
    : shareLabel;
  // Entrance delay owns the stagger budget; the exit takes the domino
  // cascade instead (never both stacked).
  const motionDelay = closing
    ? cascadeDelay
    : Math.min(staggerIndex, 7) * 30;

  return (
    <motion.div
      role="treeitem"
      aria-label={accessibleLabel}
      aria-selected={selected}
      aria-expanded={hasChildren ? expanded : undefined}
      aria-level={item.depth + 1}
      data-state={closing ? "closing" : "open"}
      data-dimmed={dimmed ? "true" : "false"}
      inert={closing}
      style={{ left: x, top: y, width: w }}
      className="absolute"
      initial={reduceMotion ? false : { opacity: 0, x: enterDx }}
      animate={{
        opacity: closing ? 0 : dimmed ? 0.3 : 1,
        x: closing ? -8 : 0,
      }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { ...tween.tree, delay: motionDelay / 1000 }
      }
    >
      <div
        className={cn(
          "relative flex items-center gap-3 rounded-xl border bg-card px-3 py-2",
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
          {ringBand !== null ? (
            <span
              aria-hidden="true"
              data-band={ringBand}
              data-testid={`tree-ring-${item.name}`}
              className="relative shrink-0"
              style={{ width: 34, height: 34 }}
            >
              <CategoryIconBadge
                icon={item.icon}
                colorHex={item.colorHex}
                size={34}
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 34 34"
                className="pointer-events-none absolute inset-0"
              >
                <circle
                  cx={17}
                  cy={17}
                  r={RING_R}
                  fill="none"
                  stroke="var(--hairline)"
                  strokeWidth={3}
                />
                <circle
                  cx={17}
                  cy={17}
                  r={RING_R}
                  fill="none"
                  stroke={ringColor}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeDasharray={`${(ringFill / 100) * RING_CIRC} ${RING_CIRC}`}
                  transform="rotate(-90 17 17)"
                  data-fill={ringFill}
                />
              </svg>
            </span>
          ) : (
            <CategoryIconBadge
              icon={item.icon}
              colorHex={item.colorHex}
              size={34}
            />
          )}
          <span className="min-w-0">
            <span
              className="block max-w-[104px] truncate text-title text-text-primary"
              style={
                w > NODE_W
                  ? { maxWidth: w - (hasChildren ? 110 : 78) }
                  : undefined
              }
            >
              {item.name}
            </span>
            <span className="flex min-w-0 items-center gap-1.5 text-body tabular text-text-secondary">
              <span className="truncate">
                <Money cents={displayCents(item.totalMonthlySpentCents)} currency={currency} precision="auto" srCents={item.totalMonthlySpentCents} />
                {item.totalBudgetCapCents > 0 && (
                  <> / <Money cents={displayCents(item.totalBudgetCapCents)} currency={currency} precision="auto" srCents={item.totalBudgetCapCents} /></>
                )}
              </span>
              {summary && (
                <span
                  data-testid={`tree-count-${item.name}`}
                  className="shrink-0 rounded-full bg-hairline px-1.5 py-px text-[11px] tabular text-text-secondary"
                >
                  {childCount} sub
                </span>
              )}
            </span>
            {hasOverTargetDescendant(item) && <span className="block truncate text-label text-coral">Sub-category over target</span>}
            {hasOverAllocation(item) && <span className="block truncate text-label text-amber">Over-allocated targets</span>}
            {progress.band === "limit" && <span className="block text-label text-coral">At limit</span>}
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
