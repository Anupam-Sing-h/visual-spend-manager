import { describe, expect, it, vi } from "vitest";
import type { CategoryNode, Transaction } from "@/types/models";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import { savedOverspendNotice } from "./overspendNotice";

const base = {
  createdAt: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-10-01T00:00:00.000Z",
  isDeleted: false,
  syncStatus: "local_only" as const,
  version: 1,
};
const currency = { currencyCode: "USD" as const, currencyRevision: "revision-1" };
const parent: CategoryNode = {
  ...base, id: "transport", name: "Transport", parentId: null,
  icon: "tag", colorHex: "#FF9500", orderIndex: 0, monthlyBudgetCapCents: 1_000,
};
const child: CategoryNode = {
  ...parent, id: "metro", name: "Metro", parentId: parent.id, monthlyBudgetCapCents: 500,
};
const saved: Transaction = {
  ...base, id: "saved", amountCents: 2_000, type: "expense", date: "2026-10-22",
  categoryId: child.id, isRecurring: false,
};

function fixture(rows: Transaction[] = [saved], cap = 0) {
  const reads = {
    getAllCategoryNodes: vi.fn().mockResolvedValue([parent, child]),
    getTransactionsByMonth: vi.fn().mockResolvedValue(rows),
    getBudgetForMonth: vi.fn().mockResolvedValue({ ...base, id: "budget", monthYear: "2026-10", totalBudgetCapCents: cap }),
    getSettings: vi.fn().mockResolvedValue(currency),
  };
  return { reads, repository: reads as unknown as IExpenseRepository };
}

describe("savedOverspendNotice (#21)", () => {
  it("prioritizes the month when parent and child targets also cross", async () => {
    const { repository, reads } = fixture([saved], 1_000);
    await expect(savedOverspendNotice(repository, saved, currency)).resolves.toBe("October is now $10.00 over budget.");
    expect(reads.getTransactionsByMonth).toHaveBeenCalledWith("2026-10");
  });

  it("uses the most specific crossed category without repeating its parent", async () => {
    const { repository } = fixture();
    await expect(savedOverspendNotice(repository, saved, currency)).resolves.toBe("Metro is now $15.00 over its category target.");
  });

  it("uses the nearest crossed ancestor when the selected category is uncapped", async () => {
    const { repository, reads } = fixture();
    reads.getAllCategoryNodes.mockResolvedValue([parent, { ...child, monthlyBudgetCapCents: undefined }]);
    await expect(savedOverspendNotice(repository, saved, currency)).resolves.toBe("Transport is now $10.00 over its category target.");
  });

  it("reconstructs the original edit instead of counting the saved version twice", async () => {
    const original = { ...saved, amountCents: 650 };
    const edited = { ...saved, amountCents: 1_200 };
    const other = { ...saved, id: "other", amountCents: 38_350 };
    const { repository, reads } = fixture([edited, other], 40_000);
    reads.getAllCategoryNodes.mockResolvedValue([]);
    await expect(savedOverspendNotice(repository, edited, currency, original)).resolves.toBeUndefined();
  });

  it("silently skips a notice when a diagnostic read rejects", async () => {
    const { repository, reads } = fixture([saved], 1_000);
    reads.getTransactionsByMonth.mockRejectedValue(new Error("Read unavailable"));
    await expect(savedOverspendNotice(repository, saved, currency)).resolves.toBeUndefined();
  });

  it("skips stale currency data even when the currency code remains the same", async () => {
    const { repository, reads } = fixture([saved], 1_000);
    reads.getSettings.mockResolvedValue({ ...currency, currencyRevision: "revision-2" });
    await expect(savedOverspendNotice(repository, saved, currency)).resolves.toBeUndefined();
  });

  it("skips a saved row that has since been removed", async () => {
    const { repository } = fixture([{ ...saved, isDeleted: true }], 1_000);
    await expect(savedOverspendNotice(repository, saved, currency)).resolves.toBeUndefined();
  });

  it("suppresses an older delayed notice after a newer save crosses the budget", async () => {
    const first = { ...saved, id: "first", amountCents: 6_000 };
    const second = { ...saved, id: "second", amountCents: 6_000 };
    const { repository, reads } = fixture([first, second], 10_000);
    let release!: (rows: Transaction[]) => void;
    reads.getTransactionsByMonth.mockImplementationOnce(() => new Promise<Transaction[]>((resolve) => {
      release = resolve;
    }));
    const earlierNotice = savedOverspendNotice(repository, first, currency);
    await expect(savedOverspendNotice(repository, second, currency)).resolves.toBe("October is now $20.00 over budget.");
    release([first, second]);
    await expect(earlierNotice).resolves.toBeUndefined();
  });

  it("suppresses a notice for a saved row whose version has changed", async () => {
    const { repository } = fixture([{ ...saved, version: saved.version + 1 }], 1_000);
    await expect(savedOverspendNotice(repository, saved, currency)).resolves.toBeUndefined();
  });
});
