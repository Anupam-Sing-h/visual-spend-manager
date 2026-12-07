import { describe, expect, it } from "vitest";
import * as v from "valibot";
import type {
  AppSettings,
  BackupSnapshotData,
  BaseEntity,
  CategoryNode,
  MonthlyBudgetConfig,
  Transaction,
} from "@/types/models";
import {
  AppSettingsSchema,
  BackupSnapshotSchema,
  CategoryNodeSchema,
  LegacySnapshotV30Schema,
  type LegacySnapshotV30,
  SchemaValidationError,
  SnapshotValidationError,
  TransactionInputSchema,
  detectSnapshotVersion,
  isAllowedReceiptMime,
  isRealCalendarDate,
  migrateV30ToV40,
  parseSnapshot,
  summarizeIssues,
  validateWith,
} from "@/utils/validation";
import { VaultEnvelopeSchema } from "@/services/security/cryptoVault";

// ---------------------------------------------------------------------------
// Fixture factories
// ---------------------------------------------------------------------------

const validTxInput: Omit<Transaction, keyof BaseEntity> = {
  amountCents: 4255,
  type: "expense",
  date: "2026-08-25",
  time: "09:30",
  categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  note: "flat white",
  tags: ["coffee", "workday"],
  isRecurring: false,
};

const validCategoryInput: Omit<CategoryNode, keyof BaseEntity> = {
  name: "Cafes & Coffee",
  icon: "coffee",
  colorHex: "#7CE3B5",
  parentId: null,
  orderIndex: 2,
  monthlyBudgetCapCents: 50000,
  isArchived: false,
};

const validSettings: AppSettings = {
  theme: "aurora-sage",
  accentColor: "emerald",
  currencyCode: "USD",
  autoSnapshotEnabled: true,
  reduceTransparency: false,
  hapticFeedbackEnabled: true,
  privacyShieldEnabled: false,
};

const baseFields: BaseEntity = {
  id: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  createdAt: "2026-08-01T10:00:00.000Z",
  updatedAt: "2026-08-02T10:00:00.000Z",
  isDeleted: false,
  syncStatus: "local_only",
  version: 1,
};

const makeV4Snapshot = (): BackupSnapshotData => ({
  format: "auraspend-vault",
  version: "4.0",
  exportedAt: "2026-08-25T12:00:00.000Z",
  categories: [{ ...baseFields, ...validCategoryInput, parentId: null }],
  transactions: [
    {
      ...baseFields,
      ...validTxInput,
      categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3302",
    },
  ],
  budgets: [
    {
      ...baseFields,
      monthYear: "2026-08",
      totalBudgetCapCents: 200000,
    } as MonthlyBudgetConfig,
  ],
  settings: { ...validSettings },
  receipts: [],
});

const makeLegacyV30Snapshot = () => ({
  version: "3.0",
  exportedAt: "2025-01-15T08:30:00Z",
  categories: [
    {
      id: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
      name: "Food & Dining",
      color: "#00AA88",
    },
  ],
  transactions: [
    {
      id: "3f2504e0-4f89-11d3-9a0c-0305e82c3302",
      amountCents: 1250,
      date: "2025-01-14",
      categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
      receiptPhotoUri: "data:image/jpeg;base64,/9j/4AAQ",
    },
  ],
  budgets: [
    {
      id: "3f2504e0-4f89-11d3-9a0c-0305e82c3303",
      monthYear: "2025-01",
      totalBudgetCapCents: 150000,
    },
  ],
  settings: {
    theme: "aurora-sage",
    currencyCode: "USD",
    legacyFlag: true,
  },
});

// ---------------------------------------------------------------------------
// TransactionInputSchema boundaries (PRD FR-LOG-01..04)
// ---------------------------------------------------------------------------

describe("TransactionInputSchema", () => {
  it("accepts a fully-populated valid input", () => {
    const parsed = v.parse(TransactionInputSchema, validTxInput);
    expect(parsed.amountCents).toBe(4255);
  });

  it("rejects non-integer and negative cents (I01)", () => {
    for (const bad of [42.55, -1, Number.NaN, Infinity]) {
      const result = v.safeParse(TransactionInputSchema, {
        ...validTxInput,
        amountCents: bad,
      });
      expect(result.success).toBe(false);
    }
  });

  it("enforces the note ≤500-char boundary (500 ok / 501 rejected)", () => {
    const at500 = v.safeParse(TransactionInputSchema, {
      ...validTxInput,
      note: "x".repeat(500),
    });
    expect(at500.success).toBe(true);

    const at501 = v.safeParse(TransactionInputSchema, {
      ...validTxInput,
      note: "x".repeat(501),
    });
    expect(at501.success).toBe(false);
  });

  it("enforces the ≤5-tags boundary (5 ok / 6 rejected) + element rules", () => {
    const five = ["a", "b", "c", "d", "e"];
    expect(
      v.safeParse(TransactionInputSchema, { ...validTxInput, tags: five }).success
    ).toBe(true);

    const six = ["a", "b", "c", "d", "e", "f"];
    expect(
      v.safeParse(TransactionInputSchema, { ...validTxInput, tags: six }).success
    ).toBe(false);

    // empty tag element rejected
    expect(
      v.safeParse(TransactionInputSchema, { ...validTxInput, tags: [""] }).success
    ).toBe(false);

    // duplicate tags rejected
    expect(
      v.safeParse(TransactionInputSchema, {
        ...validTxInput,
        tags: ["dupe", "dupe"],
      }).success
    ).toBe(false);
  });

  it.each([
    ["2026-8-25", false],
    ["25-08-2026", false],
    ["2026-02-30", false],
    ["2026-13-01", false],
    ["2024-02-29", true],
    ["2026-02-29", false],
    ["2026-12-31", true],
  ])("date %s -> %s (format AND real-calendar semantics)", (date, ok) => {
    expect(
      v.safeParse(TransactionInputSchema, { ...validTxInput, date }).success
    ).toBe(ok);
  });

  it.each([
    ["09:30", true],
    ["23:59", true],
    ["24:00", false],
    ["9:30", false],
    ["09:60", false],
    ["", false],
  ])("time %s -> %s", (time, ok) => {
    expect(
      v.safeParse(TransactionInputSchema, { ...validTxInput, time }).success
    ).toBe(ok);
  });

  it("rejects malformed category ids, types and recurrence frequencies", () => {
    expect(
      v.safeParse(TransactionInputSchema, { ...validTxInput, categoryId: "abc" })
        .success
    ).toBe(false);
    expect(
      v.safeParse(TransactionInputSchema, { ...validTxInput, type: "gift" })
        .success
    ).toBe(false);
    expect(
      v.safeParse(TransactionInputSchema, {
        ...validTxInput,
        isRecurring: true,
        recurringFrequency: "daily",
      }).success
    ).toBe(false);
  });

  it("omitting optional fields keeps the schema satisfied", () => {
    const minimal = v.parse(TransactionInputSchema, {
      amountCents: 100,
      type: "income",
      date: "2026-08-25",
      categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
      isRecurring: false,
    });
    expect(minimal.note).toBeUndefined();
    expect(minimal.tags).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// CategoryNodeSchema boundaries (PRD FR-CAT-01)
// ---------------------------------------------------------------------------

describe("CategoryNodeSchema", () => {
  it("accepts root nodes (parentId null) and hex colors", () => {
    const parsed = v.parse(CategoryNodeSchema, validCategoryInput);
    expect(parsed.parentId).toBeNull();
    expect(parsed.colorHex).toBe("#7CE3B5");
  });

  it.each([
    ["green", false],
    ["#000", false],
    ["#00AAFF", true],
    ["", false],
  ])("colorHex %s -> %s", (colorHex, ok) => {
    expect(
      v.safeParse(CategoryNodeSchema, { ...validCategoryInput, colorHex }).success
    ).toBe(ok);
  });

  it("rejects empty names and negative orderIndex", () => {
    expect(
      v.safeParse(CategoryNodeSchema, { ...validCategoryInput, name: "" }).success
    ).toBe(false);
    expect(
      v.safeParse(CategoryNodeSchema, { ...validCategoryInput, orderIndex: -1 })
        .success
    ).toBe(false);
  });

  it("rejects non-null bogus parentId", () => {
    expect(
      v.safeParse(CategoryNodeSchema, {
        ...validCategoryInput,
        parentId: "not-a-uuid",
      }).success
    ).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// AppSettingsSchema — unknown currency rejection (PRD FR-SET-03)
// ---------------------------------------------------------------------------

describe("AppSettingsSchema", () => {
  it("accepts the four supported currencies", () => {
    for (const currencyCode of ["USD", "EUR", "GBP", "INR"]) {
      expect(
        v.safeParse(AppSettingsSchema, { ...validSettings, currencyCode }).success
      ).toBe(true);
    }
  });

  it("rejects unknown currencies with an issue on currencyCode", () => {
    const result = v.safeParse(AppSettingsSchema, {
      ...validSettings,
      currencyCode: "JPY",
    });
    expect(result.success).toBe(false);
    const summary = summarizeIssues(result.issues ?? []);
    expect(summary[0]?.path).toBe("currencyCode");
  });

  it("rejects unknown themes and accents", () => {
    expect(
      v.safeParse(AppSettingsSchema, { ...validSettings, theme: "solar-flare" })
        .success
    ).toBe(false);
    expect(
      v.safeParse(AppSettingsSchema, {
        ...validSettings,
        accentColor: "magenta",
      }).success
    ).toBe(false);
  });

  it("rejects malformed lastSnapshotAt timestamps", () => {
    expect(
      v.safeParse(AppSettingsSchema, {
        ...validSettings,
        lastSnapshotAt: "yesterday",
      }).success
    ).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Snapshot envelopes — v4 accept, '2.1' explicit typed rejection
// ---------------------------------------------------------------------------

describe("snapshot schemas", () => {
  it("BackupSnapshotSchema accepts the canonical v4 envelope", () => {
    const parsed = v.parse(BackupSnapshotSchema, makeV4Snapshot());
    expect(parsed.version).toBe("4.0");
    expect(parsed.format).toBe("auraspend-vault");
  });

  it("v4 rejects a missing format literal and unknown extra keys", () => {
    const noFormat = { ...makeV4Snapshot() } as Record<string, unknown>;
    delete noFormat.format;
    expect(v.safeParse(BackupSnapshotSchema, noFormat).success).toBe(false);

    const extraKey = {
      ...makeV4Snapshot(),
      surprise: true,
    };
    expect(v.safeParse(BackupSnapshotSchema, extraKey).success).toBe(false);
  });

  it("v4 rejects snapshot receipts with disallowed mime types", () => {
    const snap = makeV4Snapshot();
    snap.receipts.push({
      receiptId: "3f2504e0-4f89-11d3-9a0c-0305e82c3304",
      transactionId: "3f2504e0-4f89-11d3-9a0c-0305e82c3302",
      mimeType: "application/pdf",
      base64Data: "AAAA",
    });
    expect(v.safeParse(BackupSnapshotSchema, snap).success).toBe(false);
  });

  it("LegacySnapshotV30Schema accepts the v3.0 shape incl. receiptPhotoUri", () => {
    const parsed = v.parse(LegacySnapshotV30Schema, makeLegacyV30Snapshot());
    expect(parsed.transactions[0]?.receiptPhotoUri).toContain("base64");
  });

  it("parseSnapshot admits v4 and flags kind='v4'", () => {
    const parsed = parseSnapshot(makeV4Snapshot());
    expect(parsed.kind).toBe("v4");
  });

  it("parseSnapshot admits legacy v3.0 and flags kind='legacy-v3.0'", () => {
    const parsed = parseSnapshot(makeLegacyV30Snapshot());
    expect(parsed.kind).toBe("legacy-v3.0");
  });

  it("parseSnapshot rejects '2.1' explicitly with a typed error", () => {
    const vite21 = { version: "2.1", stuff: {} };
    expect(() => parseSnapshot(vite21)).toThrowError(SnapshotValidationError);
    try {
      parseSnapshot(vite21);
      expect.unreachable("should have thrown");
    } catch (error) {
      const err = error as SnapshotValidationError;
      expect(err.code).toBe("unsupported_version_2_1");
      expect(err.detectedVersion).toBe("2.1");
    }
  });

  it("parseSnapshot throws invalid_snapshot for garbage and half-valid payloads", () => {
    expect(() => parseSnapshot({})).toThrowError(SnapshotValidationError);
    expect(() => parseSnapshot(null)).toThrowError(SnapshotValidationError);

    const brokenV4 = makeV4Snapshot() as unknown as Record<string, unknown>;
    brokenV4.exportedAt = "not-a-timestamp";
    try {
      parseSnapshot(brokenV4);
      expect.unreachable();
    } catch (error) {
      const err = error as SnapshotValidationError;
      expect(err.code).toBe("invalid_snapshot");
      expect(err.detectedVersion).toBe("4.0");
      expect(err.message).toContain("exportedAt");
    }
  });

  it.each([
    [{}, "unknown"],
    [{ version: "9.9" }, "unknown"],
    [{ version: "3.0" }, "3.0"],
    [null, "unknown"],
  ])("detectSnapshotVersion(%j) -> %s", (raw, expected) => {
    expect(detectSnapshotVersion(raw)).toBe(expected);
  });
});

// ---------------------------------------------------------------------------
// Generic helpers
// ---------------------------------------------------------------------------

describe("validateWith", () => {
  it("returns parsed output on success", () => {
    const out = validateWith("tx", TransactionInputSchema, validTxInput);
    expect(out.amountCents).toBe(4255);
  });

  it("throws SchemaValidationError with dot-paths on failure", () => {
    try {
      validateWith("tx", TransactionInputSchema, {
        ...validTxInput,
        note: "x".repeat(501),
      });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(SchemaValidationError);
      const err = error as SchemaValidationError;
      expect(err.issues.some((i) => i.path === "note")).toBe(true);
      expect(err.message).toContain("note");
    }
  });

  it("formats root-level failures with the (root) placeholder", () => {
    try {
      validateWith("tx", TransactionInputSchema, 42);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(SchemaValidationError);
      const err = error as SchemaValidationError;
      expect(err.issues[0]?.path).toBe("");
      expect(err.message).toContain("(root)");
    }
  });

  it("isAllowedReceiptMime whitelists jpeg/png/webp/heic only", () => {
    for (const mime of [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
    ]) {
      expect(isAllowedReceiptMime(mime)).toBe(true);
    }
    for (const mime of ["image/gif", "application/pdf", "", "image/JPEG"]) {
      expect(isAllowedReceiptMime(mime)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// migrateV30ToV40 Exhaustive Edge-Case & Fallback Coverage
// ---------------------------------------------------------------------------

describe("migrateV30ToV40 (S06-T06)", () => {
  it("migrates clean legacy v3.0 snapshot with inline receipts", () => {
    const legacy: LegacySnapshotV30 = {
      version: "3.0",
      exportedAt: "2026-08-20T10:00:00.000Z",
      categories: [
        {
          id: "cat-1",
          name: "Food",
          icon: "utensils",
          colorHex: "#10b981",
          parentId: null,
          orderIndex: 0,
          monthlyBudgetCapCents: 50000,
          isArchived: false,
          createdAt: "2026-08-01T00:00:00.000Z",
          updatedAt: "2026-08-01T00:00:00.000Z",
          isDeleted: false,
          version: 1,
        },
      ],
      transactions: [
        {
          id: "tx-1",
          amountCents: 1500,
          type: "expense",
          date: "2026-08-15",
          time: "12:30",
          categoryId: "cat-1",
          note: "Lunch",
          tags: ["food", "work"],
          isRecurring: true,
          recurringFrequency: "weekly",
          receiptPhotoUri: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          createdAt: "2026-08-15T12:30:00.000Z",
          updatedAt: "2026-08-15T12:30:00.000Z",
          isDeleted: false,
        },
      ],
      budgets: [
        {
          id: "b-1",
          monthYear: "2026-08",
          totalBudgetCapCents: 100000,
          dailyBurnCapCents: 3300,
          paydayStartDay: 5,
          createdAt: "2026-08-01T00:00:00.000Z",
          updatedAt: "2026-08-01T00:00:00.000Z",
          isDeleted: false,
          version: 1,
        },
      ],
      settings: {
        currencyCode: "EUR",
      },
    };

    const migrated = migrateV30ToV40(legacy);
    expect(migrated.version).toBe("4.0");
    expect(migrated.format).toBe("auraspend-vault");
    expect(migrated.exportedAt).toBe("2026-08-20T10:00:00.000Z");
    expect(migrated.categories).toHaveLength(1);
    expect(migrated.transactions).toHaveLength(1);
    expect(migrated.budgets).toHaveLength(1);
    expect(migrated.receipts).toHaveLength(1);
    expect(migrated.receipts[0]!.mimeType).toBe("image/png");
    expect(migrated.receipts[0]!.transactionId).toBe(migrated.transactions[0]!.id);
    expect(migrated.settings.currencyCode).toBe("EUR");
  });

  it("handles corrupted category fields with safe fallbacks", () => {
    const legacy = {
      version: "3.0" as const,
      categories: [
        {
          // missing id, missing name, missing icon, invalid colorHex, invalid orderIndex
          colorHex: "invalid-color",
          orderIndex: "not-a-number" as unknown as number,
        },
        {
          id: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
          name: "Groceries",
          icon: "shopping-bag",
          colorHex: "#3b82f6",
          parentId: "3f2504e0-4f89-11d3-9a0c-0305e82c3300",
          orderIndex: 3,
          monthlyBudgetCapCents: 12000,
          isArchived: true,
          isDeleted: true,
          version: 2,
        },
      ],
      transactions: [],
      budgets: [],
      settings: {},
    };

    const migrated = migrateV30ToV40(legacy as unknown as LegacySnapshotV30);
    expect(migrated.categories).toHaveLength(2);

    // Fallback item
    const first = migrated.categories[0]!;
    expect(first.id).toBeTruthy();
    expect(first.name).toBe("Category 1");
    expect(first.icon).toBe("tag");
    expect(first.colorHex).toBe("#64748b");
    expect(first.parentId).toBeNull();
    expect(first.orderIndex).toBe(0);
    expect(first.monthlyBudgetCapCents).toBeUndefined();

    // Valid item
    const second = migrated.categories[1]!;
    expect(second.id).toBe("3f2504e0-4f89-11d3-9a0c-0305e82c3301");
    expect(second.name).toBe("Groceries");
    expect(second.colorHex).toBe("#3b82f6");
    expect(second.parentId).toBe("3f2504e0-4f89-11d3-9a0c-0305e82c3300");
    expect(second.orderIndex).toBe(3);
    expect(second.monthlyBudgetCapCents).toBe(12000);
    expect(second.isArchived).toBe(true);
    expect(second.isDeleted).toBe(true);
    expect(second.version).toBe(2);
  });

  it("handles corrupted transaction fields and raw base64 receipts", () => {
    const legacy = {
      version: "3.0" as const,
      categories: [],
      transactions: [
        {
          // non-numeric amountCents, invalid type, missing date, mixed tags, raw base64 receipt
          amountCents: "5000" as unknown as number,
          type: "income" as const,
          categoryId: "cat-1",
          tags: ["valid", 123 as unknown as string, null as unknown as string],
          receiptPhotoUri: "QUJDREVGR0g=", // raw base64 (no data: prefix)
        },
        {
          amountCents: 3000,
          type: "transfer" as const,
          date: "2026-08-10",
          time: "10:00",
          categoryId: "cat-2",
          note: "Transfer funds",
          tags: "not-an-array" as unknown as string[],
          isRecurring: false,
          receiptId: "3f2504e0-4f89-11d3-9a0c-0305e82c3399",
          receiptPhotoUri: "data:image/webp;base64,V0VCUA==",
        },
        {
          amountCents: 1000,
          type: "unknown-type" as unknown as "expense",
          categoryId: "cat-3",
        },
      ],
      budgets: [],
      settings: {},
    };

    const migrated = migrateV30ToV40(legacy as unknown as LegacySnapshotV30);
    expect(migrated.transactions).toHaveLength(3);
    expect(migrated.receipts).toHaveLength(2);

    const tx0 = migrated.transactions[0]!;
    expect(tx0.amountCents).toBe(0); // non-numeric converted to 0
    expect(tx0.type).toBe("income");
    expect(tx0.tags).toEqual(["valid"]);
    expect(tx0.receiptId).toBeTruthy();

    const rc0 = migrated.receipts[0]!;
    expect(rc0.mimeType).toBe("image/jpeg"); // default fallback mimeType
    expect(rc0.base64Data).toBe("QUJDREVGR0g=");

    const tx1 = migrated.transactions[1]!;
    expect(tx1.type).toBe("transfer");
    expect(tx1.tags).toBeUndefined();
    expect(tx1.receiptId).toBe("3f2504e0-4f89-11d3-9a0c-0305e82c3399");

    const rc1 = migrated.receipts[1]!;
    expect(rc1.mimeType).toBe("image/webp");
    expect(rc1.receiptId).toBe("3f2504e0-4f89-11d3-9a0c-0305e82c3399");

    const tx2 = migrated.transactions[2]!;
    expect(tx2.type).toBe("expense"); // fallback for invalid type
  });

  it("handles corrupted budget configs and currency settings fallbacks", () => {
    const legacy = {
      version: "3.0" as const,
      categories: [],
      transactions: [],
      budgets: [
        {
          // missing monthYear, non-numeric totalBudgetCapCents
          totalBudgetCapCents: "1000" as unknown as number,
          dailyBurnCapCents: 500,
        },
        {
          monthYear: "2026-09",
          totalBudgetCapCents: 80000,
          paydayStartDay: 15,
        },
      ],
      settings: {
        currencyCode: "JPY", // unsupported in v4.0 -> defaults to INR (FR-SET-07)
      },
    };

    const migrated = migrateV30ToV40(legacy as unknown as LegacySnapshotV30);
    expect(migrated.budgets).toHaveLength(2);
    expect(migrated.budgets[0]!.totalBudgetCapCents).toBe(0);
    expect(migrated.budgets[0]!.dailyBurnCapCents).toBe(500);
    expect(migrated.budgets[0]!.paydayStartDay).toBe(1);
    expect(migrated.budgets[1]!.paydayStartDay).toBe(15);
    expect(migrated.settings.currencyCode).toBe("INR");
  });

  it.each(["EUR", "GBP", "INR", "USD"] as const)(
    "preserves supported currency code %s in settings migration",
    (currency) => {
      const migrated = migrateV30ToV40({
        version: "3.0",
        categories: [],
        transactions: [],
        budgets: [],
        settings: { currencyCode: currency },
      } as unknown as LegacySnapshotV30);
      expect(migrated.settings.currencyCode).toBe(currency);
    }
  );

  it("falls back exportedAt when missing or invalid", () => {
    const migrated = migrateV30ToV40({
      version: "3.0",
      exportedAt: "invalid-date",
      categories: [],
      transactions: [],
      budgets: [],
      settings: {},
    } as unknown as LegacySnapshotV30);
    expect(migrated.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

// ---------------------------------------------------------------------------
// VaultEnvelopeSchema & BackupSnapshotSchema validation tests
// ---------------------------------------------------------------------------

describe("VaultEnvelopeSchema (S06-T04)", () => {
  const validEnvelope = {
    format: "auraspend-vault",
    version: "4.0",
    createdAt: "2026-08-25T10:00:00.000Z",
    kdf: {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 600000,
      salt: "c2FsdHNhbHRzYWx0c2FsdA==",
    },
    cipher: {
      name: "AES-GCM",
      bits: 256,
      iv: "aXZpdml2aXZpdml2",
    },
    ciphertext: "ZW5jcnlwdGVkY2lwaGVydGV4dA==",
  };

  it("accepts valid vault envelope conforming to TECH §16", () => {
    const result = v.safeParse(VaultEnvelopeSchema, validEnvelope);
    expect(result.success).toBe(true);
  });

  it("rejects envelope with invalid format or version", () => {
    expect(
      v.safeParse(VaultEnvelopeSchema, { ...validEnvelope, format: "wrong" })
        .success
    ).toBe(false);
    expect(
      v.safeParse(VaultEnvelopeSchema, { ...validEnvelope, version: "3.0" })
        .success
    ).toBe(false);
  });

  it("rejects envelope with iterations below 600,000", () => {
    const downgraded = {
      ...validEnvelope,
      kdf: { ...validEnvelope.kdf, iterations: 100000 },
    };
    expect(v.safeParse(VaultEnvelopeSchema, downgraded).success).toBe(false);
  });

  it("rejects envelope with invalid cipher or missing ciphertext", () => {
    expect(
      v.safeParse(VaultEnvelopeSchema, {
        ...validEnvelope,
        cipher: { ...validEnvelope.cipher, bits: 128 },
      }).success
    ).toBe(false);
    expect(
      v.safeParse(VaultEnvelopeSchema, {
        ...validEnvelope,
        ciphertext: "",
      }).success
    ).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Fine-grained schema and primitive branch coverage
// ---------------------------------------------------------------------------

describe("isRealCalendarDate edge cases", () => {
  it("rejects non-integer parts and out-of-range dates", () => {
    expect(isRealCalendarDate("2026-aa-bb")).toBe(false);
    expect(isRealCalendarDate("2026-02-29")).toBe(false); // 2026 is not a leap year
    expect(isRealCalendarDate("2024-02-29")).toBe(true);  // 2024 is a leap year
    expect(isRealCalendarDate("2026-00-15")).toBe(false);
    expect(isRealCalendarDate("2026-13-15")).toBe(false);
    expect(isRealCalendarDate("2026-04-31")).toBe(false); // April has 30 days
  });
});

describe("Detailed schema branch coverage", () => {
  it("covers recurringFrequency and metadata variants in migrateV30ToV40", () => {
    const migrated = migrateV30ToV40({
      version: "3.0",
      categories: [
        {
          id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
          name: "Utilities",
          icon: "bolt",
          colorHex: "#10b981",
          parentId: "",
          isArchived: false,
          isDeleted: false,
          createdAt: "2026-08-01T00:00:00.000Z",
          updatedAt: "2026-08-01T00:00:00.000Z",
          version: 3,
        },
      ],
      transactions: [
        {
          id: "3f2504e0-4f89-41d3-9a0c-0305e82c3302",
          amountCents: 8500,
          type: "expense",
          date: "2026-08-10",
          time: "14:30",
          categoryId: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
          note: "Electric bill",
          isRecurring: true,
          recurringFrequency: "yearly",
          createdAt: "2026-08-10T14:30:00.000Z",
          updatedAt: "2026-08-10T14:30:00.000Z",
          isDeleted: true,
          version: 5,
        },
        {
          id: "3f2504e0-4f89-41d3-9a0c-0305e82c3303",
          amountCents: 5000,
          type: "expense",
          date: "2026-08-12",
          categoryId: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
          isRecurring: true,
          recurringFrequency: "monthly",
        },
      ],
      budgets: [
        {
          id: "3f2504e0-4f89-41d3-9a0c-0305e82c3304",
          monthYear: "2026-08",
          totalBudgetCapCents: 200000,
          dailyBurnCapCents: 6500,
          paydayStartDay: 1,
          createdAt: "2026-08-01T00:00:00.000Z",
          updatedAt: "2026-08-01T00:00:00.000Z",
          isDeleted: false,
          version: 2,
        },
      ],
      settings: {
        currencyCode: "GBP",
      },
    } as unknown as LegacySnapshotV30);

    expect(migrated.categories[0]!.version).toBe(3);
    expect(migrated.transactions[0]!.recurringFrequency).toBe("yearly");
    expect(migrated.transactions[0]!.time).toBe("14:30");
    expect(migrated.transactions[0]!.note).toBe("Electric bill");
    expect(migrated.transactions[0]!.isDeleted).toBe(true);
    expect(migrated.transactions[0]!.version).toBe(5);
    expect(migrated.transactions[1]!.recurringFrequency).toBe("monthly");
    expect(migrated.budgets[0]!.version).toBe(2);
    expect(migrated.settings.currencyCode).toBe("GBP");
  });

  it("covers AppSettingsSchema with lastSnapshotAt", () => {
    const settings = {
      theme: "oled-black" as const,
      accentColor: "violet" as const,
      currencyCode: "INR" as const,
      autoSnapshotEnabled: true,
      lastSnapshotAt: "2026-08-25T12:00:00.000Z",
      reduceTransparency: true,
      hapticFeedbackEnabled: false,
      privacyShieldEnabled: true,
    };
    expect(v.safeParse(AppSettingsSchema, settings).success).toBe(true);
  });

  it("covers AppSettingsSchema with onboardingCompletedAt (P1-08)", () => {
    const base = {
      theme: "frost-light" as const,
      accentColor: "emerald" as const,
      currencyCode: "INR" as const,
      autoSnapshotEnabled: true,
      reduceTransparency: false,
      hapticFeedbackEnabled: true,
      privacyShieldEnabled: false,
    };
    // Absent (pre-P1-08 rows) validates — forward-compatible, no migration.
    expect(v.safeParse(AppSettingsSchema, base).success).toBe(true);
    // Present stamps validate; malformed stamps reject.
    expect(
      v.safeParse(AppSettingsSchema, {
        ...base,
        onboardingCompletedAt: "2026-10-07T12:00:00.000Z",
      }).success
    ).toBe(true);
    expect(
      v.safeParse(AppSettingsSchema, {
        ...base,
        onboardingCompletedAt: "not-a-timestamp",
      }).success
    ).toBe(false);
  });

  it("covers AppSettingsSchema with taxonomySeededAt (P1-08a)", () => {
    const base = {
      theme: "frost-light" as const,
      accentColor: "emerald" as const,
      currencyCode: "INR" as const,
      autoSnapshotEnabled: true,
      reduceTransparency: false,
      hapticFeedbackEnabled: true,
      privacyShieldEnabled: false,
    };
    expect(v.safeParse(AppSettingsSchema, base).success).toBe(true);
    expect(
      v.safeParse(AppSettingsSchema, {
        ...base,
        taxonomySeededAt: "2026-10-07T12:00:00.000Z",
      }).success
    ).toBe(true);
    for (const status of ["enabled", "never", "settings"] as const) {
      expect(
        v.safeParse(AppSettingsSchema, {
          ...base,
          audioTickPrompt: { status, decidedAt: "2026-12-04T09:00:00.000Z" },
        }).success
      ).toBe(true);
    }
    expect(
      v.safeParse(AppSettingsSchema, {
        ...base,
        audioTickPrompt: { status: "later", decidedAt: "2026-12-04T09:00:00.000Z" },
      }).success
    ).toBe(false);
    expect(
      v.safeParse(AppSettingsSchema, {
        ...base,
        audioTickPrompt: { status: "never", decidedAt: "not-a-timestamp" },
      }).success
    ).toBe(false);
  });

  it("covers TransactionInputSchema with billId and recurring frequencies", () => {
    const tx = {
      ...validTxInput,
      billId: "3f2504e0-4f89-41d3-9a0c-0305e82c3305",
      isRecurring: true,
      recurringFrequency: "yearly" as const,
    };
    expect(v.safeParse(TransactionInputSchema, tx).success).toBe(true);
  });

  it("handles completely empty legacy snapshot object", () => {
    const migrated = migrateV30ToV40({ version: "3.0" } as unknown as LegacySnapshotV30);
    expect(migrated.categories).toEqual([]);
    expect(migrated.transactions).toEqual([]);
    expect(migrated.budgets).toEqual([]);
    expect(migrated.receipts).toEqual([]);
    expect(migrated.settings.currencyCode).toBe("INR");
  });

  it("handles unmapped but valid UUID categoryId and invalid string receiptId in migration", () => {
    const unmappedCatId = "3f2504e0-4f89-41d3-9a0c-0305e82c3399";
    const validBudgetId = "3f2504e0-4f89-41d3-9a0c-0305e82c3388";
    const migrated = migrateV30ToV40({
      version: "3.0",
      categories: [
        {
          id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
          name: "Sub",
          icon: "tag",
          colorHex: "#10b981",
          parentId: unmappedCatId, // valid UUID not in categoryIdMap
        },
      ],
      transactions: [
        {
          id: "3f2504e0-4f89-41d3-9a0c-0305e82c3302",
          amountCents: 1000,
          type: "expense",
          date: "2026-08-10",
          categoryId: unmappedCatId, // valid UUID not in categoryIdMap
          receiptId: "legacy-receipt-non-uuid", // non-empty string that is NOT a UUID
        },
      ],
      budgets: [
        {
          id: validBudgetId,
          monthYear: "2026-08",
          totalBudgetCapCents: 50000,
        },
      ],
    } as unknown as LegacySnapshotV30);

    expect(migrated.categories[0]!.parentId).toBe(unmappedCatId);
    expect(migrated.transactions[0]!.categoryId).toBe(unmappedCatId);
    expect(migrated.transactions[0]!.receiptId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
    expect(migrated.budgets[0]!.id).toBe(validBudgetId);
  });

  it("parseSnapshot formats root-level failure in snapshotValidationError message", () => {
    try {
      parseSnapshot("not-an-object");
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(SnapshotValidationError);
      expect((err as SnapshotValidationError).message).toContain("(root)");
    }
  });

  it("validates optional largeAmountConfirmThresholdCents bounds on AppSettingsSchema", () => {
    expect(v.safeParse(AppSettingsSchema, validSettings).success).toBe(true);
    expect(
      v.safeParse(AppSettingsSchema, {
        ...validSettings,
        largeAmountConfirmThresholdCents: 0,
      }).success
    ).toBe(true);
    expect(
      v.safeParse(AppSettingsSchema, {
        ...validSettings,
        largeAmountConfirmThresholdCents: 99_999_999_999,
      }).success
    ).toBe(true);
    expect(
      v.safeParse(AppSettingsSchema, {
        ...validSettings,
        largeAmountConfirmThresholdCents: -1,
      }).success
    ).toBe(false);
    expect(
      v.safeParse(AppSettingsSchema, {
        ...validSettings,
        largeAmountConfirmThresholdCents: 100.5,
      }).success
    ).toBe(false);
    expect(
      v.safeParse(AppSettingsSchema, {
        ...validSettings,
        largeAmountConfirmThresholdCents: 100_000_000_000,
      }).success
    ).toBe(false);
  });
});


