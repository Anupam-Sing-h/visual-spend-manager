import { Blob as NodeBlob } from "node:buffer";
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
import { parseSnapshot, SchemaValidationError } from "@/utils/validation";
import type { AppSettings } from "@/types/models";

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
});

describe("settings singleton (ADR-15 / FR-SET)", () => {
  it("first read seeds exactly one row with the documented defaults", async () => {
    const settings = await repo.getSettings();

    expect(settings.id).toBe("app-settings");
    expect(settings.theme).toBe("frost-light");
    expect(settings.accentColor).toBe("emerald");
    expect(settings.currencyCode).toBe("INR");
    expect(settings.autoSnapshotEnabled).toBe(true);
    expect(settings.hapticFeedbackEnabled).toBe(true);
    expect(settings.reduceTransparency).toBe(false);
    expect(settings.privacyShieldEnabled).toBe(false);

    const db = getDatabase();
    expect(await db.appSettings.count()).toBe(1);

    // second read returns the SAME row, no duplicate seeding
    expect(await repo.getSettings()).toEqual(settings);
    expect(await db.appSettings.count()).toBe(1);
  });

  it("patch merge preserves unspecified keys; sequential patches accumulate", async () => {
    await repo.getSettings();

    await repo.updateSettings({ currencyCode: "INR" });
    const afterBoth = await repo.updateSettings({ theme: "oled-black" });

    // second patch did NOT clobber the first
    expect(afterBoth.currencyCode).toBe("INR");
    expect(afterBoth.theme).toBe("oled-black");
    expect(afterBoth.id).toBe("app-settings");
    expect(afterBoth.hapticFeedbackEnabled).toBe(true); // untouched default

    expect(await getDatabase().appSettings.count()).toBe(1);
  });

  it("persists and validates the optional budget-model notice marker without altering financial settings", async () => {
    const before = await repo.getSettings();
    const stamp = "2026-10-21T00:00:00.000Z";
    await repo.updateSettings({ budgetModelNoticeDismissedAt: stamp });
    expect(await repo.getSettings()).toEqual({ ...before, budgetModelNoticeDismissedAt: stamp });
    await expect(repo.updateSettings({ budgetModelNoticeDismissedAt: "invalid" })).rejects.toBeInstanceOf(SchemaValidationError);
    const snapshot = parseSnapshot(await repo.createBackupSnapshot());
    expect(snapshot.data.settings.budgetModelNoticeDismissedAt).toBe(stamp);
  });

  it("rejects contract-breaking patches (unknown currency, bad theme)", async () => {
    // hostile runtime payloads (cast past the compile-time union) must still
    // be stopped by the schema guard at the storage boundary
    await expect(
      repo.updateSettings({ currencyCode: "JPY" } as unknown as Partial<AppSettings>)
    ).rejects.toBeInstanceOf(SchemaValidationError);
    await expect(
      repo.updateSettings({ theme: "solar-flare" } as unknown as Partial<AppSettings>)
    ).rejects.toBeInstanceOf(SchemaValidationError);

    // rejected patch left the row untouched (fresh seed = new defaults)
    const settings = await repo.getSettings();
    expect(settings.currencyCode).toBe("INR");
  });

  it("counts only live non-deleted expenses toward the audio-tick threshold", async () => {
    const cat = await repo.addCategoryNode({
      name: "Daily",
      icon: "coffee",
      colorHex: "#10B981",
      parentId: null,
      orderIndex: 0,
    });
    expect(await repo.hasExpenseCountAtLeast(0)).toBe(true);

    for (let i = 0; i < 9; i++) {
      await repo.addTransaction({
        amountCents: 100 + i,
        type: "expense",
        date: "2026-12-01",
        categoryId: cat.id,
        isRecurring: false,
      });
    }
    const deletedExpense = await repo.addTransaction({
      amountCents: 500,
      type: "expense",
      date: "2026-12-01",
      categoryId: cat.id,
      isRecurring: false,
    });
    await repo.deleteTransaction(deletedExpense.id);
    await repo.addTransaction({
      amountCents: 9000,
      type: "income",
      date: "2026-12-01",
      categoryId: cat.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 2000,
      type: "transfer",
      date: "2026-12-01",
      categoryId: cat.id,
      isRecurring: false,
    });

    expect(await repo.hasExpenseCountAtLeast(10)).toBe(false);

    await repo.addTransaction({
      amountCents: 300,
      type: "expense",
      date: "2026-12-01",
      categoryId: cat.id,
      isRecurring: false,
    });
    expect(await repo.hasExpenseCountAtLeast(10)).toBe(true);
  });

  it("preserves audioTickPrompt across restoreFromSnapshot when older backups lack it", async () => {
    const promptMarker = {
      status: "never" as const,
      decidedAt: "2026-12-04T09:00:00.000Z",
    };
    await repo.updateSettings({ audioTickPrompt: promptMarker });
    const legacyLike = await repo.createBackupSnapshot();
    delete legacyLike.settings.audioTickPrompt;

    await repo.restoreFromSnapshot(legacyLike);
    expect((await repo.getSettings()).audioTickPrompt).toEqual(promptMarker);

    await repo.clearAllData();
    const withIncoming = await repo.createBackupSnapshot();
    withIncoming.settings.audioTickPrompt = {
      status: "enabled",
      decidedAt: "2026-12-04T09:30:00.000Z",
    };
    await repo.restoreFromSnapshot(withIncoming);
    expect((await repo.getSettings()).audioTickPrompt).toEqual({
      status: "enabled",
      decidedAt: "2026-12-04T09:30:00.000Z",
    });

    await repo.updateSettings({
      audioTickEnabled: false,
      audioTickPrompt: promptMarker,
    });
    withIncoming.settings.audioTickEnabled = true;
    await repo.restoreFromSnapshot(withIncoming);
    expect((await repo.getSettings()).audioTickPrompt).toEqual({
      status: "enabled",
      decidedAt: "2026-12-04T09:30:00.000Z",
    });
  });

  it("manages largeAmountConfirmThresholdCents across updates, empty-vault currency switches, conversions, and restores (#20)", async () => {
    const initial = await repo.getSettings();
    expect(initial.largeAmountConfirmThresholdCents).toBeUndefined();

    const custom = await repo.updateSettings({
      largeAmountConfirmThresholdCents: 500_000,
    });
    expect(custom.largeAmountConfirmThresholdCents).toBe(500_000);

    // Clearing back to undefined omits the property so currency-aware default resumes.
    const cleared = await repo.updateSettings({
      largeAmountConfirmThresholdCents: undefined,
    });
    expect("largeAmountConfirmThresholdCents" in cleared).toBe(false);
    expect(cleared.largeAmountConfirmThresholdCents).toBeUndefined();

    // Reject invalid negative/float values.
    await expect(
      repo.updateSettings({ largeAmountConfirmThresholdCents: -10 })
    ).rejects.toBeInstanceOf(SchemaValidationError);
    await expect(
      repo.updateSettings({ largeAmountConfirmThresholdCents: 12.5 })
    ).rejects.toBeInstanceOf(SchemaValidationError);

    // Empty-vault switch resets non-zero custom threshold to target currency default...
    await repo.updateSettings({ largeAmountConfirmThresholdCents: 400_000 });
    const switchedEmpty = await repo.switchEmptyVaultCurrency(
      { currencyCode: "INR", currencyRevision: (await repo.getSettings()).currencyRevision },
      "USD"
    );
    expect(switchedEmpty?.currencyCode).toBe("USD");
    expect(switchedEmpty?.largeAmountConfirmThresholdCents).toBeUndefined();

    // ...and direct updateSettings({ currencyCode }) behaves identically while preserving 0 (never).
    await repo.updateSettings({ largeAmountConfirmThresholdCents: 0 });
    const switchedZero = await repo.updateSettings({ currencyCode: "EUR" });
    expect(switchedZero.largeAmountConfirmThresholdCents).toBe(0);

    // Convert non-empty vault with a custom threshold: converts atomically at rate.
    const cat = await repo.addCategoryNode({
      name: "Rent",
      icon: "home",
      colorHex: "#007AFF",
      parentId: null,
      orderIndex: 0,
    });
    await repo.addTransaction({
      amountCents: 100_000,
      type: "expense",
      date: "2026-12-01",
      categoryId: cat.id,
      isRecurring: false,
    });
    await repo.updateSettings({ largeAmountConfirmThresholdCents: 20_000 });
    const rate = parseCurrencyRate("80")!;
    const preview = await repo.previewCurrencyConversion({
      from: "EUR",
      to: "INR",
      rate,
    });
    const converted = await repo.convertVaultCurrency({
      from: "EUR",
      to: "INR",
      rate,
      expectedSnapshot: preview.snapshot,
    });
    expect(converted.settings.largeAmountConfirmThresholdCents).toBe(1_600_000);

    // Tiny positive custom threshold clamps to 1 minor unit rather than silently turning into 0 (off).
    await repo.updateSettings({ largeAmountConfirmThresholdCents: 10 });
    const tinyRate = parseCurrencyRate("0.01")!;
    const tinyPreview = await repo.previewCurrencyConversion({
      from: "INR",
      to: "USD",
      rate: tinyRate,
    });
    const clampedResult = await repo.convertVaultCurrency({
      from: "INR",
      to: "USD",
      rate: tinyRate,
      expectedSnapshot: tinyPreview.snapshot,
    });
    expect(clampedResult.settings.largeAmountConfirmThresholdCents).toBe(1);

    // Overflow rejects without mutating vault currency or existing threshold.
    await repo.updateSettings({ largeAmountConfirmThresholdCents: 99_000_000_000 });
    const hugeRate = parseCurrencyRate("10")!;
    const hugePreview = await repo.previewCurrencyConversion({
      from: "USD",
      to: "INR",
      rate: hugeRate,
    });
    await expect(
      repo.convertVaultCurrency({
        from: "USD",
        to: "INR",
        rate: hugeRate,
        expectedSnapshot: hugePreview.snapshot,
      })
    ).rejects.toBeInstanceOf(CurrencyConversionError);
    const afterAbort = await repo.getSettings();
    expect(afterAbort.currencyCode).toBe("USD");
    expect(afterAbort.largeAmountConfirmThresholdCents).toBe(99_000_000_000);

    // Restore adopts incoming backup's currency-coupled threshold rather than local vault's setting.
    const backup = await repo.createBackupSnapshot();
    backup.settings.currencyCode = "GBP";
    backup.settings.largeAmountConfirmThresholdCents = 75_000;
    await repo.updateSettings({ largeAmountConfirmThresholdCents: 0 });
    await repo.restoreFromSnapshot(backup);
    const restored = await repo.getSettings();
    expect(restored.currencyCode).toBe("GBP");
    expect(restored.largeAmountConfirmThresholdCents).toBe(75_000);
  });
});

describe("vault serialization layer (TECH §5 envelope / §16 flow)", () => {
  it("createBackupSnapshot emits a parseable v4 envelope incl. base64 receipts", async () => {
    await repo.updateSettings({ currencyCode: "EUR" });
    const cat = await repo.addCategoryNode({
      name: "Food",
      icon: "utensils",
      colorHex: "#00AA88",
      parentId: null,
      orderIndex: 0,
    });
    const tx = await repo.addTransaction({
      amountCents: 2500,
      type: "expense",
      date: "2026-08-25",
      categoryId: cat.id,
      isRecurring: false,
    });
    const bytes = new Uint8Array([42, 7, 13, 200]);
    await repo.attachReceipt(
      tx.id,
      new NodeBlob([bytes]) as unknown as Blob,
      "image/png"
    );
    await repo.setMonthlyBudget({
      monthYear: "2026-08",
      totalBudgetCapCents: 300000,
    });

    const snapshot = await repo.createBackupSnapshot();

    // passes the admission pipeline as a canonical v4 payload
    const parsed = parseSnapshot(snapshot);
    expect(parsed.kind).toBe("v4");

    expect(snapshot.transactions).toHaveLength(1);
    expect(snapshot.categories).toHaveLength(1);
    expect(snapshot.budgets).toHaveLength(1);
    expect(snapshot.settings.currencyCode).toBe("EUR");
    expect(snapshot.receipts).toHaveLength(1);

    // base64 decodes to EXACT fixture bytes (I13 transient exception works)
    const b64 = snapshot.receipts[0]!.base64Data;
    expect(Buffer.from(b64, "base64").equals(Buffer.from(bytes))).toBe(true);
    expect(snapshot.receipts[0]!.mimeType).toBe("image/png");
  });

  it("restore round-trip: create → wipe → restore rebuilds every store", async () => {
    const cat = await repo.addCategoryNode({
      name: "Transport",
      icon: "bus",
      colorHex: "#3355FF",
      parentId: null,
      orderIndex: 0,
    });
    const tx = await repo.addTransaction({
      amountCents: 1250,
      type: "expense",
      date: "2026-08-20",
      categoryId: cat.id,
      isRecurring: false,
      note: "metro card",
    });
    await repo.attachReceipt(
      tx.id,
      new NodeBlob([new Uint8Array([1, 2, 3, 4, 5])]) as unknown as Blob,
      "image/jpeg"
    );
    await repo.setMonthlyBudget({
      monthYear: "2026-08",
      totalBudgetCapCents: 150000,
      dailyBurnCapCents: 5000,
    });
    await repo.updateSettings({ accentColor: "violet" });

    const snapshot = await repo.createBackupSnapshot();

    await repo.clearAllData();
    const db = getDatabase();
    expect(await db.transactions.count()).toBe(0);
    expect(await db.categories.count()).toBe(0);
    expect(await db.budgets.count()).toBe(0);
    expect(await db.receiptBlobs.count()).toBe(0);

    await expect(repo.restoreFromSnapshot(snapshot)).resolves.toBe(true);

    expect(await db.transactions.count()).toBe(1);
    expect(await db.categories.count()).toBe(1);
    expect(await db.budgets.count()).toBe(1);
    expect(await db.receiptBlobs.count()).toBe(1);

    const restoredTx = await repo.getTransactionById(tx.id);
    expect(restoredTx!.note).toBe("metro card");

    const restoredReceipt = await db.receiptBlobs.toArray();
    expect(restoredReceipt[0]!.mimeType).toBe("image/jpeg");
    expect(restoredReceipt[0]!.byteSize).toBe(5);

    // settings singleton restored under its literal id
    const settings = await repo.getSettings();
    expect(settings.accentColor).toBe("violet");
    expect(settings.id).toBe("app-settings");
  });

  it("failed validation leaves current data untouched", async () => {
    const cat = await repo.addCategoryNode({
      name: "Keep Me",
      icon: "x",
      colorHex: "#FFFFFF",
      parentId: null,
      orderIndex: 0,
    });

    const garbage = { format: "nope" } as unknown as Parameters<
      typeof repo.restoreFromSnapshot
    >[0];
    await expect(repo.restoreFromSnapshot(garbage)).rejects.toBeInstanceOf(
      SchemaValidationError
    );

    // data survived the aborted restore
    expect(await repo.getAllCategoryNodes().then((n) => n[0]!.id)).toBe(cat.id);
  });
});
