import { describe, expect, it } from "vitest";
import type { CategoryNode } from "@/types/models";
import {
  findNewOverspendCrossings,
  sameOverspendCrossings,
  type OverspendCrossing,
  type OverspendTransaction,
} from "./overspendProjection";

const MONTH = "2026-10";

let seq = 0;
function node(overrides: Partial<CategoryNode> = {}): CategoryNode {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
    name: `Node ${seq}`,
    icon: "tag",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    ...overrides,
  };
}

let txSeq = 0;
function tx(
  categoryId: string,
  amountCents: number,
  overrides: Partial<OverspendTransaction> = {}
): OverspendTransaction {
  txSeq += 1;
  return {
    id: `10000000-0000-4000-8000-${String(txSeq).padStart(12, "0")}`,
    amountCents,
    date: `${MONTH}-10`,
    type: "expense",
    categoryId,
    ...overrides,
  };
}

function project(input: {
  nodes?: CategoryNode[];
  rows?: OverspendTransaction[];
  cap?: number | null;
  amount: number;
  categoryId?: string | null;
  date?: string;
  type?: "expense" | "income" | "transfer";
  original?: OverspendTransaction | null;
}): OverspendCrossing[] {
  return findNewOverspendCrossings({
    nodes: input.nodes ?? [],
    monthTransactions: input.rows ?? [],
    monthBudgetCents: input.cap ?? 0,
    proposal: {
      amountCents: input.amount,
      date: input.date ?? `${MONTH}-20`,
      categoryId: input.categoryId ?? null,
      type: input.type ?? "expense",
    },
    original: input.original ?? null,
  });
}

describe("findNewOverspendCrossings — month boundary", () => {
  it("does not warn while the month stays under its cap", () => {
    expect(project({ cap: 100_000, rows: [tx("a", 50_000)], amount: 40_000 })).toEqual([]);
  });

  it("does not warn when the save lands exactly at the cap", () => {
    expect(project({ cap: 100_000, rows: [tx("a", 50_000)], amount: 50_000 })).toEqual([]);
  });

  it("warns when the save moves the month from exactly at the cap to over", () => {
    const crossings = project({
      cap: 100_000,
      rows: [tx("a", 100_000)],
      amount: 100,
    });
    expect(crossings).toEqual([
      {
        kind: "month",
        month: MONTH,
        capCents: 100_000,
        afterCents: 100_100,
        overageCents: 100,
      },
    ]);
  });

  it("does not warn when the month is already over", () => {
    expect(project({ cap: 100_000, rows: [tx("a", 120_000)], amount: 5_000 })).toEqual([]);
  });

  it("treats a missing, null or zero month cap as uncapped", () => {
    expect(project({ cap: null, rows: [], amount: 500_000 })).toEqual([]);
    expect(project({ cap: 0, rows: [], amount: 500_000 })).toEqual([]);
  });

  it("ignores income, transfers, tombstones and rows from other months", () => {
    const crossings = project({
      cap: 500,
      rows: [
        tx("a", 50_000, { type: "income" }),
        tx("a", 50_000, { type: "transfer" }),
        tx("a", 50_000, { isDeleted: true }),
        tx("a", 50_000, { date: "2026-09-30" }),
      ],
      amount: 1_000,
    });
    expect(crossings).toHaveLength(1);
    expect(crossings[0]).toMatchObject({
      kind: "month",
      afterCents: 1_000,
      overageCents: 500,
    });
  });

  it("uses the proposal date's month, not the month of other rows", () => {
    const crossings = project({
      cap: 10_000,
      rows: [
        tx("a", 9_000, { date: "2026-09-30" }),
        tx("a", 9_500, { date: `${MONTH}-02` }),
      ],
      amount: 1_000,
      date: `${MONTH}-03`,
    });
    expect(crossings[0]).toMatchObject({ afterCents: 10_500, overageCents: 500 });
  });

  it("never projects a warning for income or transfer edits", () => {
    expect(project({ cap: 1_000, amount: 50_000, type: "income" })).toEqual([]);
    expect(project({ cap: 1_000, amount: 50_000, type: "transfer" })).toEqual([]);
  });

  it("rejects fractional cents", () => {
    expect(() => project({ cap: 1_000, amount: 10.5 })).toThrow(RangeError);
  });
});

describe("findNewOverspendCrossings — category targets", () => {
  it("warns for a category whose target is newly crossed", () => {
    const food = node({ name: "Food" });
    const fuel = node({
      name: "Fuel",
      parentId: food.id,
      monthlyBudgetCapCents: 40_000,
    });
    const crossings = project({
      nodes: [food, fuel],
      rows: [tx(fuel.id, 38_000)],
      amount: 5_000,
      categoryId: fuel.id,
    });
    expect(crossings).toEqual([
      {
        kind: "category",
        categoryId: food.id,
        name: "Food",
        month: MONTH,
        capCents: 40_000,
        afterCents: 43_000,
        overageCents: 3_000,
      },
      {
        kind: "category",
        categoryId: fuel.id,
        name: "Fuel",
        month: MONTH,
        capCents: 40_000,
        afterCents: 43_000,
        overageCents: 3_000,
      },
    ]);
  });

  it("does not warn at exact equality or when already over", () => {
    const fuel = node({ name: "Fuel", monthlyBudgetCapCents: 40_000 });
    expect(
      project({
        nodes: [fuel],
        rows: [tx(fuel.id, 39_000)],
        amount: 1_000,
        categoryId: fuel.id,
      })
    ).toEqual([]);
    expect(
      project({
        nodes: [fuel],
        rows: [tx(fuel.id, 45_000)],
        amount: 5_000,
        categoryId: fuel.id,
      })
    ).toEqual([]);
  });

  it("warns for a newly crossed ancestor even when the child target is fine", () => {
    const transport = node({ name: "Transport", monthlyBudgetCapCents: 60_000 });
    const fuel = node({
      name: "Fuel",
      parentId: transport.id,
      monthlyBudgetCapCents: 100_000,
    });
    const crossings = project({
      nodes: [transport, fuel],
      rows: [tx(fuel.id, 58_000)],
      amount: 3_000,
      categoryId: fuel.id,
    });
    expect(crossings.map((crossing) => crossing.kind)).toEqual(["category"]);
    expect(crossings[0]).toMatchObject({
      kind: "category",
      categoryId: transport.id,
      name: "Transport",
      overageCents: 1_000,
    });
  });

  it("warns for parent and child together without combining their overages", () => {
    const food = node({ name: "Food", monthlyBudgetCapCents: 41_000 });
    const groceries = node({
      name: "Groceries",
      parentId: food.id,
      monthlyBudgetCapCents: 40_000,
    });
    const crossings = project({
      nodes: [food, groceries],
      rows: [tx(groceries.id, 38_000)],
      cap: 40_000,
      amount: 5_000,
      categoryId: groceries.id,
    });
    expect(crossings).toHaveLength(3);
    expect(crossings[0]).toMatchObject({ kind: "month", overageCents: 3_000 });
    expect(crossings[1]).toMatchObject({
      kind: "category",
      categoryId: food.id,
      overageCents: 2_000,
    });
    expect(crossings[2]).toMatchObject({
      kind: "category",
      categoryId: groceries.id,
      overageCents: 3_000,
    });
  });

  it("derives an uncapped parent's effective cap from its children", () => {
    const food = node({ name: "Food" });
    const groceries = node({
      name: "Groceries",
      parentId: food.id,
      monthlyBudgetCapCents: 50_000,
    });
    const crossings = project({
      nodes: [food, groceries],
      rows: [],
      amount: 60_000,
      categoryId: food.id,
    });
    expect(crossings).toEqual([
      {
        kind: "category",
        categoryId: food.id,
        name: "Food",
        month: MONTH,
        capCents: 50_000,
        afterCents: 60_000,
        overageCents: 10_000,
      },
    ]);
  });

  it("never treats Uncategorized or a zero target as a category limit", () => {
    const uncategorized = node({
      name: "Uncategorized",
      monthlyBudgetCapCents: 0,
    });
    const zero = node({ name: "Zero", monthlyBudgetCapCents: 0 });
    expect(
      project({
        nodes: [uncategorized, zero],
        cap: 1_000,
        amount: 2_000,
        categoryId: uncategorized.id,
      })
    ).toEqual([
      {
        kind: "month",
        month: MONTH,
        capCents: 1_000,
        afterCents: 2_000,
        overageCents: 1_000,
      },
    ]);
    expect(
      project({
        nodes: [uncategorized, zero],
        amount: 2_000,
        categoryId: null,
      })
    ).toEqual([]);
  });
});

describe("findNewOverspendCrossings — edits", () => {
  it("removes the original contribution before projecting an increase", () => {
    const food = node({ name: "Food", monthlyBudgetCapCents: 100_000 });
    const original = tx(food.id, 60_000);
    const crossings = project({
      nodes: [food],
      rows: [original, tx(food.id, 30_000)],
      cap: 100_000,
      amount: 75_000,
      categoryId: food.id,
      original,
    });
    expect(crossings).toEqual([
      {
        kind: "month",
        month: MONTH,
        capCents: 100_000,
        afterCents: 105_000,
        overageCents: 5_000,
      },
      {
        kind: "category",
        categoryId: food.id,
        name: "Food",
        month: MONTH,
        capCents: 100_000,
        afterCents: 105_000,
        overageCents: 5_000,
      },
    ]);
  });

  it("does not double-count the original into a false crossing", () => {
    const food = node({ name: "Food", monthlyBudgetCapCents: 100_000 });
    const original = tx(food.id, 60_000);
    expect(
      project({
        nodes: [food],
        rows: [original, tx(food.id, 20_000)],
        cap: 100_000,
        amount: 50_000,
        categoryId: food.id,
        original,
      })
    ).toEqual([]);
  });

  it("does not warn when an already-over edit reduces spending", () => {
    const food = node({ name: "Food", monthlyBudgetCapCents: 100_000 });
    const original = tx(food.id, 60_000);
    expect(
      project({
        nodes: [food],
        rows: [original, tx(food.id, 60_000)],
        cap: 100_000,
        amount: 30_000,
        categoryId: food.id,
        original,
      })
    ).toEqual([]);
  });

  it("does not warn when nothing material changes", () => {
    const food = node({ name: "Food", monthlyBudgetCapCents: 100_000 });
    const original = tx(food.id, 60_000);
    expect(
      project({
        nodes: [food],
        rows: [original],
        cap: 100_000,
        amount: 60_000,
        categoryId: food.id,
        original,
      })
    ).toEqual([]);
  });

  it("uses the destination month when an edit moves the date", () => {
    const food = node({ name: "Food", monthlyBudgetCapCents: 40_000 });
    const original = tx(food.id, 50_000, { date: "2026-09-12" });
    const destination = tx(food.id, 1_000, { date: `${MONTH}-02` });
    const crossings = project({
      nodes: [food],
      rows: [destination],
      cap: 40_000,
      amount: 50_000,
      date: `${MONTH}-12`,
      categoryId: null,
      original,
    });
    expect(crossings).toEqual([
      {
        kind: "month",
        month: MONTH,
        capCents: 40_000,
        afterCents: 51_000,
        overageCents: 11_000,
      },
    ]);
  });

  it("warns at the destination category when an edit moves categories", () => {
    const food = node({ name: "Food", monthlyBudgetCapCents: 100_000 });
    const transport = node({ name: "Transport", monthlyBudgetCapCents: 40_000 });
    const original = tx(food.id, 50_000);
    const crossings = project({
      nodes: [food, transport],
      rows: [original],
      amount: 50_000,
      categoryId: transport.id,
      original,
    });
    expect(crossings).toEqual([
      {
        kind: "category",
        categoryId: transport.id,
        name: "Transport",
        month: MONTH,
        capCents: 40_000,
        afterCents: 50_000,
        overageCents: 10_000,
      },
    ]);
  });
});

describe("sameOverspendCrossings", () => {
  it("compares the warning material, not array identity", () => {
    const food = node({ name: "Food", monthlyBudgetCapCents: 40_000 });
    const first = project({
      nodes: [food],
      rows: [tx(food.id, 39_000)],
      amount: 5_000,
      categoryId: food.id,
    });
    const second = project({
      nodes: [food],
      rows: [tx(food.id, 39_000)],
      amount: 5_000,
      categoryId: food.id,
    });
    expect(sameOverspendCrossings(first, second)).toBe(true);
    expect(
      sameOverspendCrossings(first, [
        ...second,
        {
          kind: "month",
          month: MONTH,
          capCents: 1,
          afterCents: 2,
          overageCents: 1,
        },
      ])
    ).toBe(false);
  });
});
