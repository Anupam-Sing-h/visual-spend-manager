import { budgetProgress } from "@/utils/budgetProgress";
import type { CategoryTreeItem } from "@/types/models";

/**
 * Spotlight mode ("show me the damage", P2-06): auto-expand exactly the
 * over-budget paths, dim the rest, pan to the first offender.
 *
 * Over-budget uses the CATEGORY ladder (`ratio > 1` — strictly; exactly
 * 100% stays near, and the calendar KPI's ≥100% rule does NOT apply here).
 * Pure + DOM-free so the path math unit-tests without a canvas.
 */

export interface SpotlightPlan {
  /** Over-budget node ids, shallowest first (pan targets overIds[0]). */
  overIds: string[];
  /**
   * Ids that stay expanded and lit: over nodes + every ancestor (the path)
   * + every descendant of an over node (the spend driving it). Siblings
   * off all three stay folded and dimmed.
   */
  keepIds: Set<string>;
}

/** Walk the UNPRUNED forest (folding is a canvas concern). */
export function computeSpotlightPlan(
  roots: readonly CategoryTreeItem[]
): SpotlightPlan {
  const over: Array<{ id: string; depth: number }> = [];
  const keepIds = new Set<string>();
  const addSubtree = (nodes: readonly CategoryTreeItem[]): void => {
    for (const n of nodes) {
      keepIds.add(n.id);
      addSubtree(n.children);
    }
  };
  const walk = (
    nodes: readonly CategoryTreeItem[],
    ancestors: string[]
  ): void => {
    for (const n of nodes) {
      const trail = [...ancestors, n.id];
      const progress = budgetProgress(
        n.totalMonthlySpentCents,
        n.totalBudgetCapCents
      );
      if (progress.band === "over") {
        over.push({ id: n.id, depth: ancestors.length });
        for (const id of trail) keepIds.add(id);
        addSubtree(n.children);
      }
      walk(n.children, trail);
    }
  };
  walk(roots, []);
  // Shallowest first (stable): the camera meets the closest offender.
  over.sort((a, b) => a.depth - b.depth);
  return { overIds: over.map((o) => o.id), keepIds };
}

/** Every parent id in the forest (the folded-first / Reset collapse set). */
export function collectSpotParentIds(roots: readonly CategoryTreeItem[]): Set<string> {
  const ids = new Set<string>();
  const walk = (nodes: readonly CategoryTreeItem[]): void => {
    for (const n of nodes) {
      if (n.children.length > 0) ids.add(n.id);
      walk(n.children);
    }
  };
  walk(roots);
  return ids;
}
