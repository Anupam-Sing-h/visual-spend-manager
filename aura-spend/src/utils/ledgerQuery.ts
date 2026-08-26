import type { CategoryNode, Transaction, TransactionType } from "@/types/models";

/**
 * Ledger query layer (S05-T09 · PRD FR-LDG-01/02 · FR-X-02).
 *
 * Pure filtering over indexed sets — debounced in the UI but tested here
 * synchronously via truth-table fixtures. Deep-link parity: the ledger
 * consumes `subtreeFilterId` from the reports store and expands it with the
 * SAME `collectSubtreeIds` helper the categories section uses, so a report
 * selection and a manual chip selection are proven identical.
 */

export interface LedgerFilters {
  query: string;
  type: TransactionType | "all";
  categoryId: string | null; // subtree root, null = no category filter
  dateFrom: string | null; // YYYY-MM-DD inclusive
  dateTo: string | null;
}

export const DEFAULT_LEDGER_FILTERS: LedgerFilters = {
  query: "",
  type: "all",
  categoryId: null,
  dateFrom: null,
  dateTo: null,
};

/** All descendant ids of `rootId` (exclusive) plus the root itself when `includeSelf` true. */
export function getSubtreeIds(
  rootId: string,
  categories: readonly CategoryNode[],
  includeSelf = true
): Set<string> {
  const childrenByParent = new Map<string | null, string[]>();
  for (const cat of categories) {
    const list = childrenByParent.get(cat.parentId);
    if (list) list.push(cat.id);
    else childrenByParent.set(cat.parentId, [cat.id]);
  }
  const result = new Set<string>();
  const queue: string[] = [...(childrenByParent.get(rootId) ?? [])];
  while (queue.length) {
    const id = queue.shift()!;
    if (result.has(id)) continue;
    result.add(id);
    const kids = childrenByParent.get(id);
    if (kids) queue.push(...kids);
  }
  if (includeSelf) result.add(rootId);
  return result;
}

function matchesSearch(
  tx: Transaction,
  category: CategoryNode | undefined,
  normalizedQuery: string
): boolean {
  if (normalizedQuery === "") return true;
  const haystacks: string[] = [];
  if (tx.note) haystacks.push(tx.note.toLowerCase());
  if (category) haystacks.push(category.name.toLowerCase());
  if (tx.tags) {
    for (const tag of tx.tags) haystacks.push(tag.toLowerCase());
  }
  return haystacks.some((h) => h.includes(normalizedQuery));
}

export function filterLedgerTransactions(
  transactions: readonly Transaction[],
  categories: readonly CategoryNode[],
  filters: LedgerFilters
): Transaction[] {
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const normalizedQuery = filters.query.trim().toLowerCase();
  const subtreeIds =
    filters.categoryId !== null
      ? getSubtreeIds(filters.categoryId, categories, true)
      : null;

  return transactions.filter((tx) => {
    if (tx.isDeleted) return false;

    if (!matchesSearch(tx, categoryById.get(tx.categoryId), normalizedQuery)) return false;

    if (filters.type !== "all" && tx.type !== filters.type) return false;

    if (subtreeIds !== null && !subtreeIds.has(tx.categoryId)) return false;

    if (filters.dateFrom !== null && tx.date < filters.dateFrom) return false;
    if (filters.dateTo !== null && tx.date > filters.dateTo) return false;

    return true;
  });
}
