import { beforeEach, describe, expect, it } from "vitest";
import type { Cents } from "@/types/models";
import { SchemaValidationError } from "@/utils/validation";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
});

describe("budget configs (TECH §7 budgets)", () => {
  it("returns null before any budget is set", async () => {
    expect(await repo.getBudgetForMonth("2026-08")).toBeNull();
  });

  it("set creates a stamped record; get reads it back", async () => {
    const created = await repo.setMonthlyBudget({
      monthYear: "2026-08",
      totalBudgetCapCents: 250000,
      dailyBurnCapCents: 8500,
      paydayStartDay: 1,
    });
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.version).toBe(1);
    expect(await repo.getBudgetForMonth("2026-08")).toEqual(created);
  });

  it("upsert merges into the SAME row — one row per monthYear, ever", async () => {
    const first = await repo.setMonthlyBudget({
      monthYear: "2026-08",
      totalBudgetCapCents: 250000,
    });
    const second = await repo.setMonthlyBudget({
      monthYear: "2026-08",
      totalBudgetCapCents: 260000,
      dailyBurnCapCents: 9000,
    });

    expect(second.id).toBe(first.id); // same physical row
    expect(second.version).toBe(first.version + 1);
    expect(second.totalBudgetCapCents).toBe(260000);
    expect(second.dailyBurnCapCents).toBe(9000);

    const db = (await import("@/services/storage/DexieDatabase")).getDatabase();
    const allRowsForMonth = await db.budgets.where("monthYear").equals("2026-08").toArray();
    expect(allRowsForMonth).toHaveLength(1);
  });

  it("rejects malformed month keys, float caps and out-of-range payday", async () => {
    await expect(
      repo.setMonthlyBudget({ monthYear: "2026-13", totalBudgetCapCents: 100 })
    ).rejects.toBeInstanceOf(SchemaValidationError);
    await expect(
      repo.setMonthlyBudget({
        monthYear: "2026-08",
        totalBudgetCapCents: 100.5,
      })
    ).rejects.toBeInstanceOf(SchemaValidationError);
    await expect(
      repo.setMonthlyBudget({
        monthYear: "2026-08",
        totalBudgetCapCents: 100,
        paydayStartDay: 32,
      })
    ).rejects.toBeInstanceOf(SchemaValidationError);
  });
});

describe("daily spend aggregation (PRD FR-CAL-03/05)", () => {
  it("folds expense-only, live-only totals per exact date string", async () => {
    const cat = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";

    const seed = (overrides: {
      date?: string;
      amountCents?: number;
      type?: "expense" | "income" | "transfer";
    }) =>
      repo.addTransaction({
        amountCents: 1000,
        type: "expense",
        date: "2026-08-10",
        categoryId: cat,
        isRecurring: false,
        ...overrides,
      });

    await seed({ date: "2026-08-01", amountCents: 500 });
    await seed({ date: "2026-08-01", amountCents: 700 });
    await seed({ date: "2026-08-31", amountCents: 12300 });
    await seed({ date: "2026-07-31", amountCents: 999999 }); // previous month
    await seed({ date: "2026-09-01", amountCents: 42 }); // next month
    const income = await seed({
      date: "2026-08-15",
      amountCents: 50000,
      type: "income",
    });
    const transfer = await seed({
      date: "2026-08-15",
      amountCents: 2000,
      type: "transfer",
    });
    void income;
    void transfer;
    const doomed = await seed({ date: "2026-08-20", amountCents: 8000 });
    await repo.deleteTransaction(doomed.id);

    const summary = await repo.getDailySpendSummary("2026-08");
    expect(summary).toEqual({
      "2026-08-01": 1200,
      "2026-08-31": 12300,
    });
  });

  it("property: matches a naive fold across 500 randomized transactions", async () => {
    // mulberry32 seeded PRNG — deterministic
    let s = 0x1a2b3c4d;
    const random = (): number => {
      s |= 0;
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const intBetween = (lo: number, hi: number): number =>
      lo + Math.floor(random() * (hi - lo + 1));

    const naive: Record<string, Cents> = {};
    const months = ["2026-06", "2026-07", "2026-08"];
    const targetMonth = months[2]!;

    for (let i = 0; i < 500; i++) {
      const month = months[intBetween(0, 2)]!;
      const day = String(intBetween(1, 28)).padStart(2, "0");
      const date = `${month}-${day}`;
      const roll = random();
      const type = roll < 0.75 ? "expense" : roll < 0.9 ? "income" : "transfer";
      const amountCents = intBetween(1, 250000);

      const tx = await repo.addTransaction({
        amountCents,
        type,
        date,
        categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
        isRecurring: false,
      });

      if (random() < 0.12) {
        await repo.deleteTransaction(tx.id); // tombstone some
        continue;
      }
      if (
        month === targetMonth &&
        type === "expense"
      ) {
        naive[date] = (naive[date] ?? 0) + amountCents;
      }
    }

    const summary = await repo.getDailySpendSummary(targetMonth);
    expect(summary).toEqual(naive);
  }, 60000);

  it("rejects malformed month keys instead of returning silent empties", async () => {
    await expect(repo.getDailySpendSummary("august")).rejects.toBeInstanceOf(
      SchemaValidationError
    );
  });
});
