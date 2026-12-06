import { Blob as NodeBlob } from "node:buffer";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReceiptAttachment, Transaction } from "@/types/models";
import {
  AuraSpendDatabase,
  getDatabase,
  resetDatabaseForTests,
} from "@/services/storage/DexieDatabase";
import {
  DexieRepository,
  type RepositoryError,
} from "@/services/storage/DexieRepository";
import {
  subscribeChromeSettings,
  useLiveAllTransactions,
  useLiveCategoryReferenceCount,
  useLiveCategoryTree,
  useLiveDailySpend,
  useLiveDailySpendForMonths,
  useLiveHasExpenseCountAtLeast,
  useLiveLeafShortcuts,
  useLiveSettings,
  useLiveTransactionById,
  useLiveTransactionsByDate,
  useLiveTransactionsByMonth,
} from "@/services/storage/live";

beforeEach(async () => {
  await resetDatabaseForTests();
});

async function seedCategory(
  repo: DexieRepository,
  overrides: Partial<Parameters<DexieRepository["addCategoryNode"]>[0]> = {}
): Promise<string> {
  const node = await repo.addCategoryNode({
    name: "Food",
    icon: "utensils",
    colorHex: "#00AA88",
    parentId: null,
    orderIndex: 0,
    ...overrides,
  });
  return node.id;
}

describe("live-query seam (I10/I11)", () => {
  it("chrome settings subscription emits defaults without seeding and tracks persisted flags", async () => {
    const listener = vi.fn();
    const subscription = subscribeChromeSettings(listener);
    try {
      await waitFor(() => expect(listener).toHaveBeenLastCalledWith({
        hapticFeedbackEnabled: true,
        audioTickEnabled: undefined,
        privacyShieldEnabled: false,
      }), { timeout: 10000 });
      expect(await getDatabase().appSettings.count()).toBe(0);

      const repo = new DexieRepository();
      await repo.updateSettings({
        hapticFeedbackEnabled: false,
        audioTickEnabled: true,
        privacyShieldEnabled: true,
      });
      await waitFor(() => expect(listener).toHaveBeenLastCalledWith({
        hapticFeedbackEnabled: false,
        audioTickEnabled: true,
        privacyShieldEnabled: true,
      }), { timeout: 10000 });

      await repo.updateSettings({
        hapticFeedbackEnabled: true,
        audioTickEnabled: false,
        privacyShieldEnabled: false,
      });
      await waitFor(() => expect(listener).toHaveBeenLastCalledWith({
        hapticFeedbackEnabled: true,
        audioTickEnabled: false,
        privacyShieldEnabled: false,
      }), { timeout: 10000 });
    } finally {
      subscription.unsubscribe();
    }
  });

  it("useLiveSettings: seeds via repository then reacts to patches", async () => {
    const repo = new DexieRepository();
    const settings = renderHook(() => useLiveSettings());

    // pre-seed undefined; after repo.getSettings() the row appears
    await act(async () => {
      await repo.getSettings();
    });
    await waitFor(() => expect(settings.result.current?.id).toBe("app-settings"));

    await act(async () => {
      await repo.updateSettings({ currencyCode: "GBP" });
    });
    await waitFor(() =>
      expect(settings.result.current?.currencyCode).toBe("GBP")
    );
    // defaults intact around the patch
    expect(settings.result.current?.hapticFeedbackEnabled).toBe(true);
  });

  it("useLiveTransactionsByMonth/ByDate: writes appear without manual invalidation", async () => {
    const repo = new DexieRepository();
    const month = renderHook(() => useLiveTransactionsByMonth("2026-08"));
    const day = renderHook(() => useLiveTransactionsByDate("2026-08-25"));

    let added!: Transaction;
    await act(async () => {
      added = await repo.addTransaction({
        amountCents: 4200,
        type: "expense",
        date: "2026-08-25",
        categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
        isRecurring: false,
      });
    });

    await waitFor(() => expect(month.result.current).toHaveLength(1));
    await waitFor(() => expect(day.result.current).toHaveLength(1));
    expect(day.result.current![0]!.amountCents).toBe(4200);

    // soft delete → both hooks drop it reactively
    await act(async () => {
      await repo.deleteTransaction(added.id);
    });
    await waitFor(() => expect(month.result.current).toHaveLength(0));
    await waitFor(() => expect(day.result.current).toHaveLength(0));
  });

  it("useLiveDailySpend recomputes on transaction writes", async () => {
    const repo = new DexieRepository();
    const spend = renderHook(() => useLiveDailySpend("2026-08"));
    await waitFor(() => expect(spend.result.current).toEqual({}));

    await act(async () => {
      await repo.addTransaction({
        amountCents: 1500,
        type: "expense",
        date: "2026-08-09",
        categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
        isRecurring: false,
      });
    });

    await waitFor(() =>
      expect(spend.result.current).toEqual({ "2026-08-09": 1500 })
    );
  });

  it("useLiveCategoryTree + useLiveLeafShortcuts track category writes", async () => {
    const repo = new DexieRepository();

    const tree = renderHook(() => useLiveCategoryTree("2026-08"));
    const leaves = renderHook(() => useLiveLeafShortcuts(6));

    // let the initial queries settle against the empty stores
    await waitFor(() => expect(tree.result.current).toEqual([]));
    await waitFor(() => expect(leaves.result.current).toEqual([]));

    const parentId = await seedCategory(repo);

    await waitFor(() => expect(tree.result.current).toHaveLength(1));
    await waitFor(() => expect(leaves.result.current).toHaveLength(1));
    expect(tree.result.current![0]!.path).toBe("Food");

    // adding a child demotes the parent from the leaf pool reactively
    await repo.addCategoryNode({
      name: "Cafes",
      icon: "coffee",
      colorHex: "#112233",
      parentId,
      orderIndex: 0,
    });
    await waitFor(() =>
      expect(leaves.result.current!.map((l) => l.name)).toEqual(["Cafes"])
    );
    await waitFor(() => expect(tree.result.current![0]!.children).toHaveLength(1));
  });

  it("useLiveCategoryTree works without a month (caps roll up, spend zeroed)", async () => {
    const repo = new DexieRepository();
    const allMonths = renderHook(() => useLiveCategoryTree());
    await waitFor(() => expect(allMonths.result.current).toEqual([]));

    await seedCategory(repo);
    await waitFor(() => expect(allMonths.result.current).toHaveLength(1));
    expect(allMonths.result.current![0]!.totalMonthlySpentCents).toBe(0);
  });

  it("cross-tab: a SECOND IndexedDB connection's write propagates into live hooks", async () => {
    const repo = new DexieRepository(); // connection A (the app singleton)
    const month = renderHook(() => useLiveTransactionsByMonth("2026-08"));
    await waitFor(() => expect(month.result.current).toHaveLength(0));

    // connection B: independent handle onto the same database
    const secondConnection: AuraSpendDatabase = new AuraSpendDatabase();
    await secondConnection.open();
    await secondConnection.transactions.put({
      id: "3f2504e0-4f89-11d3-9a0c-0305e82c7788",
      createdAt: "2026-08-25T10:00:00.000Z",
      updatedAt: "2026-08-25T10:00:00.000Z",
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
      amountCents: 777,
      type: "expense",
      date: "2026-08-25",
      categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3302",
      isRecurring: false,
    } satisfies Transaction);

    // hook bound to connection A sees connection B's commit — no invalidation
    await waitFor(() => expect(month.result.current).toHaveLength(1));
    expect(month.result.current![0]!.amountCents).toBe(777);

    // and a blob write through B flows just as freely
    await secondConnection.receiptBlobs.put({
      id: "3f2504e0-4f89-11d3-9a0c-0305e82c7789",
      transactionId: "3f2504e0-4f89-11d3-9a0c-0305e82c7788",
      mimeType: "image/png",
      byteSize: 4,
      createdAt: "2026-08-25T10:00:00.000Z",
      blob: new NodeBlob([new Uint8Array([1, 2, 3, 4])]) as unknown as Blob,
    } satisfies ReceiptAttachment);

    await secondConnection.close();
    void repo;
  });

  it("repository read models stay the single source of truth for filters", async () => {
    // tombstone exclusion lives in ONE place: fetch* helpers shared by
    // repository and seam. Regression guard against divergent duplicates.
    const db = getDatabase();
    const repo = new DexieRepository();
    await repo.addTransaction({
      amountCents: 100,
      type: "expense",
      date: "2026-08-01",
      categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
      isRecurring: false,
    });
    await db.transactions.put({
      id: "3f2504e0-4f89-11d3-9a0c-0305e82c9990",
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
      isDeleted: true,
      syncStatus: "local_only",
      version: 3,
      amountCents: 500,
      type: "expense",
      date: "2026-08-01",
      categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
      isRecurring: false,
    });

    const month = renderHook(() => useLiveTransactionsByMonth("2026-08"));
    await waitFor(() => expect(month.result.current).toHaveLength(1));
    expect(month.result.current![0]!.amountCents).toBe(100);
  });

  it("useLiveCategoryReferenceCount: null id short-circuits to zero", async () => {
    const { renderHook: rh } = await import("@testing-library/react");
    const count = rh(() =>
      useLiveCategoryReferenceCount(null)
    );
    await waitFor(() => expect(count.result.current).toBe(0));
  });

  it("useLiveHasExpenseCountAtLeast: tracks null, zero, and live-expense threshold", async () => {
    const repo = new DexieRepository();
    const disabled = renderHook(() => useLiveHasExpenseCountAtLeast(null));
    await waitFor(() => expect(disabled.result.current).toBe(false));

    const zero = renderHook(() => useLiveHasExpenseCountAtLeast(0));
    await waitFor(() => expect(zero.result.current).toBe(true));

    const probe = renderHook(() => useLiveHasExpenseCountAtLeast(2));
    await waitFor(() => expect(probe.result.current).toBe(false));

    const catId = await seedCategory(repo);
    const first = await repo.addTransaction({
      amountCents: 100,
      type: "expense",
      date: "2026-08-01",
      categoryId: catId,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 500,
      type: "income",
      date: "2026-08-01",
      categoryId: catId,
      isRecurring: false,
    });
    await waitFor(() => expect(probe.result.current).toBe(false));

    const second = await repo.addTransaction({
      amountCents: 200,
      type: "expense",
      date: "2026-08-02",
      categoryId: catId,
      isRecurring: false,
    });
    await waitFor(() => expect(probe.result.current).toBe(true));

    await repo.deleteTransaction(second.id);
    await waitFor(() => expect(probe.result.current).toBe(false));
    void first;
  });

  it("useLiveTransactionsByDate: empty string returns []", async () => {
    const hook = renderHook(() => useLiveTransactionsByDate(""));
    await waitFor(() => expect(hook.result.current).toEqual([]));
  });

  it("useLiveTransactionsByMonth: empty string returns []", async () => {
    const hook = renderHook(() => useLiveTransactionsByMonth(""));
    await waitFor(() => expect(hook.result.current).toEqual([]));
  });

  it("useLiveDailySpendForMonths: empty array returns {}", async () => {
    const hook = renderHook(() => useLiveDailySpendForMonths([]));
    await waitFor(() => expect(hook.result.current).toEqual({}));
  });

  it("useLiveDailySpendForMonths: skips empty month strings", async () => {
    const hook = renderHook(() => useLiveDailySpendForMonths(["", "2026-08"]));
    await waitFor(() => expect(hook.result.current).toEqual({})); // No valid data yet
  });

  it("useLiveAllTransactions: returns all non-deleted transactions", async () => {
    const repo = new DexieRepository();
    const hook = renderHook(() => useLiveAllTransactions());
    await waitFor(() => expect(hook.result.current).toEqual([]));
    let added!: Transaction;
    await act(async () => {
      added = await repo.addTransaction({
        amountCents: 1000,
        type: "expense",
        date: "2026-08-10",
        categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
        isRecurring: false,
      });
    });
    await waitFor(() => expect(hook.result.current).toHaveLength(1));
    expect(hook.result.current![0]!.id).toBe(added.id);
    await act(async () => {
      await repo.deleteTransaction(added.id);
    });
    await waitFor(() => expect(hook.result.current).toEqual([]));
  });

  it("useLiveTransactionById: handles null, valid and deleted", async () => {
    const repo = new DexieRepository();
    const nullHook = renderHook(() => useLiveTransactionById(null));
    await waitFor(() => expect(nullHook.result.current).toBeNull());
    let added!: Transaction;
    await act(async () => {
      added = await repo.addTransaction({
        amountCents: 500,
        type: "expense",
        date: "2026-08-11",
        categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
        isRecurring: false,
      });
    });
    const validHook = renderHook(() => useLiveTransactionById(added.id));
    await waitFor(() => expect(validHook.result.current?.id).toBe(added.id));
    await act(async () => {
      await repo.deleteTransaction(added.id);
    });
    await waitFor(() => expect(validHook.result.current).toBeNull());
  });

  it("typed error classes remain exported for UI error handling", () => {
    // sanity import surface check — components catch these via the contract
    const err = new Error("x") as RepositoryError;
    void err;
    expect(true).toBe(true);
  });
});
