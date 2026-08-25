import type {
  CategoryNode,
  CategoryTreeItem,
  Cents,
  UUID,
} from "@/types/models";

/**
 * Bottom-up category-tree hydration (TECH §8.3 · PRD FR-CAT-05 · S04-T01).
 *
 * THE one shared rollup computation: the Dexie repository, the live-query
 * consumers via `hooks/useCategoryTree`, the manager list, the spatial tree
 * graph and (later) reports all render from this fold — there is no second
 * implementation anywhere.
 *
 * Rollup rules (locked by golden fixtures in categoryTree.test.ts):
 *   Spent[node] = directExpenseSpend[node] + Σ Spent[child]
 *   Cap[node]   = (node.monthlyBudgetCapCents ?? 0) + Σ Cap[child]
 *
 * CAP PRECEDENCE — additive, never overriding: a parent that sets its own cap
 * AND has capped children reports the SUM of both envelopes. A node whose
 * entire subtree carries no caps rolls up to 0, which the UI renders as
 * "no budget context" rather than an empty progress bar.
 *
 * SPEND PRECEDENCE — expense transactions only; income/transfers are filtered
 * by the caller (the repository feeds expense-only maps).
 *
 * Deterministic ordering: siblings sort by orderIndex asc → createdAt asc →
 * id asc, so identical inputs always yield byte-identical trees.
 */

/** Raised when the node graph contains a parental cycle (defense-in-depth;
 * the repository's reparent guard prevents writing one, but hydration never
 * trusts its inputs). */
export class CategoryTreeCycleError extends Error {
  override readonly name = "CategoryTreeCycleError";
  constructor(detail: string) {
    super(`category graph contains a cycle (${detail})`);
  }
}

interface Draft {
  node: CategoryNode;
  children: Draft[];
}

function siblingOrder(a: Draft, b: Draft): number {
  return (
    a.node.orderIndex - b.node.orderIndex ||
    a.node.createdAt.localeCompare(b.node.createdAt) ||
    a.node.id.localeCompare(b.node.id)
  );
}

/**
 * Hydrate flat `CategoryNode`s into a rooted forest with exact integer
 * rollups. Orphaned nodes (parent missing or tombstoned) degrade gracefully
 * to roots so a corrupted sync payload can never erase spend from view;
 * true cycles are unrecoverable ambiguity and throw.
 *
 * @param nodes       live (non-deleted) category nodes, any order
 * @param directSpend expense cents logged DIRECTLY on each node for the
 *                    scoped month (child contributions are computed here)
 */
export function hydrateCategoryTree(
  nodes: readonly CategoryNode[],
  directSpend: ReadonlyMap<UUID, Cents> = new Map()
): CategoryTreeItem[] {
  const drafts = new Map<UUID, Draft>();
  for (const node of nodes) drafts.set(node.id, { node, children: [] });

  const roots: Draft[] = [];
  for (const draft of drafts.values()) {
    const { parentId } = draft.node;
    if (parentId === null) {
      roots.push(draft);
      continue;
    }
    if (parentId === draft.node.id) {
      // self-parent is the smallest possible cycle — fail fast, fail clear
      throw new CategoryTreeCycleError(`self-parent at ${draft.node.id}`);
    }
    const parent = drafts.get(parentId);
    if (parent) parent.children.push(draft);
    else roots.push(draft); // orphaned by tombstone/missing parent → degrades to root
  }

  // Defense-in-depth cycle sweep: anything unreachable from a real root is
  // trapped in a parental loop (A→B→A). Repository guards make this
  // unrepresentable through the app; a hand-edited snapshot must not hang.
  // Breadth-walk with an index cursor: every draft enters the queue exactly
  // once (single parent invariant), so no membership checks are needed.
  const reachable = new Set<UUID>();
  const queue = [...roots];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const draft = queue[cursor]!;
    reachable.add(draft.node.id);
    queue.push(...draft.children);
  }
  if (reachable.size !== drafts.size) {
    throw new CategoryTreeCycleError(
      `${drafts.size - reachable.size} node(s) unreachable from any root`
    );
  }

  for (const draft of drafts.values()) draft.children.sort(siblingOrder);
  roots.sort(siblingOrder);

  const buildItem = (
    draft: Draft,
    depth: number,
    parentPath: string
  ): CategoryTreeItem => {
    const path = parentPath
      ? `${parentPath} > ${draft.node.name}`
      : draft.node.name;
    const builtChildren = draft.children.map((child) =>
      buildItem(child, depth + 1, path)
    );
    return {
      ...draft.node,
      depth,
      path,
      children: builtChildren,
      totalMonthlySpentCents:
        (directSpend.get(draft.node.id) ?? 0) +
        builtChildren.reduce((sum, c) => sum + c.totalMonthlySpentCents, 0),
      totalBudgetCapCents:
        (draft.node.monthlyBudgetCapCents ?? 0) +
        builtChildren.reduce((sum, c) => sum + c.totalBudgetCapCents, 0),
    };
  };

  return roots.map((root) => buildItem(root, 0, ""));
}

/**
 * Pre-order flattening (parents before their children, sibling order kept) —
 * the keyboard-navigation order for the spatial graph and the row order for
 * linear consumers.
 */
export function flattenCategoryTree(
  roots: readonly CategoryTreeItem[]
): CategoryTreeItem[] {
  const out: CategoryTreeItem[] = [];
  const walk = (items: readonly CategoryTreeItem[]): void => {
    for (const item of items) {
      out.push(item);
      walk(item.children);
    }
  };
  walk(roots);
  return out;
}

/** Every descendant id of `item` (exclusive of the item itself). */
export function collectSubtreeIds(item: CategoryTreeItem): Set<UUID> {
  const ids = new Set<UUID>();
  const walk = (node: CategoryTreeItem): void => {
    for (const child of node.children) {
      ids.add(child.id);
      walk(child);
    }
  };
  walk(item);
  return ids;
}
