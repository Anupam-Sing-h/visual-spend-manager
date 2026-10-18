import { formatCents, type SupportedCurrency } from "./money";
import type { GroupedBreakdown } from "./transactionGroups";
import type { Transaction } from "@/types/models";

/**
 * Plain-text builders for Day-Detail copy (P2-01 redirect).
 *
 * Pure functions over integer cents rendered through `formatCents` (I01 —
 * exact figures, never the fitted cell labels). Kept separate from the
 * drawer so they unit-test without Dexie.
 */

function categoryLabel(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed !== undefined && trimmed !== "" ? trimmed : "Uncategorized";
}

/**
 * Single transaction: note (when present) · category · amount.
 * Income amounts carry an explicit `+` to match the ledger convention.
 */
export function buildTransactionCopyText(
  tx: Pick<Transaction, "amountCents" | "type" | "note">,
  categoryName: string | null | undefined,
  currencyCode: SupportedCurrency
): string {
  const amount = formatCents(tx.amountCents, currencyCode);
  const signed = tx.type === "income" ? `+${amount}` : amount;
  const category = categoryLabel(categoryName);
  const note = tx.note?.trim();
  return note !== undefined && note !== ""
    ? `${note} · ${category} · ${signed}`
    : `${category} · ${signed}`;
}

/**
 * Whole day: date line, one line per expense-category subtotal (display
 * order), income lines when present, then the day total. The total is
 * labelled "Total spent" so it never misrepresents visible income rows.
 */
export function buildDayCopyText(
  dateLabel: string,
  breakdown: GroupedBreakdown,
  currencyCode: SupportedCurrency
): string {
  const lines = [dateLabel];
  for (const group of breakdown.expenseGroups) {
    lines.push(
      `${categoryLabel(group.category?.name)} · ${formatCents(group.subtotalCents, currencyCode)}`
    );
  }
  for (const group of breakdown.incomeGroups) {
    lines.push(
      `Income · ${categoryLabel(group.category?.name)} · +${formatCents(group.subtotalCents, currencyCode)}`
    );
  }
  lines.push(
    `Total spent · ${formatCents(breakdown.expenseTotalCents, currencyCode)}`
  );
  return lines.join("\n");
}
