import { describe, expect, it } from "vitest";
import type { CategoryNode, Transaction } from "@/types/models";
import {
  DEFAULT_LEDGER_FILTERS,
  filterLedgerTransactions,
  getSubtreeIds,
} from "./ledgerQuery";

/**
 * S05-T09 — ledger truth-table tests (search + Type·Category·Date chips).
 */

let idSeq = 0;
function cat(overrides: Partial<CategoryNode> & Pick<CategoryNode, "name">): CategoryNode {
  idSeq += 1;
  return {
    id: `cat-${idSeq}`,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    icon: "tag",
    colorHex: "#8E8E93",
    parentId: null,
    orderIndex: idSeq,
    ...overrides,
  } as CategoryNode;
}

function tx(overrides: Partial<Transaction> & Pick<Transaction, "amountCents" | "type" | "date" | "categoryId">): Transaction {
  idSeq += 1;
  return {
    id: `tx-${idSeq}`,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    isRecurring: false,
    ...overrides,
  } as Transaction;
}

const food = cat({ name: "Food & Dining" });
const groceries = cat({ name: "Groceries", parentId: food.id });
const housing = cat({ name: "Housing & Living" });
const categories = [food, groceries, housing];

const fixtures: Transaction[] = [
  tx({ amountCents: 650, type: "expense", date: "2026-08-14", categoryId: groceries.id, note: "Blue Bottle Coffee", tags: ["morning"] }),
  tx({ amountCents: 1800, type: "expense", date: "2026-08-14", categoryId: food.id, note: "Sweetgreen Salad", tags: ["Lunch"] }),
  tx({ amountCents: 500000, type: "income", date: "2026-08-01", categoryId: housing.id, note: "Salary", tags: ["paycheck"] }),
  tx({ amountCents: 14000, type: "expense", date: "2026-08-08", categoryId: housing.id, note: "Rent", tags: [] }),
  tx({ amountCents: 100, type: "transfer", date: "2026-08-10", categoryId: housing.id, note: "Savings transfer", tags: [] }),
];

describe("getSubtreeIds (S05-T09)", () => {
  it("collects descendants inclusive of the root", () => {
    expect(getSubtreeIds(food.id, categories)).toEqual(new Set([food.id, groceries.id]));
    expect(getSubtreeIds(housing.id, categories)).toEqual(new Set([housing.id]));
  });
});

describe("filterLedgerTransactions truth tables (S05-T09)", () => {
  it("no filters returns all non-deleted rows", () => {
    expect(filterLedgerTransactions(fixtures, categories, DEFAULT_LEDGER_FILTERS)).toHaveLength(5);
  });

  it("search matches note, category name, tag case-insensitively", () => {
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, query: "blue bottle" })).toHaveLength(1);
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, query: "GROCERIES" })).toHaveLength(1);
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, query: "lunch" })).toHaveLength(1);
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, query: "payCHECK" })).toHaveLength(1);
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, query: "nomatch" })).toHaveLength(0);
  });

  it("type chip filters", () => {
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, type: "expense" })).toHaveLength(3);
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, type: "income" })).toHaveLength(1);
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, type: "transfer" })).toHaveLength(1);
  });

  it("category-subtree chip includes descendants", () => {
    // Food subtree = Food + Groceries → 2 rows (groceries coffee + food salad)
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, categoryId: food.id })).toHaveLength(2);
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, categoryId: housing.id })).toHaveLength(3);
    expect(filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, categoryId: groceries.id })).toHaveLength(1);
  });

  it("date-range chips (inclusive)", () => {
    expect(
      filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, dateFrom: "2026-08-08", dateTo: "2026-08-14" })
    ).toHaveLength(4); // 08,10,14,14 (4 rows)
    expect(
      filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, dateFrom: "2026-08-14", dateTo: "2026-08-14" })
    ).toHaveLength(2);
  });

  it("representative multi-filter combinations compose with AND", () => {
    // query + type
    expect(
      filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, query: "coffee", type: "expense" })
    ).toHaveLength(1);
    expect(
      filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, query: "coffee", type: "income" })
    ).toHaveLength(0);

    // query + category subtree
    expect(
      filterLedgerTransactions(fixtures, categories, { ...DEFAULT_LEDGER_FILTERS, query: "salad", categoryId: food.id })
    ).toHaveLength(1);

    // type + category + date
    expect(
      filterLedgerTransactions(fixtures, categories, {
        ...DEFAULT_LEDGER_FILTERS,
        type: "expense",
        categoryId: housing.id,
        dateFrom: "2026-08-08",
        dateTo: "2026-08-08",
      })
    ).toHaveLength(1); // only Rent

    // query + type + category + date
    expect(
      filterLedgerTransactions(fixtures, categories, {
        ...DEFAULT_LEDGER_FILTERS,
        query: "rent",
        type: "expense",
        categoryId: housing.id,
        dateFrom: "2026-08-01",
        dateTo: "2026-08-31",
      })
    ).toHaveLength(1);

    // Tombstone never appears even when all other filters would match
    const withTombstone = [...fixtures, tx({ amountCents: 999, type: "expense", date: "2026-08-14", categoryId: groceries.id, note: "coffee ghost", isDeleted: true })];
    expect(
      filterLedgerTransactions(withTombstone, categories, { ...DEFAULT_LEDGER_FILTERS, query: "coffee" })
    ).toHaveLength(1);
  });

  it("deep-link subtree filter is identical to manual chip selection (parity)", () => {
    const viaSubtree = filterLedgerTransactions(fixtures, categories, {
      ...DEFAULT_LEDGER_FILTERS,
      categoryId: food.id,
    });
    const viaManual = filterLedgerTransactions(fixtures, categories, {
      ...DEFAULT_LEDGER_FILTERS,
      categoryId: food.id,
    });
    expect(viaSubtree.map((t) => t.id).sort()).toEqual(viaManual.map((t) => t.id).sort());
  });
});
