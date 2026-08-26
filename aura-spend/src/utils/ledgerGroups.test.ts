import { describe, expect, it } from "vitest";
import { formatDayHeader, groupTransactionsByDay } from "./ledgerGroups";
import type { Transaction } from "@/types/models";

let seq = 0;
function tx(overrides: Partial<Transaction> & Pick<Transaction, "date">): Transaction {
  seq += 1;
  return {
    id: `tx-${seq}`,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    amountCents: 100,
    type: "expense",
    categoryId: "cat-a",
    isRecurring: false,
    ...overrides,
  } as Transaction;
}

describe("groupTransactionsByDay (S05-T10)", () => {
  it("groups reverse-chronologically with exact integer totals", () => {
    const rows = [
      tx({ date: "2026-08-14", amountCents: 650 }),
      tx({ date: "2026-08-14", amountCents: 1800 }),
      tx({ date: "2026-08-08", amountCents: 14000 }),
    ];
    const groups = groupTransactionsByDay(rows);
    expect(groups.map((g) => g.isoDate)).toEqual(["2026-08-14", "2026-08-08"]);
    expect(groups[0]!.totalCents).toBe(2450);
    expect(groups[1]!.totalCents).toBe(14000);
    // Exact-sum guarantee: sum of group totals === sum of all rows
    expect(groups.reduce((s, g) => s + g.totalCents, 0)).toBe(16450);
  });

  it("sticky header labels: Today, Yesterday, named weekday", () => {
    expect(formatDayHeader("2026-08-14", "2026-08-14")).toBe("Today — Aug 14");
    expect(formatDayHeader("2026-08-13", "2026-08-14")).toBe("Yesterday — Aug 13");
    expect(formatDayHeader("2026-08-08", "2026-08-14")).toBe("SATURDAY — AUG 08");
    expect(formatDayHeader("2026-08-09", "2026-08-14")).toBe("SUNDAY — AUG 09");
  });
});
