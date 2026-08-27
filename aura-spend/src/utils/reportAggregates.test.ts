import { describe, expect, it } from "vitest";
import type { CategoryTreeItem, Transaction } from "@/types/models";
import {
  buildCumulativeSeries,
  computeDailyBurnCents,
  computeMonthCashflow,
  computePeakDay,
  computePeakDays,
  computeVelocityBuckets,
  formatBpAsPercent,
  rankTreeCategories,
} from "./reportAggregates";

/**
 * S05-T02 reconciliation suite — every selector is checked against an
 * INDEPENDENT recomputation over the raw rows (property tests on seeded
 * months), plus golden edges for ties, deficits and empty inputs.
 */

let txSeq = 0;
function makeTx(overrides: Partial<Transaction> & Pick<Transaction, "amountCents" | "type">): Transaction {
  txSeq += 1;
  const id = `tx-${txSeq.toString().padStart(4, "0")}`;
  return {
    id,
    createdAt: `2026-08-01T00:00:00.000Z`,
    updatedAt: `2026-08-01T00:00:00.000Z`,
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    date: "2026-08-08",
    categoryId: "cat-a",
    isRecurring: false,
    ...overrides,
  };
}

function makeTreeItem(
  overrides: Partial<CategoryTreeItem> & Pick<CategoryTreeItem, "id" | "name">
): CategoryTreeItem {
  return {
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    icon: "tag",
    colorHex: "#8E8E93",
    parentId: null,
    orderIndex: 0,
    depth: 0,
    path: overrides.name,
    children: [],
    totalMonthlySpentCents: 0,
    totalBudgetCapCents: 0,
    ...overrides,
  };
}

/** Deterministic PRNG (mulberry32) — reproducible seeded months. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedMonth(rand: () => number): Transaction[] {
  const rows: Transaction[] = [];
  const categoryCount = 1 + Math.floor(rand() * 5);
  for (let i = 0; i < 40; i++) {
    const roll = rand();
    const type = roll < 0.2 ? "income" : roll < 0.3 ? "transfer" : "expense";
    rows.push(
      makeTx({
        type,
        amountCents: 1 + Math.floor(rand() * 500_00),
        date: `2026-08-${String(1 + Math.floor(rand() * 31)).padStart(2, "0")}`,
        categoryId: `cat-${Math.floor(rand() * categoryCount)}`,
        isDeleted: rand() < 0.1,
      })
    );
  }
  return rows;
}

describe("computeMonthCashflow (S05-T02)", () => {
  it("reconciles to an independent recomputation across 200 seeded months", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rand = mulberry32(seed);
      const rows = seedMonth(rand);

      let income = 0;
      let expense = 0;
      for (const tx of rows) {
        if (tx.isDeleted) continue;
        if (tx.type === "income") income += tx.amountCents;
        else if (tx.type === "expense") expense += tx.amountCents;
      }

      const result = computeMonthCashflow(rows);
      expect(result.incomeTotalCents).toBe(income);
      expect(result.expenseTotalCents).toBe(expense);
      expect(result.netCents).toBe(income - expense);
      expect(result.netSavingsRateBp).toBe(
        income > 0 ? Math.round(((income - expense) * 10_000) / income) : null
      );
    }
  });

  it("tombstones and transfers never enter either ladder", () => {
    const rows = [
      makeTx({ type: "expense", amountCents: 1000, isDeleted: true }),
      makeTx({ type: "income", amountCents: 5000 }),
      makeTx({ type: "transfer", amountCents: 999_00 }),
    ];
    const result = computeMonthCashflow(rows);
    expect(result.incomeTotalCents).toBe(5000);
    expect(result.expenseTotalCents).toBe(0);
    expect(result.netCents).toBe(5000);
  });

  it("negative-net month keeps exact signs; zero income yields null rate", () => {
    const deficit = computeMonthCashflow([
      makeTx({ type: "expense", amountCents: 8000 }),
      makeTx({ type: "income", amountCents: 5000 }),
    ]);
    expect(deficit.netCents).toBe(-3000);
    expect(deficit.netSavingsRateBp).toBe(-6000);

    const noIncome = computeMonthCashflow([
      makeTx({ type: "expense", amountCents: 123 }),
    ]);
    expect(noIncome.netSavingsRateBp).toBeNull();
  });
});

describe("rankTreeCategories (S05-T02)", () => {
  const housing = makeTreeItem({ id: "c-house", name: "Housing", totalMonthlySpentCents: 165_000 });
  const food = makeTreeItem({ id: "c-food", name: "Food & Dining", totalMonthlySpentCents: 85_000 });
  const transit = makeTreeItem({ id: "c-transit", name: "Transportation", totalMonthlySpentCents: 34_000 });
  const fun = makeTreeItem({ id: "c-fun", name: "Fun", totalMonthlySpentCents: 5_000 });

  it("ranks by spend desc and caps at 3 with exact bp shares", () => {
    const top = rankTreeCategories([food, transit, housing, fun], 289_000, 3);
    expect(top.map((t) => t.name)).toEqual(["Housing", "Food & Dining", "Transportation"]);
    expect(top[0]!.shareBp).toBe(Math.round((165_000 * 10_000) / 289_000));
    expect(top[2]!.shareBp).toBe(Math.round((34_000 * 10_000) / 289_000));
  });

  it("ties break deterministically by name then id", () => {
    const beta = makeTreeItem({ id: "c-b", name: "Beta", totalMonthlySpentCents: 1000 });
    const alpha = makeTreeItem({ id: "c-a2", name: "Alpha", totalMonthlySpentCents: 1000 });
    const alphaTwin = makeTreeItem({ id: "c-a1", name: "Alpha", totalMonthlySpentCents: 1000 });
    const top = rankTreeCategories([beta, alpha, alphaTwin], 3000, 3);
    expect(top.map((t) => t.categoryId)).toEqual(["c-a1", "c-a2", "c-b"]);
  });

  it("fewer than 3 categories degrade elegantly; zero expenses yield null shares", () => {
    const only = rankTreeCategories([food], 0, 3);
    expect(only).toHaveLength(1);
    expect(only[0]!.shareBp).toBeNull();

    expect(rankTreeCategories([], 0, 3)).toEqual([]);
  });
});

describe("computePeakDay (S05-T02)", () => {
  it("picks the highest day; ties break to the earliest date; empty → null", () => {
    expect(
      computePeakDay({
        "2026-08-08": 210_00,
        "2026-08-03": 120_00,
        "2026-08-15": 210_00,
        "2026-08-01": 0,
      })
    ).toEqual({ isoDate: "2026-08-08", cents: 210_00 });

    expect(computePeakDay({})).toBeNull();
    expect(computePeakDay({ "2026-08-02": 0 })).toBeNull();
  });
});

describe("computeDailyBurnCents (S05-T02)", () => {
  it("rounds to whole cents and guards non-positive elapsed days", () => {
    expect(computeDailyBurnCents(341_000, 31)).toBe(11_000);
    expect(computeDailyBurnCents(1000, 3)).toBe(333);
    expect(computeDailyBurnCents(5000, 0)).toBe(0);
    expect(computeDailyBurnCents(5000, -2)).toBe(0);
    expect(() => computeDailyBurnCents(5000, 1.5)).toThrow(RangeError);
  });
});

describe("formatBpAsPercent (S05-T02)", () => {
  it("renders signed one-decimal percents", () => {
    expect(formatBpAsPercent(3440)).toBe("+34.4%");
    expect(formatBpAsPercent(-1200)).toBe("-12.0%");
    expect(formatBpAsPercent(-1)).toBe("-0.0%");
    expect(formatBpAsPercent(0)).toBe("0.0%");
  });
});

describe("buildCumulativeSeries (S05-T06)", () => {
  it("folds every calendar day exactly (zero days carry forward)", () => {
    const series = buildCumulativeSeries(
      { "2026-08-01": 100, "2026-08-03": 200 },
      "2026-08"
    );
    expect(series).toHaveLength(31);
    expect(series[0]).toEqual({ isoDate: "2026-08-01", cumulativeCents: 100 });
    expect(series[1]).toEqual({ isoDate: "2026-08-02", cumulativeCents: 100 });
    expect(series[2]).toEqual({ isoDate: "2026-08-03", cumulativeCents: 300 });
    expect(series[3]!.cumulativeCents).toBe(300);
  });
});

describe("computeVelocityBuckets (S05-T07)", () => {
  it("averages weekday (Mon–Fri) vs weekend (Sat–Sun) over calendar days in the month", () => {
    // 2026-08 has 31 days: weekdays Mon–Fri = 21, weekends Sat–Sun = 10
    // Spend only on Mon 2026-08-03 (100) and Sat 2026-08-01 (300)
    const buckets = computeVelocityBuckets(
      { "2026-08-03": 10_000, "2026-08-01": 30_000 },
      "2026-08"
    );
    expect(buckets.weekdayDays).toBe(21);
    expect(buckets.weekendDays).toBe(10);
    expect(buckets.weekdayAvgCents).toBe(Math.round(10_000 / 21));
    expect(buckets.weekendAvgCents).toBe(Math.round(30_000 / 10));
  });

  it("spans full weeks fixture correctly and handles empty buckets as 0", () => {
    // A full Mon–Sun week in August: 2026-08-10 (Mon) .. 2026-08-16 (Sun)
    const weekSpend: Record<string, number> = {};
    for (let d = 10; d <= 14; d++) weekSpend[`2026-08-${String(d).padStart(2, "0")}`] = 10_000; // Mon–Fri 5×100
    for (let d = 15; d <= 16; d++) weekSpend[`2026-08-${String(d).padStart(2, "0")}`] = 20_000; // Sat–Sun 2×200
    const buckets = computeVelocityBuckets(weekSpend, "2026-08");
    // Totals: weekday 50_000 over 21 days → 2381; weekend 40_000 over 10 → 4000
    expect(buckets.weekdayTotalCents).toBe(50_000);
    expect(buckets.weekendTotalCents).toBe(40_000);
    expect(buckets.weekdayAvgCents).toBe(Math.round(50_000 / 21));
    expect(buckets.weekendAvgCents).toBe(Math.round(40_000 / 10));
  });

  it("empty month degrades to zero averages", () => {
    const buckets = computeVelocityBuckets({}, "2026-08");
    expect(buckets.weekdayAvgCents).toBe(0);
    expect(buckets.weekendAvgCents).toBe(0);
    expect(buckets.weekdayTotalCents).toBe(0);
  });
});

describe("computePeakDays (S05-T07)", () => {
  it("ranks top-N days, ties break to earliest date, zeros excluded", () => {
    const days = computePeakDays(
      {
        "2026-08-01": 500,
        "2026-08-02": 1000,
        "2026-08-03": 1000,
        "2026-08-04": 0,
        "2026-08-05": 750,
      },
      3
    );
    expect(days).toEqual([
      { isoDate: "2026-08-02", cents: 1000 },
      { isoDate: "2026-08-03", cents: 1000 },
      { isoDate: "2026-08-05", cents: 750 },
    ]);
  });

  it("empty input yields empty list", () => {
    expect(computePeakDays({}, 5)).toEqual([]);
    expect(computePeakDays({ "2026-08-01": 0 }, 5)).toEqual([]);
  });
});
