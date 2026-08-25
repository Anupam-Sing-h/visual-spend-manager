import type { CategoryNode, Cents, Transaction } from "@/types/models";

/**
 * Group-by-category breakdown (PRD FR-DAY-02 · S03-T06).
 *
 * Shared by the Day Detail sheet AND Sprint-05's ledger — one computation,
 * one place to keep the EXACT-sum guarantee: Σ(group.subtotalCents over
 * expenses) ≡ expenseTotalCents as integers, always (I01).
 * Income never mixes into expense groups; both ladders are returned apart.
 */

export interface TransactionGroup {
  category: CategoryNode | null;
  /** Member rows, chronological within the group. */
  transactions: Transaction[];
  subtotalCents: Cents;
}

export interface GroupedBreakdown {
  /** Expense groups, largest subtotal first (display order). */
  expenseGroups: TransactionGroup[];
  incomeGroups: TransactionGroup[];
  expenseTotalCents: Cents;
  incomeTotalCents: Cents;
}

function groupOf(
  type: "expense" | "income",
  transactions: Transaction[],
  categoryById: Map<string, CategoryNode>
): TransactionGroup[] {
  const buckets = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    if (tx.type !== type) continue;
    const list = buckets.get(tx.categoryId);
    if (list !== undefined) list.push(tx);
    else buckets.set(tx.categoryId, [tx]);
  }
  const groups = [...buckets.entries()].map(([categoryId, rows]) => ({
    category: categoryById.get(categoryId) ?? null,
    transactions: rows,
    subtotalCents: rows.reduce((sum, tx) => sum + tx.amountCents, 0),
  }));
  groups.sort(
    (a, b) =>
      b.subtotalCents - a.subtotalCents ||
      (a.category?.name ?? "").localeCompare(b.category?.name ?? "")
  );
  return groups;
}

export function groupTransactionsByCategory(
  transactions: readonly Transaction[],
  categories: readonly CategoryNode[]
): GroupedBreakdown {
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  const expenseGroups = groupOf("expense", [...transactions], categoryById);
  const incomeGroups = groupOf("income", [...transactions], categoryById);

  return {
    expenseGroups,
    incomeGroups,
    expenseTotalCents: expenseGroups.reduce((sum, g) => sum + g.subtotalCents, 0),
    incomeTotalCents: incomeGroups.reduce((sum, g) => sum + g.subtotalCents, 0),
  };
}
