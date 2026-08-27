import type { Cents, Transaction } from "@/types/models";
import { addIsoDays } from "./weekDates";

/**
 * Ledger grouping + sticky-header helpers (S05-T10 · PRD FR-LDG-03/04).
 *
 * Reuses the S03-T06 exact-sum discipline: per-day totals are integer
 * cents summed via reduce, so group totals reconcile to the filtered
 * set's grand total with zero drift (I01). Headers are timezone-naive
 * string math (same as weekDates) — no local-time Date parsing.
 */

export interface DayGroup {
  isoDate: string;
  transactions: Transaction[];
  totalCents: Cents;
}

export function groupTransactionsByDay(
  transactions: readonly Transaction[]
): DayGroup[] {
  const buckets = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    if (tx.isDeleted) continue;
    const list = buckets.get(tx.date);
    if (list) list.push(tx);
    else buckets.set(tx.date, [tx]);
  }
  const groups: DayGroup[] = [...buckets.entries()]
    .map(([isoDate, rows]) => {
      // Within a day, chronological by time then id (deterministic).
      rows.sort(
        (a, b) =>
          (a.time ?? "").localeCompare(b.time ?? "") ||
          a.id.localeCompare(b.id)
      );
      return {
        isoDate,
        transactions: rows,
        totalCents: rows.reduce((sum, tx) => sum + tx.amountCents, 0),
      };
    })
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate)); // reverse-chron

  return groups;
}

/** Format a day header: Today / Yesterday / weekday label (all-caps weekday). */
export function formatDayHeader(isoDate: string, todayIso: string): string {
  if (isoDate === todayIso) {
    return `Today — ${formatMonthDay(isoDate)}`;
  }
  const yesterday = addIsoDays(todayIso, -1);
  if (isoDate === yesterday) {
    return `Yesterday — ${formatMonthDay(isoDate)}`;
  }
  // e.g., FRIDAY, AUG 14
  const [y, m, d] = isoDate.split("-").map(Number);
  const dow = new Date(Date.UTC(y!, m! - 1, d)).getUTCDay();
  const weekdays = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return `${weekdays[dow]} — ${months[m! - 1]} ${String(d).padStart(2, "0")}`;
}

function formatMonthDay(isoDate: string): string {
  const [, m, d] = isoDate.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[m! - 1]} ${String(d).padStart(2, "0")}`;
}
