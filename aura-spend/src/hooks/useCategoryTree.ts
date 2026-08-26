"use client";

import { useMemo } from "react";
import type { CategoryTreeItem, Cents, UUID } from "@/types/models";
import { useLiveCategoryTree } from "@/services/storage/live";
import { flattenCategoryTree } from "@/utils/categoryTree";

/**
 * S04-T01 — the single tree-consumption seam for manager list (S04-T02),
 * spatial graph (S04-T05) and future reports (Sprint 05).
 *
 * Reactive reads stay inside the live-query seam (I10/I11): this hook wraps
 * `useLiveCategoryTree` and derives memoized lookup structures so consumers
 * never re-walk the forest per render. Rollup math itself lives in the pure
 * `hydrateCategoryTree` fold — this file adds zero financial logic.
 */

/** Derived navigation indexes over one hydrated snapshot. */
export interface CategoryForest {
  roots: CategoryTreeItem[];
  /** Pre-order flatten — visual & keyboard order. */
  flat: CategoryTreeItem[];
  byId: Map<UUID, CategoryTreeItem>;
  grandSpentCents: Cents;
  grandBudgetCapCents: Cents;
}

function buildForest(roots: CategoryTreeItem[]): CategoryForest {
  const flat = flattenCategoryTree(roots);
  return {
    roots,
    flat,
    byId: new Map(flat.map((item) => [item.id, item])),
    grandSpentCents: roots.reduce(
      (sum, root) => sum + root.totalMonthlySpentCents,
      0
    ),
    grandBudgetCapCents: roots.reduce(
      (sum, root) => sum + root.totalBudgetCapCents,
      0
    ),
  };
}

/**
 * Hydrated tree for the scoped month (`undefined` until the first live query
 * settles). Writes — including cross-tab ones — propagate reactively with no
 * remount (locked by hooks/useCategoryTree.test.tsx).
 */
export function useCategoryTree(
  monthYear?: string
): CategoryTreeItem[] | undefined {
  return useLiveCategoryTree(monthYear);
}

/** `useCategoryTree` plus memoized flat/byId/grand-total derivations. */
export function useCategoryForest(
  monthYear?: string
): CategoryForest | undefined {
  const tree = useCategoryTree(monthYear);
  return useMemo(() => (tree ? buildForest(tree) : undefined), [tree]);
}
