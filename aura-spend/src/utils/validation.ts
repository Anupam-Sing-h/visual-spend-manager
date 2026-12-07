import * as v from "valibot";
import type {
  AppSettings,
  BackupSnapshotData,
  CategoryNode,
  MonthlyBudgetConfig,
  Transaction,
} from "@/types/models";

/**
 * Runtime validation pack (S02-T02 · invariant I12 — valibot only).
 *
 * Boundaries come straight from PRD §7 (note ≤500 chars, ≤5 tags, receipt
 * media whitelist) and TECH §5 (snapshot envelope + legacy '3.0' note).
 * Integer-cents rejection (I01) lives here because TypeScript cannot express
 * integer-only numbers — see the float-contract note in types/models.ts.
 */

// ---------------------------------------------------------------------------
// Shared error types
// ---------------------------------------------------------------------------

export interface ValidationIssueSummary {
  path: string;
  message: string;
}

/** Raised when an input fails its schema (repository intake boundaries). */
export class SchemaValidationError extends Error {
  readonly name = "SchemaValidationError";
  readonly issues: ValidationIssueSummary[];

  constructor(context: string, issues: ValidationIssueSummary[]) {
    super(
      `${context}: ${issues.map((i) => `${i.path || "(root)"} ${i.message}`).join("; ")}`
    );
    this.issues = issues;
  }
}

export type SnapshotVersionTag = "4.0" | "3.0" | "2.1" | "unknown";

/**
 * Raised when a snapshot payload cannot be admitted. `code` distinguishes
 * the explicitly-rejected Vite-era '2.1' files from generic malformed input.
 */
export class SnapshotValidationError extends Error {
  readonly name = "SnapshotValidationError";
  readonly code: "unsupported_version_2_1" | "invalid_snapshot";
  readonly detectedVersion: SnapshotVersionTag;

  constructor(
    code: "unsupported_version_2_1" | "invalid_snapshot",
    detectedVersion: SnapshotVersionTag,
    message: string
  ) {
    super(message);
    this.code = code;
    this.detectedVersion = detectedVersion;
  }
}

// ---------------------------------------------------------------------------
// Primitive building blocks
// ---------------------------------------------------------------------------

/** Integer cents (I01) — floats and negatives never enter storage. */
export const CentsSchema = v.pipe(
  v.number(),
  v.integer("amounts are stored as integer cents; floats are rejected"),
  v.minValue(0, "amounts must not be negative")
);

/** UUIDv4-shaped identifier (I02). */
export const UuidSchema = v.pipe(v.string(), v.uuid());

/** Vault currency code (PRD FR-SET-03). */
export const CurrencyCodeSchema = v.picklist(["USD", "EUR", "GBP", "INR"]);

/** Timezone-naive calendar date, YYYY-MM-DD (string ops only — no Date drift). */
export const IsoDateSchema = v.pipe(
  v.string(),
  v.regex(/^\d{4}-\d{2}-\d{2}$/, "date must match YYYY-MM-DD"),
  v.check(isRealCalendarDate, "date must be a real calendar day")
);

/** Timezone-naive month key, YYYY-MM. */
export const MonthYearSchema = v.pipe(
  v.string(),
  v.regex(/^\d{4}-(0[1-9]|1[0-2])$/, "monthYear must match YYYY-MM")
);

/** HH:mm 24-hour clock stamp. */
export const TimeOfDaySchema = v.pipe(
  v.string(),
  v.regex(/^([01]\d|2[0-3]):[0-5]\d$/, "time must match HH:mm (24h)")
);

/** Validates YYYY-MM-DD against the real calendar using UTC-only math. */
export function isRealCalendarDate(value: string): boolean {
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

// ---------------------------------------------------------------------------
// Entity input schemas (creation/update boundaries)
// ---------------------------------------------------------------------------

export const TransactionTypeSchema = v.picklist([
  "expense",
  "income",
  "transfer",
]);

export const RecurringFrequencySchema = v.picklist([
  "weekly",
  "monthly",
  "yearly",
]);

/** Transaction creation intake (PRD FR-LOG-01..04 boundaries). */
export const TransactionInputSchema = v.object({
  amountCents: CentsSchema,
  type: TransactionTypeSchema,
  date: IsoDateSchema,
  time: v.optional(TimeOfDaySchema),
  categoryId: UuidSchema,
  note: v.optional(v.pipe(v.string(), v.maxLength(500, "note exceeds 500 chars"))),
  tags: v.optional(
    v.pipe(
      v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(32))),
      v.maxLength(5, "at most 5 tags"),
      v.check((tags) => new Set(tags).size === tags.length, "tags must be unique")
    )
  ),
  isRecurring: v.boolean(),
  recurringFrequency: v.optional(RecurringFrequencySchema),
  receiptId: v.optional(UuidSchema),
  /** Owning bill for materialized occurrences (S03-T13). */
  billId: v.optional(UuidSchema),
});

export type TransactionInput = v.InferOutput<typeof TransactionInputSchema>;

/** Category node intake (PRD FR-CAT-01 boundaries). */
export const CategoryNodeSchema = v.object({
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  icon: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  colorHex: v.pipe(
    v.string(),
    v.regex(/^#[0-9a-fA-F]{6}$/, "colorHex must match #RRGGBB")
  ),
  parentId: v.nullable(UuidSchema),
  orderIndex: v.pipe(v.number(), v.integer(), v.minValue(0)),
  monthlyBudgetCapCents: v.optional(CentsSchema),
  isArchived: v.optional(v.boolean()),
  systemKey: v.optional(v.literal("uncategorized")),
});

export type CategoryNodeInput = v.InferOutput<typeof CategoryNodeSchema>;

/** Monthly budget intake (PRD FR-CAL-03 calibration source). */
export const MonthlyBudgetInputSchema = v.object({
  monthYear: MonthYearSchema,
  totalBudgetCapCents: CentsSchema,
  dailyBurnCapCents: v.optional(CentsSchema),
  paydayStartDay: v.optional(
    v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(31))
  ),
});

export type MonthlyBudgetInput = v.InferOutput<typeof MonthlyBudgetInputSchema>;

/** Bill definition intake (PRD FR-BILL-01 boundaries · S03-T12). */
export const BillFrequencySchema = v.picklist(["weekly", "monthly", "yearly"]);

export const BillDefinitionInputSchema = v.object({
  title: v.pipe(v.string(), v.minLength(1), v.maxLength(80)),
  icon: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  colorHex: v.pipe(
    v.string(),
    v.regex(/^#[0-9a-fA-F]{6}$/, "colorHex must match #RRGGBB")
  ),
  amountCents: CentsSchema,
  frequency: BillFrequencySchema,
  nextDueDate: IsoDateSchema,
  autoLog: v.boolean(),
  isActive: v.boolean(),
  categoryId: UuidSchema,
});

export type BillDefinitionInput = v.InferOutput<typeof BillDefinitionInputSchema>;

/** Owner-confirmed one-shot re-denomination audit (issue #28, model a). */
export const CurrencyConversionRecordSchema = v.object({
  from: CurrencyCodeSchema,
  to: CurrencyCodeSchema,
  rate: v.pipe(
    v.string(),
    v.regex(
      /^\d{1,9}(?:\.\d{1,6})?$/,
      "rate must be a positive decimal with up to 6 fraction digits"
    )
  ),
  convertedAt: v.pipe(v.string(), v.isoTimestamp()),
  transactionCount: v.pipe(v.number(), v.integer(), v.minValue(0)),
  categoryCapCount: v.pipe(v.number(), v.integer(), v.minValue(0)),
  budgetCount: v.pipe(v.number(), v.integer(), v.minValue(0)),
  billCount: v.pipe(v.number(), v.integer(), v.minValue(0)),
  totalBeforeCents: CentsSchema,
  totalAfterCents: CentsSchema,
});

/** One-time month-budget suggestion marker (issue #18). */
export const BudgetSuggestionStateSchema = v.variant("status", [
  v.object({
    status: v.literal("observing"),
    startedOn: IsoDateSchema,
  }),
  v.object({
    status: v.literal("offered"),
    offerId: UuidSchema,
    offeredAt: v.pipe(v.string(), v.isoTimestamp()),
    targetMonth: MonthYearSchema,
  }),
  v.object({
    status: v.literal("resolved"),
    outcome: v.picklist(["accepted", "skipped", "suppressed", "retired"]),
    resolvedAt: v.pipe(v.string(), v.isoTimestamp()),
  }),
]);

/** One-time Tier-3 audio-tick prompt marker (issue #23). */
export const AudioTickPromptStateSchema = v.object({
  status: v.picklist(["enabled", "never", "settings"]),
  decidedAt: v.pipe(v.string(), v.isoTimestamp()),
});

/** Settings payload (unknown currency codes are rejected here — PRD FR-SET-03). */
export const AppSettingsSchema = v.object({
  theme: v.picklist([
    "aurora-sage",
    "twilight-slate",
    "frost-light",
    "oled-black",
    "porcelain",
    "sandstone",
    "evergreen",
    "midnight",
  ]),
  accentColor: v.picklist(["emerald", "violet", "cyan", "amber"]),
  currencyCode: CurrencyCodeSchema,
  currencyRevision: v.optional(UuidSchema),
  currencyConfirmedAt: v.optional(v.pipe(v.string(), v.isoTimestamp())),
  autoSnapshotEnabled: v.boolean(),
  lastSnapshotAt: v.optional(v.pipe(v.string(), v.isoTimestamp())),
  reduceTransparency: v.boolean(),
  hapticFeedbackEnabled: v.boolean(),
  audioTickEnabled: v.optional(v.boolean()),
  audioTickPrompt: v.optional(AudioTickPromptStateSchema),
  largeAmountConfirmThresholdCents: v.optional(
    v.pipe(
      v.number(),
      v.integer("amounts are stored as integer cents; floats are rejected"),
      v.minValue(0, "threshold must not be negative"),
      v.maxValue(99_999_999_999, "threshold exceeds supported limit")
    )
  ),
  privacyShieldEnabled: v.boolean(),
  onboardingCompletedAt: v.optional(v.pipe(v.string(), v.isoTimestamp())),
  taxonomySeededAt: v.optional(v.pipe(v.string(), v.isoTimestamp())),
  budgetModelNoticeDismissedAt: v.optional(v.pipe(v.string(), v.isoTimestamp())),
  budgetSuggestion: v.optional(BudgetSuggestionStateSchema),
  lastCurrencyConversion: v.optional(CurrencyConversionRecordSchema),
});

export type AppSettingsInput = v.InferOutput<typeof AppSettingsSchema>;

// ---------------------------------------------------------------------------
// Snapshot envelopes (vault plaintext payloads — TECH §5)
// ---------------------------------------------------------------------------

const BaseEntityShape = {
  currencyRevision: v.optional(UuidSchema),
  id: UuidSchema,
  createdAt: v.pipe(v.string(), v.isoTimestamp()),
  updatedAt: v.pipe(v.string(), v.isoTimestamp()),
  isDeleted: v.boolean(),
  syncStatus: v.picklist(["local_only", "pending_upload", "synced", "conflict"]),
  version: v.pipe(v.number(), v.integer(), v.minValue(1)),
};

/** Full persisted transaction as found inside a snapshot. */
export const StoredTransactionSchema = v.strictObject({
  ...BaseEntityShape,
  amountCents: CentsSchema,
  type: TransactionTypeSchema,
  date: IsoDateSchema,
  time: v.optional(TimeOfDaySchema),
  categoryId: UuidSchema,
  note: v.optional(v.pipe(v.string(), v.maxLength(500))),
  tags: v.optional(
    v.pipe(
      v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(32))),
      v.maxLength(5)
    )
  ),
  isRecurring: v.boolean(),
  recurringFrequency: v.optional(RecurringFrequencySchema),
  receiptId: v.optional(UuidSchema),
  billId: v.optional(UuidSchema),
});

/** Full persisted category node as found inside a snapshot. */
export const StoredCategoryNodeSchema = v.strictObject({
  ...BaseEntityShape,
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  icon: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  colorHex: v.pipe(v.string(), v.regex(/^#[0-9a-fA-F]{6}$/)),
  parentId: v.nullable(UuidSchema),
  orderIndex: v.pipe(v.number(), v.integer(), v.minValue(0)),
  monthlyBudgetCapCents: v.optional(CentsSchema),
  isArchived: v.optional(v.boolean()),
  systemKey: v.optional(v.literal("uncategorized")),
});

/** Full persisted monthly budget as found inside a snapshot. */
export const StoredMonthlyBudgetSchema = v.strictObject({
  ...BaseEntityShape,
  monthYear: MonthYearSchema,
  totalBudgetCapCents: CentsSchema,
  dailyBurnCapCents: v.optional(CentsSchema),
  paydayStartDay: v.optional(
    v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(31))
  ),
});

/** Receipt entry serialized transiently to base64 — the ONLY I13 exception. */
export const SnapshotReceiptEntrySchema = v.object({
  receiptId: UuidSchema,
  transactionId: UuidSchema,
  mimeType: v.pipe(
    v.string(),
    v.check(isAllowedReceiptMime, "mimeType is not an allowed image type")
  ),
  base64Data: v.pipe(v.string(), v.minLength(1)),
});

/** Full persisted bill definition as found inside a snapshot (S03-T12). */
export const StoredBillDefinitionSchema = v.strictObject({
  ...BaseEntityShape,
  title: v.pipe(v.string(), v.minLength(1), v.maxLength(80)),
  icon: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  colorHex: v.pipe(v.string(), v.regex(/^#[0-9a-fA-F]{6}$/)),
  amountCents: CentsSchema,
  frequency: BillFrequencySchema,
  nextDueDate: IsoDateSchema,
  autoLog: v.boolean(),
  isActive: v.boolean(),
  categoryId: UuidSchema,
});

const ALLOWED_RECEIPT_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
]);

export function isAllowedReceiptMime(mime: string): boolean {
  return ALLOWED_RECEIPT_MIMES.has(mime);
}

/** Canonical v4.0 vault envelope — discriminated by BOTH format and version. */
export const BackupSnapshotSchema = v.strictObject({
  format: v.literal("auraspend-vault"),
  version: v.literal("4.0"),
  exportedAt: v.pipe(v.string(), v.isoTimestamp()),
  categories: v.array(StoredCategoryNodeSchema),
  transactions: v.array(StoredTransactionSchema),
  budgets: v.array(StoredMonthlyBudgetSchema),
  settings: AppSettingsSchema,
  receipts: v.array(SnapshotReceiptEntrySchema),
});

/**
 * Legacy v3.0 snapshot shape (TECH §5 restore-compatibility note): no
 * `format` discriminator, `receiptPhotoUri` base64 on transactions instead
 * of Blob-backed receipt entries, unwrapped settings. Unknown extra fields
 * are tolerated (loose objects) so old exports migrate losslessly.
 */
export const LegacySnapshotV30Schema = v.looseObject({
  version: v.literal("3.0"),
  exportedAt: v.string(),
  categories: v.array(v.looseObject({ id: UuidSchema })),
  transactions: v.array(
    v.looseObject({
      id: UuidSchema,
      amountCents: CentsSchema,
      date: IsoDateSchema,
      categoryId: UuidSchema,
      receiptPhotoUri: v.optional(v.pipe(v.string(), v.minLength(1))),
    })
  ),
  budgets: v.array(v.looseObject({ monthYear: MonthYearSchema })),
  settings: v.looseObject({
    currencyCode: v.picklist(["USD", "EUR", "GBP", "INR"]),
  }),
});

export type LegacySnapshotV30 = v.InferOutput<typeof LegacySnapshotV30Schema>;

// ---------------------------------------------------------------------------
// Snapshot admission pipeline
// ---------------------------------------------------------------------------

export type ParsedSnapshot =
  | { kind: "v4"; data: BackupSnapshotData }
  | { kind: "legacy-v3.0"; data: LegacySnapshotV30 };

/** Best-effort version tag used to give callers a precise rejection reason. */
export function detectSnapshotVersion(raw: unknown): SnapshotVersionTag {
  if (typeof raw !== "object" || raw === null || !("version" in raw)) {
    return "unknown";
  }
  const version = (raw as { version?: unknown }).version;
  if (version === "4.0") return "4.0";
  if (version === "3.0") return "3.0";
  if (version === "2.1") return "2.1";
  return "unknown";
}

/**
 * Admit an untrusted snapshot payload.
 * - v4.0 envelope  -> { kind: 'v4' }
 * - legacy '3.0'   -> { kind: 'legacy-v3.0' } (caller migrates before import)
 * - Vite-era '2.1' -> throws with code 'unsupported_version_2_1'
 * - anything else  -> throws with code 'invalid_snapshot'
 */
export function parseSnapshot(raw: unknown): ParsedSnapshot {
  const version = detectSnapshotVersion(raw);
  if (version === "2.1") {
    throw new SnapshotValidationError(
      "unsupported_version_2_1",
      version,
      "Vite-era '2.1' snapshots are out of scope (TECH §5)"
    );
  }

  const v4 = v.safeParse(BackupSnapshotSchema, raw);
  if (v4.success) {
    return { kind: "v4", data: v4.output };
  }

  const legacy = v.safeParse(LegacySnapshotV30Schema, raw);
  if (legacy.success) {
    return { kind: "legacy-v3.0", data: legacy.output };
  }

  const firstIssues = summarizeIssues(v4.issues)
    .slice(0, 3)
    .map((issue) => `${issue.path || "(root)"} ${issue.message}`)
    .join("; ");
  throw new SnapshotValidationError(
    "invalid_snapshot",
    version,
    `snapshot failed v4.0 and legacy '3.0' validation (${firstIssues})`
  );
}

// ---------------------------------------------------------------------------
// Generic helpers
// ---------------------------------------------------------------------------

export function summarizeIssues(
  issues: ReadonlyArray<v.BaseIssue<unknown>>
): ValidationIssueSummary[] {
  return issues.map((issue) => ({
    path: v.getDotPath(issue) ?? "",
    message: issue.message,
  }));
}

/** Parse-or-throw wrapper for repository intake boundaries. */
export function validateWith<TSchema extends v.GenericSchema>(
  context: string,
  schema: TSchema,
  input: unknown
): v.InferOutput<TSchema> {
  const result = v.safeParse(schema, input);
  if (!result.success) {
    throw new SchemaValidationError(context, summarizeIssues(result.issues));
  }
  return result.output;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Migrates a legacy v3.0 snapshot payload into a canonical v4.0 BackupSnapshotData envelope.
 * - Extracts inline transaction base64 `receiptPhotoUri` into separate `receipts` entries and links by `receiptId`.
 * - Maps any legacy non-UUID identifiers to valid UUIDv4 while maintaining category-parent and transaction-category references.
 * - Fills default values for missing base entity metadata.
 * - Wraps legacy settings into canonical AppSettings shape.
 * - Validates the migrated structure against BackupSnapshotSchema.
 */
export function migrateV30ToV40(
  legacy: LegacySnapshotV30 | (Record<string, unknown> & { version?: string })
): BackupSnapshotData {
  const now = new Date().toISOString();
  const receipts: Array<{
    receiptId: string;
    transactionId: string;
    mimeType: string;
    base64Data: string;
  }> = [];

  const categoryIdMap = new Map<string, string>();

  const rawCategories = Array.isArray(legacy.categories)
    ? (legacy.categories as Array<Record<string, unknown>>)
    : [];
  const rawTransactions = Array.isArray(legacy.transactions)
    ? (legacy.transactions as Array<Record<string, unknown>>)
    : [];
  const rawBudgets = Array.isArray(legacy.budgets)
    ? (legacy.budgets as Array<Record<string, unknown>>)
    : [];

  const categories: CategoryNode[] = rawCategories.map((raw, idx) => {
    const rawId = typeof raw.id === "string" ? raw.id : String(raw.id || "");
    const id = UUID_REGEX.test(rawId) ? rawId : crypto.randomUUID();
    if (rawId) {
      categoryIdMap.set(rawId, id);
    }

    return {
      id,
      name: typeof raw.name === "string" ? raw.name : `Category ${idx + 1}`,
      icon: typeof raw.icon === "string" ? raw.icon : "tag",
      colorHex:
        typeof raw.colorHex === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.colorHex)
          ? raw.colorHex
          : "#64748b",
      parentId:
        typeof raw.parentId === "string" && raw.parentId.length > 0
          ? categoryIdMap.get(raw.parentId) ||
            (UUID_REGEX.test(raw.parentId) ? raw.parentId : null)
          : null,
      orderIndex: typeof raw.orderIndex === "number" ? raw.orderIndex : idx,
      monthlyBudgetCapCents:
        typeof raw.monthlyBudgetCapCents === "number"
          ? raw.monthlyBudgetCapCents
          : undefined,
      isArchived: Boolean(raw.isArchived),
      createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
      isDeleted: Boolean(raw.isDeleted),
      syncStatus: "local_only",
      version: typeof raw.version === "number" ? raw.version : 1,
    };
  });

  const transactions: Transaction[] = rawTransactions.map((raw) => {
    const rawTxId = typeof raw.id === "string" ? raw.id : String(raw.id || "");
    const txId = UUID_REGEX.test(rawTxId) ? rawTxId : crypto.randomUUID();

    const rawCategoryId =
      typeof raw.categoryId === "string"
        ? raw.categoryId
        : String(raw.categoryId || "");
    const categoryId =
      categoryIdMap.get(rawCategoryId) ||
      (UUID_REGEX.test(rawCategoryId) ? rawCategoryId : crypto.randomUUID());

    let receiptId: string | undefined = undefined;
    if (typeof raw.receiptId === "string" && raw.receiptId.length > 0) {
      receiptId = UUID_REGEX.test(raw.receiptId)
        ? raw.receiptId
        : crypto.randomUUID();
    }

    if (typeof raw.receiptPhotoUri === "string" && raw.receiptPhotoUri.length > 0) {
      receiptId = receiptId || crypto.randomUUID();
      let mimeType = "image/jpeg";
      let base64Data = raw.receiptPhotoUri;

      const dataUriMatch = raw.receiptPhotoUri.match(
        /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/
      );
      if (dataUriMatch) {
        mimeType = dataUriMatch[1];
        base64Data = dataUriMatch[2];
      }

      receipts.push({
        receiptId,
        transactionId: txId,
        mimeType,
        base64Data,
      });
    }

    return {
      id: txId,
      amountCents:
        typeof raw.amountCents === "number" ? Math.round(raw.amountCents) : 0,
      type:
        raw.type === "income" || raw.type === "transfer" ? raw.type : "expense",
      date: typeof raw.date === "string" ? raw.date : now.slice(0, 10),
      time: typeof raw.time === "string" ? raw.time : undefined,
      categoryId,
      note: typeof raw.note === "string" ? raw.note : undefined,
      tags: Array.isArray(raw.tags)
        ? raw.tags.filter((t): t is string => typeof t === "string")
        : undefined,
      isRecurring: Boolean(raw.isRecurring),
      recurringFrequency: raw.recurringFrequency as
        | "weekly"
        | "monthly"
        | "yearly"
        | undefined,
      receiptId,
      createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
      isDeleted: Boolean(raw.isDeleted),
      syncStatus: "local_only",
      version: typeof raw.version === "number" ? raw.version : 1,
    };
  });

  const budgets: MonthlyBudgetConfig[] = rawBudgets.map((raw) => {
    const rawBudgetId = typeof raw.id === "string" ? raw.id : String(raw.id || "");
    const id = UUID_REGEX.test(rawBudgetId) ? rawBudgetId : crypto.randomUUID();

    return {
      id,
      monthYear: String(raw.monthYear || now.slice(0, 7)),
      totalBudgetCapCents:
        typeof raw.totalBudgetCapCents === "number"
          ? Math.round(raw.totalBudgetCapCents)
          : 0,
      dailyBurnCapCents:
        typeof raw.dailyBurnCapCents === "number"
          ? Math.round(raw.dailyBurnCapCents)
          : undefined,
      paydayStartDay:
        typeof raw.paydayStartDay === "number" ? raw.paydayStartDay : 1,
      createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
      isDeleted: Boolean(raw.isDeleted),
      syncStatus: "local_only",
      version: typeof raw.version === "number" ? raw.version : 1,
    };
  });

  const rawSettings = (legacy.settings || {}) as Record<string, unknown>;
  // Corrupt/missing currency falls back to the CURRENT first-boot default
  // (PRD FR-SET-07: fixed INR); stored valid codes are preserved verbatim.
  const currencyCode =
    rawSettings.currencyCode === "EUR" ||
    rawSettings.currencyCode === "GBP" ||
    rawSettings.currencyCode === "INR" ||
    rawSettings.currencyCode === "USD"
      ? rawSettings.currencyCode
      : "INR";

  const settings: AppSettings = {
    theme: "frost-light",
    accentColor: "emerald",
    currencyCode,
    autoSnapshotEnabled: false,
    reduceTransparency: false,
    hapticFeedbackEnabled: true,
    privacyShieldEnabled: false,
  };

  const v4Data: BackupSnapshotData = {
    format: "auraspend-vault",
    version: "4.0",
    exportedAt:
      typeof legacy.exportedAt === "string" && legacy.exportedAt.includes("T")
        ? legacy.exportedAt
        : now,
    categories,
    transactions,
    budgets,
    settings,
    receipts,
  };

  return validateWith("migrated v3.0 snapshot", BackupSnapshotSchema, v4Data);
}

