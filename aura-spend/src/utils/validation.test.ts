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
  SchemaValidationError,
  SnapshotValidationError,
  TransactionInputSchema,
  detectSnapshotVersion,
  isAllowedReceiptMime,
  parseSnapshot,
  summarizeIssues,
  validateWith,
} from "@/utils/validation";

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
