import { beforeEach, describe, expect, it } from "vitest";
import {
  CurrencyConversionError,
  DexieRepository,
} from "@/services/storage/DexieRepository";
import {
  getDatabase,
  resetDatabaseForTests,
} from "@/services/storage/DexieDatabase";
import { parseCurrencyRate } from "@/utils/money";
import type { CurrencyCode } from "@/types/models";

let repo: DexieRepository;
let categoryId: string;

async function convert(to: CurrencyCode, rateText = "2") {
  const settings = await repo.getSettings();
  const input = { from: settings.currencyCode, to, rate: parseCurrencyRate(rateText)! };
  const preview = await repo.previewCurrencyConversion(input);
  return repo.convertVaultCurrency({ ...input, expectedSnapshot: preview.snapshot });
}

async function seedVault(): Promise<void> {
  const category = await repo.addCategoryNode({
    name: "Groceries",
    icon: "cart",
    colorHex: "#10b981",
    parentId: null,
    orderIndex: 0,
    monthlyBudgetCapCents: 10000,
  });
  categoryId = category.id;

  await repo.addTransaction({
    amountCents: 1000,
    type: "expense",
    date: "2026-10-01",
    categoryId,
    isRecurring: false,
  });
  const deleted = await repo.addTransaction({
    amountCents: 500,
    type: "expense",
    date: "2026-10-02",
    categoryId,
    isRecurring: false,
  });
  await repo.deleteTransaction(deleted.id);
  await repo.addTransaction({
    amountCents: 2500,
    type: "income",
    date: "2026-10-03",
    categoryId,
    isRecurring: false,
  });
  await repo.setMonthlyBudget({
    monthYear: "2026-10",
    totalBudgetCapCents: 50000,
    dailyBurnCapCents: 2000,
  });
  await repo.addBill({
    title: "Internet",
    icon: "wifi",
    colorHex: "#3b82f6",
    amountCents: 3000,
    frequency: "monthly",
    nextDueDate: "2026-11-01",
    autoLog: false,
    isActive: true,
    categoryId,
  });
}

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.getSettings();
  await seedVault();
});

describe("currency re-denomination (issue #28, model a)", () => {
  it("summarizes row counts including tombstones", async () => {
    const summary = await repo.getCurrencyAmountSummary();
    expect(summary).toEqual({
      transactionCount: 3,
      liveTransactionCount: 2,
      categoryCapCount: 1,
      budgetCount: 1,
      billCount: 1,
    });
  });

  it("previews exact before/after totals and refuses a stale source", async () => {
    await expect(
      repo.previewCurrencyConversion({
        from: "USD",
        to: "EUR",
        rate: parseCurrencyRate("1.5")!,
      })
    ).rejects.toBeInstanceOf(CurrencyConversionError);

    const preview = await repo.previewCurrencyConversion({
      from: "INR",
      to: "USD",
      rate: parseCurrencyRate("1.5")!,
    });

    expect(preview.rate).toBe("1.5");
    expect(preview.allTransactions).toEqual({
      count: 3,
      beforeCents: 4000,
      afterCents: 6000,
    });
    expect(preview.liveTransactions).toEqual({
      count: 2,
      beforeCents: 3500,
      afterCents: 5250,
    });
    expect(preview.categoryCaps).toEqual({
      count: 1,
      beforeCents: 10000,
      afterCents: 15000,
    });
    expect(preview.budgets).toEqual({
      count: 1,
      beforeCents: 52000,
      afterCents: 78000,
    });
    expect(preview.bills).toEqual({
      count: 1,
      beforeCents: 3000,
      afterCents: 4500,
    });
    expect(preview.totalBeforeCents).toBe(69000);
    expect(preview.totalAfterCents).toBe(103500);
    expect(preview.zeroedCount).toBe(0);
  });

  it("converts every amount-bearing row atomically and records the audit", async () => {
    const transactions = await getDatabase().transactions.toArray();
    const deletedRow = transactions.find((row) => row.isDeleted)!;

    const input = {
      from: "INR" as const,
      to: "USD" as const,
      rate: parseCurrencyRate("2")!,
    };
    const preview = await repo.previewCurrencyConversion(input);
    const result = await repo.convertVaultCurrency({
      ...input,
      expectedSnapshot: preview.snapshot,
    });

    expect(result.settings.currencyCode).toBe("USD");
    expect(result.settings.lastCurrencyConversion).toMatchObject({
      from: "INR",
      to: "USD",
      rate: "2",
      transactionCount: 3,
      categoryCapCount: 1,
      budgetCount: 1,
      billCount: 1,
      totalBeforeCents: 69000,
      totalAfterCents: 138000,
    });

    const liveRows = await getDatabase().transactions.toArray();
    expect(
      liveRows.filter((row) => !row.isDeleted).every((row) => row.version === 2)
    ).toBe(true);
    const deletedAfter = await repo.getTransactionById(deletedRow.id);
    expect(deletedAfter!.amountCents).toBe(1000);
    expect(deletedAfter!.isDeleted).toBe(true);
    expect(deletedAfter!.version).toBe(3);

    const nodes = await repo.getAllCategoryNodes();
    expect(nodes[0].monthlyBudgetCapCents).toBe(20000);
    const budget = await repo.getBudgetForMonth("2026-10");
    expect(budget!.totalBudgetCapCents).toBe(100000);
    expect(budget!.dailyBurnCapCents).toBe(4000);
    const bills = await repo.getAllBills();
    expect(bills[0].amountCents).toBe(6000);
  });

  it("aborts the whole batch when a conversion would be unsafe", async () => {
    const largeAmount = Number.MAX_SAFE_INTEGER - 69000;
    await repo.addTransaction({
      amountCents: largeAmount,
      type: "expense",
      date: "2026-10-04",
      categoryId,
      isRecurring: false,
    });
    // Rate 1 admits the exact source snapshot; rate 2 overflows its amounts.
    const preview = await repo.previewCurrencyConversion({
      from: "INR", to: "USD", rate: parseCurrencyRate("1")!,
    });

    await expect(
      repo.convertVaultCurrency({
        from: "INR",
        to: "USD",
        rate: parseCurrencyRate("2")!,
        expectedSnapshot: preview.snapshot,
      })
    ).rejects.toBeInstanceOf(CurrencyConversionError);

    const settings = await repo.getSettings();
    expect(settings.currencyCode).toBe("INR");
    expect(settings.lastCurrencyConversion).toBeUndefined();
    const rows = await getDatabase().transactions.toArray();
    expect(
      rows.every(
        (row) =>
          row.amountCents === 1000 ||
          row.amountCents === 500 ||
          row.amountCents === 2500 ||
          row.amountCents === largeAmount
      )
    ).toBe(true);
  });

  it("refuses a same-currency conversion and an invalid rate", async () => {
    await expect(
      repo.convertVaultCurrency({
        from: "INR",
        to: "INR",
        rate: parseCurrencyRate("2")!,
        expectedSnapshot: "unused: same-currency conversion must abort first",
      })
    ).rejects.toBeInstanceOf(CurrencyConversionError);

    await expect(
      repo.previewCurrencyConversion({
        from: "INR",
        to: "USD",
        rate: { scaled: BigInt(0), scale: 0, text: "0" },
      })
    ).rejects.toBeInstanceOf(CurrencyConversionError);
  });

  it("rejects a rate whose audit text disagrees with its exact arithmetic", async () => {
    await expect(repo.previewCurrencyConversion({
      from: "INR", to: "USD",
      rate: { scaled: BigInt(2), scale: 0, text: "1" },
    })).rejects.toBeInstanceOf(CurrencyConversionError);
  });

  it("rejects changes made after preview without converting any rows", async () => {
    const input = { from: "INR" as const, to: "USD" as const, rate: parseCurrencyRate("2")! };
    const preview = await repo.previewCurrencyConversion(input);
    const rows = await getDatabase().transactions.toArray();
    // Same count and aggregate total, but different values than the owner reviewed.
    await repo.updateTransaction(rows[0].id, { amountCents: rows[0].amountCents + 1 });
    await repo.updateTransaction(rows[1].id, { amountCents: rows[1].amountCents - 1 });
    const before = await getDatabase().transactions.toArray();
    await expect(repo.convertVaultCurrency({ ...input, expectedSnapshot: preview.snapshot }))
      .rejects.toBeInstanceOf(CurrencyConversionError);
    expect(await getDatabase().transactions.toArray()).toEqual(before);
    expect((await repo.getSettings()).currencyCode).toBe("INR");
    // A newly reviewed preview is accepted.
    await convert("USD");
    expect((await repo.getSettings()).currencyCode).toBe("USD");
  });

  it("refuses direct relabeling when the vault has amounts", async () => {
    const settings = await repo.getSettings();
    await expect(repo.switchEmptyVaultCurrency(settings, "USD")).resolves.toBeNull();
    await expect(repo.updateSettings({ currencyCode: "USD" }))
      .rejects.toBeInstanceOf(CurrencyConversionError);
    expect((await repo.getSettings()).currencyCode).toBe("INR");
  });

  it("switches a zero-valued vault directly and rejects its old revision", async () => {
    await repo.clearAllData();
    const before = await repo.getSettings();
    await repo.setMonthlyBudget({ monthYear: "2026-10", totalBudgetCapCents: 0, dailyBurnCapCents: 0 });
    const switched = await repo.switchEmptyVaultCurrency(before, "USD");
    expect(switched?.currencyCode).toBe("USD");
    expect(switched?.currencyRevision).not.toBe(before.currencyRevision);
    await expect(repo.switchEmptyVaultCurrency(before, "EUR"))
      .rejects.toBeInstanceOf(CurrencyConversionError);
  });

  it.each(["transaction", "category", "monthly", "daily", "bill"] as const)(
    "refuses direct switching with only a nonzero %s amount", async (kind) => {
      await repo.clearAllData();
      const settings = await repo.getSettings();
      const category = await repo.addCategoryNode({
        name: "Only category", icon: "tag", colorHex: "#10b981", parentId: null,
        orderIndex: 0, monthlyBudgetCapCents: kind === "category" ? 1 : 0,
      });
      if (kind === "transaction") {
        const tx = await repo.addTransaction({
          amountCents: 1, type: "expense", date: "2026-10-01", categoryId: category.id, isRecurring: false,
        });
        await repo.deleteTransaction(tx.id); // Tombstones still require conversion.
      } else if (kind === "monthly" || kind === "daily") {
        await repo.setMonthlyBudget({
          monthYear: "2026-10", totalBudgetCapCents: kind === "monthly" ? 1 : 0,
          dailyBurnCapCents: kind === "daily" ? 1 : undefined,
        });
      } else if (kind === "bill") {
        await repo.addBill({
          title: "Only bill", icon: "wifi", colorHex: "#10b981", amountCents: 1,
          frequency: "monthly", nextDueDate: "2026-11-01", autoLog: false,
          isActive: false, categoryId: category.id,
        });
      }
      await expect(repo.switchEmptyVaultCurrency(settings, "USD")).resolves.toBeNull();
      expect((await repo.getSettings()).currencyCode).toBe("INR");
    }
  );

  it("keeps preview and persisted rounding identical while preserving absent caps", async () => {
    const uncapped = await repo.addCategoryNode({
      name: "Uncapped", icon: "tag", colorHex: "#10b981", parentId: null, orderIndex: 1,
    });
    await repo.setMonthlyBudget({ monthYear: "2026-11", totalBudgetCapCents: 1 });
    const input = { from: "INR" as const, to: "USD" as const, rate: parseCurrencyRate("0.0001")! };
    const preview = await repo.previewCurrencyConversion(input);
    const result = await repo.convertVaultCurrency({ ...input, expectedSnapshot: preview.snapshot });
    expect(result.preview).toEqual(preview);
    expect(result.preview.zeroedCount).toBeGreaterThan(0);
    const transactions = await getDatabase().transactions.toArray();
    expect(transactions.reduce((sum, row) => sum + row.amountCents, 0)).toBe(preview.allTransactions.afterCents);
    const budget = await repo.getBudgetForMonth("2026-11");
    expect(budget?.totalBudgetCapCents).toBe(0);
    expect(budget?.dailyBurnCapCents).toBeUndefined();
    expect((await getDatabase().categories.get(uncapped.id))).toEqual(uncapped);
  });

  it("rejects queued money writes from all row families after conversion", async () => {
    const writer = repo.withCurrencyGuard(await repo.getSettings());
    const transaction = (await repo.getTransactionsByDate("2026-10-01"))[0];
    const bill = (await repo.getAllBills())[0];
    await convert("USD");
    const attempts = [
      () => writer.updateTransaction(transaction.id, { amountCents: 9999 }),
      () => writer.addTransaction({ amountCents: 9999, type: "expense" as const, date: "2026-10-04", categoryId, isRecurring: false }),
      () => writer.updateCategoryNode(categoryId, { monthlyBudgetCapCents: 9999 }),
      () => writer.addCategoryNode({ name: "Stale", icon: "tag", colorHex: "#10b981", parentId: null, orderIndex: 1, monthlyBudgetCapCents: 9999 }),
      () => writer.setMonthlyBudget({ monthYear: "2026-10", totalBudgetCapCents: 9999 }),
      () => writer.updateBill(bill.id, { amountCents: 9999 }),
      () => writer.addBill({ title: "Stale", icon: "wifi", colorHex: "#10b981", amountCents: 9999, frequency: "monthly" as const, nextDueDate: "2026-11-01", autoLog: false, isActive: true, categoryId }),
    ];
    for (const attempt of attempts) {
      await expect(attempt()).rejects.toBeInstanceOf(CurrencyConversionError);
    }
    expect((await repo.getTransactionById(transaction.id))?.amountCents).toBe(2000);
    // A newly opened draft can write using the new denomination.
    const currentWriter = repo.withCurrencyGuard(await repo.getSettings());
    await currentWriter.updateTransaction(transaction.id, { amountCents: 2500 });
    expect((await repo.getTransactionById(transaction.id))?.amountCents).toBe(2500);
  });

  it("keeps old drafts invalid after switching back to their original code", async () => {
    const settings = await repo.getSettings();
    const writer = repo.withCurrencyGuard(settings);
    await convert("USD");
    await convert("INR", "0.5");
    expect((await repo.getSettings()).currencyCode).toBe(settings.currencyCode);
    await expect(writer.setMonthlyBudget({ monthYear: "2026-10", totalBudgetCapCents: 9999 }))
      .rejects.toBeInstanceOf(CurrencyConversionError);
  });

  it("refuses old-denomination full snapshots used by delayed Undo", async () => {
    const snapshot = (await repo.getTransactionsByDate("2026-10-01"))[0];
    await repo.deleteTransaction(snapshot.id);
    await convert("USD");
    await expect(repo.updateTransaction(snapshot.id, { ...snapshot, isDeleted: false }))
      .rejects.toBeInstanceOf(CurrencyConversionError);
    expect((await repo.getTransactionById(snapshot.id))?.amountCents).toBe(2000);
  });

  it("invalidates existing drafts and snapshot amounts on vault restore", async () => {
    const settings = await repo.getSettings();
    const writer = repo.withCurrencyGuard(settings);
    const snapshot = await repo.createBackupSnapshot();
    await repo.restoreFromSnapshot(snapshot);
    expect((await repo.getSettings()).currencyRevision).not.toBe(settings.currencyRevision);
    await expect(writer.setMonthlyBudget({ monthYear: "2026-10", totalBudgetCapCents: 9999 }))
      .rejects.toBeInstanceOf(CurrencyConversionError);
    await expect(repo.updateTransaction(snapshot.transactions[0].id, snapshot.transactions[0]))
      .rejects.toBeInstanceOf(CurrencyConversionError);
  });
});
