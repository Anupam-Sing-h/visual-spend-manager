import { Blob as NodeBlob } from "node:buffer";
import { describe, it, expect, beforeEach } from "vitest";
import {
  migrateV30ToV40,
  parseSnapshot,
  SnapshotValidationError,
  type LegacySnapshotV30,
} from "@/utils/validation";
import { DexieRepository } from "./DexieRepository";
import { resetDatabaseForTests } from "./DexieDatabase";

describe("Vault Snapshot Migration & Restore (S06-T06)", () => {
  let repo: DexieRepository;

  beforeEach(async () => {
    await resetDatabaseForTests();
    repo = new DexieRepository();
  });

  const V30_FIXTURE: LegacySnapshotV30 = {
    version: "3.0",
    exportedAt: "2026-08-20T10:00:00Z",
    categories: [
      {
        id: "a1111111-1111-1111-1111-111111111111",
        name: "Food & Groceries",
        icon: "shopping-bag",
        colorHex: "#10b981",
        parentId: null,
        orderIndex: 0,
        monthlyBudgetCapCents: 60000,
      },
    ],
    transactions: [
      {
        id: "b1111111-1111-1111-1111-111111111111",
        amountCents: 4500,
        type: "expense",
        date: "2026-08-10",
        categoryId: "a1111111-1111-1111-1111-111111111111",
        receiptPhotoUri:
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      },
    ],
    budgets: [
      {
        id: "c1111111-1111-1111-1111-111111111111",
        monthYear: "2026-08",
        totalBudgetCapCents: 150000,
      },
    ],
    settings: {
      currencyCode: "INR",
    },
  };

  it("migrates legacy v3.0 snapshot into canonical v4.0 BackupSnapshotData", () => {
    const v4 = migrateV30ToV40(V30_FIXTURE);

    expect(v4.format).toBe("auraspend-vault");
    expect(v4.version).toBe("4.0");
    expect(v4.categories).toHaveLength(1);
    expect(v4.categories[0].name).toBe("Food & Groceries");
    expect(v4.categories[0].syncStatus).toBe("local_only");

    expect(v4.transactions).toHaveLength(1);
    expect(v4.transactions[0].amountCents).toBe(4500);
    expect(v4.transactions[0].receiptId).toBeDefined();

    expect(v4.receipts).toHaveLength(1);
    expect(v4.receipts[0].transactionId).toBe(v4.transactions[0].id);
    expect(v4.receipts[0].receiptId).toBe(v4.transactions[0].receiptId);
    expect(v4.receipts[0].mimeType).toBe("image/png");

    expect(v4.settings.currencyCode).toBe("INR");
    expect(v4.settings.theme).toBe("frost-light");
    expect(v4.settings.hapticFeedbackEnabled).toBe(true);
  });

  it("parseSnapshot admits v3.0 and throws explicit error for v2.1 snapshots", () => {
    const parsed = parseSnapshot(V30_FIXTURE);
    expect(parsed.kind).toBe("legacy-v3.0");

    expect(() => parseSnapshot({ version: "2.1" })).toThrow(
      SnapshotValidationError
    );
    try {
      parseSnapshot({ version: "2.1" });
    } catch (err) {
      expect((err as SnapshotValidationError).code).toBe(
        "unsupported_version_2_1"
      );
    }
  });

  it("restores migrated v3.0 snapshot into Dexie database transactionally", async () => {
    const v4 = migrateV30ToV40(V30_FIXTURE);
    const restored = await repo.restoreFromSnapshot(v4);
    expect(restored).toBe(true);

    const categories = await repo.getAllCategoryNodes();
    expect(categories).toHaveLength(1);
    expect(categories[0].name).toBe("Food & Groceries");

    const transactions = await repo.getTransactionsByDate("2026-08-10");
    expect(transactions).toHaveLength(1);
    expect(transactions[0].amountCents).toBe(4500);

    const receipt = await repo.getReceipt(transactions[0].receiptId!);
    expect(receipt).not.toBeNull();
    expect(receipt?.mimeType).toBe("image/png");

    const settings = await repo.getSettings();
    expect(settings.currencyCode).toBe("INR");
  });

  it("round-trip: createBackupSnapshot -> clearAllData -> restoreFromSnapshot recovers identical dataset", async () => {
    // #28 guard: change denomination before amounts exist, then seed data.
    await repo.updateSettings({
      currencyCode: "EUR",
      theme: "twilight-slate",
    });
    // Seed initial data
    const cat = await repo.addCategoryNode({
      name: "Transport",
      icon: "car",
      colorHex: "#3b82f6",
      parentId: null,
      orderIndex: 0,
    });

    const tx = await repo.addTransaction({
      amountCents: 2500,
      type: "expense",
      date: "2026-08-18",
      categoryId: cat.id,
      note: "Metro pass",
      isRecurring: false,
    });

    const blob = new NodeBlob(["test receipt data"], {
      type: "image/jpeg",
    }) as unknown as Blob;
    await repo.attachReceipt(tx.id, blob, "image/jpeg");

    // 1. Snapshot
    const snapshot = await repo.createBackupSnapshot();
    expect(snapshot.transactions).toHaveLength(1);
    expect(snapshot.categories).toHaveLength(1);
    expect(snapshot.receipts).toHaveLength(1);
    expect(snapshot.settings.currencyCode).toBe("EUR");

    // 2. Wipe
    await repo.clearAllData();
    const emptyCats = await repo.getAllCategoryNodes();
    expect(emptyCats).toHaveLength(0);

    // 3. Restore
    await repo.restoreFromSnapshot(snapshot);
    const restoredCats = await repo.getAllCategoryNodes();
    expect(restoredCats).toHaveLength(1);
    expect(restoredCats[0].name).toBe("Transport");

    const restoredTxs = await repo.getTransactionsByDate("2026-08-18");
    expect(restoredTxs).toHaveLength(1);
    expect(restoredTxs[0].note).toBe("Metro pass");

    const restoredReceipt = await repo.getReceipt(restoredTxs[0].receiptId!);
    expect(restoredReceipt).not.toBeNull();
    expect(restoredReceipt?.mimeType).toBe("image/jpeg");

    const restoredSettings = await repo.getSettings();
    expect(restoredSettings.currencyCode).toBe("EUR");
    expect(restoredSettings.theme).toBe("twilight-slate");
  });
});
