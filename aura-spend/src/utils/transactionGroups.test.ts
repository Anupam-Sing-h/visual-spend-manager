import { describe, expect, it } from "vitest";
import type { CategoryNode, Transaction } from "@/types/models";
import { groupTransactionsByCategory } from "./transactionGroups";

let seq = 0;
function tx(overrides: Partial<Transaction> = {}): Transaction {
  seq++;
  return {
    id: `tx-${seq}`,
    createdAt: `2026-08-14T0${seq % 10}:00:00.000Z`,
    updatedAt: `2026-08-14T0${seq % 10}:00:00.000Z`,
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    amountCents: 100,
    type: "expense",
    date: "2026-08-14",
    categoryId: "cat-a",
    isRecurring: false,
    ...overrides,
  };
}

function cat(id: string, name: string): CategoryNode {
  return {
    id,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    name,
    icon: "utensils",
    colorHex: "#34C759",
    parentId: null,
    orderIndex: 0,
  };
}

describe("groupTransactionsByCategory (S03-T06 shared util)", () => {
  it("groups by category with exact integer subtotals", () => {
    const food = cat("cat-a", "Food");
    const transit = cat("cat-b", "Transit");
    const result = groupTransactionsByCategory(
      [
        tx({ amountCents: 650, categoryId: food.id }),
        tx({ amountCents: 1800, categoryId: food.id }),
        tx({ amountCents: 275, categoryId: transit.id }),
      ],
      [food, transit]
    );

    expect(result.expenseGroups).toHaveLength(2);
    // Largest subtotal first.
    expect(result.expenseGroups[0].category?.id).toBe("cat-a");
    expect(result.expenseGroups[0].subtotalCents).toBe(2450);
    expect(result.expenseGroups[1].subtotalCents).toBe(275);
    // EXACT-sum guarantee.
    const groupSum = result.expenseGroups.reduce((s, g) => s + g.subtotalCents, 0);
    expect(groupSum).toBe(result.expenseTotalCents);
    expect(result.expenseTotalCents).toBe(2725);
  });

  it("income rows are separated from expense groups entirely", () => {
    const gift = cat("cat-g", "Gifts");
    const result = groupTransactionsByCategory(
      [
        tx({ type: "income", amountCents: 120000, categoryId: gift.id }),
        tx({ amountCents: 5000 }),
      ],
      [gift]
    );
    expect(result.incomeGroups).toHaveLength(1);
    expect(result.incomeTotalCents).toBe(120000);
    expect(result.expenseTotalCents).toBe(5000);
    expect(result.incomeGroups[0].transactions[0].type).toBe("income");
  });

  it("subtotal ties break alphabetically by category name", () => {
    const beta = cat("cat-b", "Beta");
    const alpha = cat("cat-a", "Alpha");
    const result = groupTransactionsByCategory(
      [
        tx({ amountCents: 500, categoryId: beta.id }),
        tx({ amountCents: 500, categoryId: alpha.id }),
      ],
      [beta, alpha]
    );
    // Equal subtotals → alphabetical fallback decides order.
    expect(result.expenseGroups[0].category?.name).toBe("Alpha");
    expect(result.expenseGroups[1].category?.name).toBe("Beta");
  });

  it("unknown category ids degrade to a null-category group, not a crash", () => {
    const result = groupTransactionsByCategory([tx({ categoryId: "ghost" })], []);
    expect(result.expenseGroups[0].category).toBeNull();
    expect(result.expenseTotalCents).toBe(100);
  });

  it("empty input yields empty groups and zero totals", () => {
    const result = groupTransactionsByCategory([], []);
    expect(result.expenseGroups).toEqual([]);
    expect(result.incomeGroups).toEqual([]);
    expect(result.expenseTotalCents).toBe(0);
    expect(result.incomeTotalCents).toBe(0);
  });
});
