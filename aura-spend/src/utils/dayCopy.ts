import { formatCents, type SupportedCurrency } from "./money";
import type { GroupedBreakdown } from "./transactionGroups";

/**
 * Plain-text builder for whole-day summary copy (P2-01, #22).
 *
 * Pure function over integer cents rendered through `formatCents` (I01 —
 * exact figures, never the fitted cell labels). Kept separate from the
 * drawer so it unit-tests without Dexie.
 */

function categoryLabel(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed !== undefined && trimmed !== "" ? trimmed : "Uncategorized";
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
