import { beforeEach, describe, expect, it } from "vitest";
import type { Transaction } from "@/types/models";
import { SchemaValidationError } from "@/utils/validation";
import { DexieRepository, RecordNotFoundError } from "@/services/storage/DexieRepository";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const validTxInput = {
  amountCents: 2450,
  type: "expense" as const,
  date: "2026-08-25",
  categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  note: "groceries",
  tags: ["market"],
  isRecurring: false,
};

async function seed(
  repo: DexieRepository,
  overrides: Partial<typeof validTxInput> & { date?: string; time?: string } = {}
): Promise<Transaction> {
  return repo.addTransaction({ ...validTxInput, ...overrides });
}

beforeEach(async () => {
  await resetDatabaseForTests();
});

describe("constructor injection seam", () => {
  it("accepts an injected database handle (test seam)", async () => {
    const { AuraSpendDatabase } = await import("@/services/storage/DexieDatabase");
    const custom = new AuraSpendDatabase();
    await custom.open();
    const repo = new DexieRepository(custom);
    const added = await seed(repo);
    expect(await custom.transactions.get(added.id)).not.toBeNull();
    await custom.delete();
  });
});

describe("transaction lifecycle (TECH §7 / FR-LOG-05)", () => {
  it("add → get round-trip stamps sync-ready base fields", async () => {
    const repo = new DexieRepository();
    const added = await seed(repo);

    expect(added.id).toMatch(UUID_V4); // I02 — crypto.randomUUID
    expect(added.createdAt).toMatch(ISO_UTC);
    expect(added.updatedAt).toMatch(ISO_UTC);
    expect(added.isDeleted).toBe(false);
    expect(added.syncStatus).toBe("local_only");
    expect(added.version).toBe(1);

    const fetched = await repo.getTransactionById(added.id);
    expect(fetched).toEqual(added);
  });

  it("amounts are stored as provided integers; floats rejected at intake", async () => {
    const repo = new DexieRepository();
    const added = await seed(repo, { amountCents: 4255 });
    expect(added.amountCents).toBe(4255);

    await expect(
      repo.addTransaction({ ...validTxInput, amountCents: 42.55 })
    ).rejects.toBeInstanceOf(SchemaValidationError);
    await expect(
      repo.addTransaction({ ...validTxInput, amountCents: -10 })
    ).rejects.toBeInstanceOf(SchemaValidationError);
  });

  it("update bumps version + updatedAt and preserves unspecified keys", async () => {
    const repo = new DexieRepository();
    const added = await seed(repo);
    await new Promise((r) => setTimeout(r, 5));

    const updated = await repo.updateTransaction(added.id, {
      note: "farmers market",
      amountCents: 5120,
    });

    expect(updated.version).toBe(added.version + 1);
    expect(updated.updatedAt > added.updatedAt).toBe(true);
    expect(updated.note).toBe("farmers market");
    expect(updated.amountCents).toBe(5120);
    expect(updated.tags).toEqual(["market"]); // untouched key intact
    expect(updated.createdAt).toBe(added.createdAt);
  });

  it("update rejects contract-breaking partials (float cents cannot sneak in)", async () => {
    const repo = new DexieRepository();
    const added = await seed(repo);
    await expect(
      repo.updateTransaction(added.id, { amountCents: 24.5 })
    ).rejects.toBeInstanceOf(SchemaValidationError);
  });

  it("update on unknown id throws typed RecordNotFoundError", async () => {
    const repo = new DexieRepository();
    await expect(
      repo.updateTransaction("3f2504e0-4f89-11d3-9a0c-0305e82c9999", {
        note: "x",
      })
    ).rejects.toBeInstanceOf(RecordNotFoundError);
  });

  it("soft delete tombstones without removing the row; queries exclude it", async () => {
    const repo = new DexieRepository();
    const a = await seed(repo);
    await seed(repo, { date: "2026-08-26" });
    await seed(repo, { date: "2026-09-01" }); // other month

    await repo.deleteTransaction(a.id);

    const row = await repo.getTransactionById(a.id);
    expect(row).not.toBeNull();
    expect(row!.isDeleted).toBe(true);
    expect(row!.version).toBe(a.version + 1);
    expect(row!.note).toBe("groceries"); // data preserved for undo

    const daySlice = await repo.getTransactionsByDate("2026-08-25");
    expect(daySlice).toHaveLength(0);

    const monthSlice = await repo.getTransactionsByMonth("2026-08");
    expect(monthSlice.map((t) => t.date)).toEqual(["2026-08-26"]);
  });

  it("undo path resurrects a tombstoned row with fields intact", async () => {
    const repo = new DexieRepository();
    const added = await seed(repo, { time: "11:15" });
    const snapshot = { ...added };

    await repo.deleteTransaction(added.id);
    const restored = await repo.updateTransaction(added.id, {
      isDeleted: false,
    });

    expect(restored.isDeleted).toBe(false);
    // every pre-delete field survives the tombstone cycle
    expect(restored).toEqual({
      ...snapshot,
      updatedAt: restored.updatedAt,
      version: snapshot.version + 2,
    });
  });

  it("hardDelete:true purges the row irreversibly", async () => {
    const repo = new DexieRepository();
    const added = await seed(repo);

    await repo.deleteTransaction(added.id, true);

    const row = await repo.getTransactionById(added.id);
    expect(row).toBeNull();
    expect(await repo.getTransactionsByMonth("2026-08")).toHaveLength(0);
  });

  it("date/month queries return correct slices in chronological order", async () => {
    const repo = new DexieRepository();

    const late = await seed(repo, { date: "2026-08-25", time: "18:00" });
    const early = await seed(repo, { date: "2026-08-25", time: "08:30" });
    const mid = await seed(repo, { date: "2026-08-25", time: "12:00" });
    await seed(repo, { date: "2026-08-24" }); // different day
    await seed(repo, { date: "2026-07-31" }); // different month

    const day = await repo.getTransactionsByDate("2026-08-25");
    expect(day.map((t) => t.id)).toEqual([early.id, mid.id, late.id]);

    const month = await repo.getTransactionsByMonth("2026-08");
    expect(month.map((t) => t.date)).toEqual([
      "2026-08-24",
      "2026-08-25",
      "2026-08-25",
      "2026-08-25",
    ]);
  });

  it("query helpers reject malformed keys instead of returning silent empties", async () => {
    const repo = new DexieRepository();
    await expect(repo.getTransactionsByDate("25-08-2026")).rejects.toBeInstanceOf(
      SchemaValidationError
    );
    await expect(repo.getTransactionsByMonth("2026-13")).rejects.toBeInstanceOf(
      SchemaValidationError
    );
  });

  it("deleteTransaction on an unknown id resolves silently", async () => {
    const repo = new DexieRepository();
    await expect(
      repo.deleteTransaction("3f2504e0-4f89-11d3-9a0c-0305e82c8888")
    ).resolves.toBeUndefined();
    await expect(
      repo.deleteTransaction("3f2504e0-4f89-11d3-9a0c-0305e82c7777", true)
    ).resolves.toBeUndefined();
  });

  it("same date+time entries fall back to createdAt ordering", async () => {
    const repo = new DexieRepository();
    const first = await seed(repo, { date: "2026-08-25", time: "09:00" });
    await new Promise((r) => setTimeout(r, 10));
    const second = await seed(repo, { date: "2026-08-25", time: "09:00" });

    const day = await repo.getTransactionsByDate("2026-08-25");
    expect(day.map((t) => t.id)).toEqual([first.id, second.id]);
    expect(day[1]!.createdAt > day[0]!.createdAt).toBe(true);
  });

  it("getTransactionById returns null for unknown ids", async () => {
    const repo = new DexieRepository();
    expect(await repo.getTransactionById("nope")).toBeNull();
  });
});

describe("snapshot, wipe, and error branches (TECH §16 / FR-VLT-01..04)", () => {
  it("updateCategoryNode throws SchemaValidationError when updates violate schema", async () => {
    const repo = new DexieRepository();
    const cat = await repo.addCategoryNode({
      name: "Transport",
      icon: "car",
      colorHex: "#3b82f6",
      parentId: null,
      orderIndex: 0,
    });

    await expect(
      repo.updateCategoryNode(cat.id, {
        colorHex: "invalid-color-hex",
      })
    ).rejects.toBeInstanceOf(SchemaValidationError);
  });

  it("updateBill throws SchemaValidationError when updates violate schema", async () => {
    const repo = new DexieRepository();
    const cat = await repo.addCategoryNode({
      name: "Bills",
      icon: "receipt",
      colorHex: "#10b981",
      parentId: null,
      orderIndex: 0,
    });

    const bill = await repo.addBill({
      title: "Internet",
      icon: "receipt",
      colorHex: "#10b981",
      amountCents: 6000,
      categoryId: cat.id,
      frequency: "monthly",
      nextDueDate: "2026-08-30",
      autoLog: false,
      isActive: true,
    });

    await expect(
      repo.updateBill(bill.id, {
        nextDueDate: "invalid-date",
      })
    ).rejects.toBeInstanceOf(SchemaValidationError);
  });

  it("skipBillOccurrence throws RecordNotFoundError on deleted or unknown bill", async () => {
    const repo = new DexieRepository();
    await expect(
      repo.skipBillOccurrence("3f2504e0-4f89-11d3-9a0c-0305e82c9999")
    ).rejects.toBeInstanceOf(RecordNotFoundError);
  });

  it("creates, restores, and clears backup snapshot round-trip with receipts", async () => {
    const repo = new DexieRepository();
    const cat = await repo.addCategoryNode({
      name: "Shopping",
      icon: "shopping-bag",
      colorHex: "#ec4899",
      parentId: null,
      orderIndex: 0,
    });

    const tx = await repo.addTransaction({
      amountCents: 4999,
      type: "expense",
      date: "2026-08-20",
      categoryId: cat.id,
      note: "Shoes",
      isRecurring: false,
    });

    const { Blob: NodeBlob } = await import("node:buffer");
    const blob = new NodeBlob([new TextEncoder().encode("sample-receipt-image-content")], {
      type: "image/jpeg",
    }) as unknown as Blob;
    const receipt = await repo.attachReceipt(tx.id, blob, "image/jpeg");

    await repo.setMonthlyBudget({
      monthYear: "2026-08",
      totalBudgetCapCents: 150000,
    });

    // 1. Export snapshot
    const snapshot = await repo.createBackupSnapshot();
    expect(snapshot.version).toBe("4.0");
    expect(snapshot.categories).toHaveLength(1);
    expect(snapshot.transactions).toHaveLength(1);
    expect(snapshot.budgets).toHaveLength(1);
    expect(snapshot.receipts).toHaveLength(1);
    expect(snapshot.receipts[0]!.receiptId).toBe(receipt.id);

    // 2. Clear all data
    await repo.clearAllData();
    const afterClearCategories = await repo.getAllCategoryNodes();
    const afterClearTx = await repo.getTransactionById(tx.id);
    expect(afterClearCategories).toHaveLength(0);
    expect(afterClearTx).toBeNull();

    // 3. Restore snapshot
    const restored = await repo.restoreFromSnapshot(snapshot);
    expect(restored).toBe(true);

    const restoredCats = await repo.getAllCategoryNodes();
    const restoredCat = restoredCats.find((c) => c.id === cat.id);
    expect(restoredCat).toBeDefined();
    expect(restoredCat!.name).toBe("Shopping");

    const restoredTx = await repo.getTransactionById(tx.id);
    expect(restoredTx).not.toBeNull();
    expect(restoredTx!.amountCents).toBe(4999);

    const restoredReceipt = await repo.getReceipt(receipt.id);
    expect(restoredReceipt).not.toBeNull();
  });

  it("restoreFromSnapshot throws SchemaValidationError on invalid snapshot payload", async () => {
    const repo = new DexieRepository();
    await expect(
      repo.restoreFromSnapshot({
        format: "auraspend-vault",
        version: "4.0",
        exportedAt: "invalid",
        categories: [],
        transactions: [],
        budgets: [],
        settings: {} as never,
        receipts: [],
      })
    ).rejects.toBeInstanceOf(SchemaValidationError);
  });
});
