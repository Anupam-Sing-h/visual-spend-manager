import { budgetProgress } from "@/utils/budgetProgress";
import type { CategoryTreeItem } from "@/types/models";
import { hasOverAllocation, hasOverTargetDescendant, isOverTarget } from "@/utils/budgetPlanning";

/**
 * List-segment ordering + attention partition (P2-track List batch).
 * Pure and ungated (NOT in the 100%-branch-gated utils): sort comparators
 * and the over-budget predicate live here so they unit-test parallel-safe.
 */

export type ListSortKey = "forest" | "spend" | "budget" | "name";

/** Display percent for the "% of budget" sort (null = no budget context). */
export function budgetPercentOf(node: CategoryTreeItem): number | null {
  return budgetProgress(
    node.totalMonthlySpentCents,
    node.totalBudgetCapCents
  ).percent;
}

const comparators: Record<
  Exclude<ListSortKey, "forest">,
  (a: CategoryTreeItem, b: CategoryTreeItem) => number
> = {
  // Spend desc, name tiebreak (Reports drill comparator discipline).
  spend: (a, b) =>
    b.totalMonthlySpentCents - a.totalMonthlySpentCents ||
    a.name.localeCompare(b.name),
  // % of budget desc; uncapped sinks last, name tiebreak.
  budget: (a, b) =>
    (budgetPercentOf(b) ?? -1) - (budgetPercentOf(a) ?? -1) ||
    a.name.localeCompare(b.name),
  name: (a, b) => a.name.localeCompare(b.name),
};

/** Forest order by default (today's behavior, byte-identical). */
export function sortRoots(
  roots: readonly CategoryTreeItem[],
  key: ListSortKey
): CategoryTreeItem[] {
  if (key === "forest") return [...roots];
  return [...roots].sort(comparators[key]);
}

/** Over-budget parents (category ladder, strictly ratio > 1). */
export function overTargetParents(
  roots: readonly CategoryTreeItem[]
): CategoryTreeItem[] {
  return roots.filter(isOverTarget);
}

export function categoryAttentionRoots(roots: readonly CategoryTreeItem[]): CategoryTreeItem[] {
  return roots.filter((root) => isOverTarget(root) || hasOverTargetDescendant(root) || hasOverAllocation(root));
}
