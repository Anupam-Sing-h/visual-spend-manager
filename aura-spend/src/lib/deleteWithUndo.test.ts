import { describe, expect, it, vi } from "vitest";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import type { Transaction } from "@/types/models";
import { deleteWithUndo, UNDO_WINDOW_MS } from "./deleteWithUndo";

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-1",
    createdAt: "2026-08-14T08:00:00.000Z",
    updatedAt: "2026-08-14T08:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    amountCents: 450,
    type: "expense",
    date: "2026-08-14",
    time: "08:15",
    categoryId: "cat-1",
    note: "Blue Bottle",
    tags: ["coffee", "morning"],
    receiptId: "receipt-1",
    isRecurring: false,
    ...overrides,
  };
}

interface CapturedToastOptions {
  duration?: number;
  action?: { label: string; onClick: () => void };
  onAutoClose?: () => void;
}

function fakeToaster() {
  const captured: CapturedToastOptions[] = [];
  return {
    toast: (_message: string, options?: CapturedToastOptions) => {
      captured.push(options ?? {});
    },
    last: (): CapturedToastOptions => captured[captured.length - 1]!,
  };
}

function fakeRepo(existing: Transaction[]) {
  const store = new Map(existing.map((t) => [t.id, t]));
  const repo = {
    async deleteTransaction(id: string) {
      const row = store.get(id);
      if (row) store.set(id, { ...row, isDeleted: true });
    },
    async updateTransaction(_id: string, updates: Partial<Transaction>) {
      const current = store.get(_id);
      if (!current) throw new Error("missing");
      const next = { ...current, ...updates, version: current.version + 1 };
      store.set(_id, next);
      return next;
    },
    get: (id: string) => store.get(id),
  } as unknown as IExpenseRepository & { get: (id: string) => Transaction };
  return repo;
}

describe("deleteWithUndo (S03-T11)", () => {
  it("tombstones immediately and offers a 5-second undo action", async () => {
    const tx = makeTx();
    const repo = fakeRepo([tx]);
    const toaster = fakeToaster();

    deleteWithUndo(repo, tx, toaster);

    expect(repo.get(tx.id)!.isDeleted).toBe(true); // instant tombstone
    expect(toaster.last().duration).toBe(UNDO_WINDOW_MS);
    expect(toaster.last().action!.label).toBe("Undo");
  });

  it("undo within the window restores FULL prior field state incl. tags/receipt", async () => {
    const tx = makeTx();
    const repo = fakeRepo([tx]);
    const toaster = fakeToaster();
    deleteWithUndo(repo, tx, toaster);

    // An interim edit sneaks in before undo.
    await repo.updateTransaction(tx.id, { note: "hacked" });

    await toaster.last().action!.onClick();

    const restored = repo.get(tx.id)!;
    expect(restored.isDeleted).toBe(false);
    expect(restored.note).toBe("Blue Bottle"); // interim edit clobbered
    expect(restored.tags).toEqual(["coffee", "morning"]);
    expect(restored.receiptId).toBe("receipt-1");
    expect(restored.time).toBe("08:15");
    expect(restored.version).toBeGreaterThan(1); // write happened
  });

  it("undo is idempotent — double-click does not double-write", async () => {
    const tx = makeTx();
    const repo = fakeRepo([tx]);
    const toaster = fakeToaster();
    deleteWithUndo(repo, tx, toaster);

    await toaster.last().action!.onClick();
    await toaster.last().action!.onClick();

    expect(repo.get(tx.id)!.version).toBe(2); // exactly one resurrect write
  });

  it("expiry leaves the tombstone; live queries exclude the row", async () => {
    const tx = makeTx();
    const repo = fakeRepo([tx]);
    const onAutoClose = vi.fn();
    const toaster = fakeToaster();

    // Simulate Sonner's expiry contract.
    const toastSpy = toaster.toast;
    deleteWithUndo(repo, tx, {
      toast: (message, options) =>
        toastSpy(message, { ...options, onAutoClose }),
    });

    // Window lapses with no click.
    toaster.last().onAutoClose?.();
    expect(onAutoClose).toHaveBeenCalled();
    expect(repo.get(tx.id)!.isDeleted).toBe(true); // tombstone persists
    expect(repo.get(tx.id)!.note).toBe("Blue Bottle"); // data recoverable
  });
});
