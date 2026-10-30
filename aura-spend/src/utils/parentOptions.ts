import type { CategoryNode, UUID } from "@/types/models";

/**
 * Parent-selector option rules (PRD FR-CAT-02 · S04-T03/T07).
 *
 * Depth ≤ 2 is a UI-enforced taxonomy law, so legal attachment points are:
 *   - the virtual top level (a root),
 *   - any ROOT category (attaching there creates/moves to depth 1).
 * A sub-category may never gain another sub-category as a parent.
 *
 * Self and the mover's entire descendant set are excluded (the UI mirror of
 * the repository cycle guard — defense in depth, FR-CAT-02). The mover's
 * CURRENT parent always remains selectable so a user can cancel out of a
 * half-made decision.
 */

export interface ParentOption {
  /** `null` = top level (new root). */
  id: UUID | null;
  label: string;
}

const TOP_LEVEL_LABEL = "Top level (new group)";

export function parentOptionsFor(
  nodes: readonly CategoryNode[],
  editingId?: UUID | null
): ParentOption[] {
  const excluded = collectExcludedIds(nodes, editingId ?? null);

  const options: ParentOption[] = [{ id: null, label: TOP_LEVEL_LABEL }];
  const roots = nodes
    .filter(
      (n) =>
        n.parentId === null &&
        n.systemKey === undefined &&
        !excluded.has(n.id)
    )
    .sort((a, b) => a.orderIndex - b.orderIndex || a.name.localeCompare(b.name));
  for (const root of roots) options.push({ id: root.id, label: root.name });
  return options;
}

function collectExcludedIds(
  nodes: readonly CategoryNode[],
  editingId: UUID | null
): Set<UUID> {
  const excluded = new Set<UUID>();
  if (!editingId) return excluded;
  excluded.add(editingId);

  // walk each node's ancestor chain; if it passes through the edited node,
  // that node lives in the subtree and may not become the new parent
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    let cursor: UUID | null = n.parentId;
    while (cursor !== null) {
      if (cursor === editingId) {
        excluded.add(n.id);
        break;
      }
      cursor = byId.get(cursor)?.parentId ?? null;
    }
  }
  return excluded;
}

/**
 * Legal-parent predicate used by interactive pickers to disable (rather than
 * hide) illegal targets, mirroring reparentCategoryNode's typed guard.
 */
export function canAttachTo(
  nodes: readonly CategoryNode[],
  movingId: UUID,
  targetId: UUID | null
): boolean {
  if (targetId === null) return true;
  if (targetId === movingId) return false;
  if (nodes.find((node) => node.id === targetId)?.systemKey !== undefined) {
    return false;
  }
  return !collectExcludedIds(nodes, movingId).has(targetId);
}
