/**
 * Domain model contracts (TECH_STACK.md §5) — introduced early because the
 * S01-T06 storage contract + stub depend on them; Sprint 02 builds the
 * Dexie engine against these exact shapes.
 */

export type UUID = string;
/**
 * $24.50 is stored strictly as 2450 — integers only (I01).
 *
 * FLOAT-CONTRACT NOTE (S02-T01): TypeScript's number type cannot express
 * integer-only, so this is a RUNTIME contract, not a compile-time one.
 * Enforcement lives in `utils/validation.ts` (`amountCents` schemas reject
 * non-integers) and the parse doorway `utils/money.ts::parseAmountToCents`
 * never applies float math to user input. Never persist a fractional value
 * into a Cents field; convert only at display via `utils/money.ts`.
 */
export type Cents = number;

export type SyncStatus = "local_only" | "pending_upload" | "synced" | "conflict";

/** Currencies the Phase-1 vault can be denominated in (PRD FR-SET-03). */
export type CurrencyCode = "USD" | "EUR" | "GBP" | "INR";

/** Base contract guaranteeing 1:1 Supabase replication in Phase 2. */
export interface BaseEntity {
  /** Denomination of a converted row; absent on rows predating conversion. */
  currencyRevision?: UUID;
  id: UUID; // crypto.randomUUID() (I02)
  createdAt: string; // ISO 8601 UTC
  updatedAt: string; // ISO 8601 UTC
  isDeleted: boolean; // soft-delete tombstone for sync
  syncStatus: SyncStatus;
  version: number; // monotonic revision counter (conflict resolution)
}

/** Stable marker for categories the app owns rather than the user. */
export type SystemCategoryKey = "uncategorized";

/** Category hierarchy node. UI enforces max depth 2 (Parent -> Sub). */
export interface CategoryNode extends BaseEntity {
  name: string;
  icon: string; // lucide icon identifier, e.g. 'utensils'
  colorHex: string;
  parentId: UUID | null; // null = root
  orderIndex: number;
  monthlyBudgetCapCents?: Cents;
  isArchived?: boolean;
  systemKey?: SystemCategoryKey;
}

/** In-memory hydrated tree item (computed, never persisted). */
export interface CategoryTreeItem extends CategoryNode {
  depth: number;
  path: string; // "Food & Dining > Cafes & Coffee"
  children: CategoryTreeItem[];
  totalMonthlySpentCents: Cents;
  totalBudgetCapCents: Cents;
}

export type TransactionType = "expense" | "income" | "transfer";

export interface Transaction extends BaseEntity {
  amountCents: Cents;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  categoryId: UUID;
  note?: string; // <= 500 chars (valibot-validated at intake, Sprint 02+)
  tags?: string[]; // <= 5
  isRecurring: boolean;
  recurringFrequency?: "weekly" | "monthly" | "yearly";
  /** FK -> receiptBlobs (Blob row). NEVER inline base64 (I13). */
  receiptId?: UUID;
  /** Set when the row was materialized from a recurring bill (S03-T13). */
  billId?: UUID;
}

/** Binary attachment stored natively in IndexedDB (I13). */
export interface ReceiptAttachment {
  id: UUID;
  transactionId: UUID;
  mimeType: string; // image/jpeg | image/png | image/webp
  byteSize: number; // reject > 5 MB at intake
  createdAt: string;
  blob: Blob;
}

/** Recurring-bill cadence (PRD FR-BILL-01). */
export type BillFrequency = "weekly" | "monthly" | "yearly";

/**
 * Recurring bill definition (S03-T12 · schema evolution v2, invariant I04).
 * Definitions are PROJECTION SOURCES: occurrences are computed on the fly
 * (≤90-day horizon) and materialized as transactions only on Mark-Paid or
 * auto-log catch-up (FR-BILL-02/03).
 */
export interface BillDefinition extends BaseEntity {
  title: string;
  icon: string;
  amountCents: Cents;
  frequency: BillFrequency;
  /** Next unpaid occurrence, YYYY-MM-DD (timezone-naive). */
  nextDueDate: string;
  /** When ON, past-due cycles are materialized automatically on boot. */
  autoLog: boolean;
  /** Inactive definitions stop projecting immediately (no tombstone). */
  isActive: boolean;
  /** Category the generated transaction lands in. */
  categoryId: UUID;
  /** Dot tint on calendar cells (curated palette hex). */
  colorHex: string;
}

export interface MonthlyBudgetConfig extends BaseEntity {
  monthYear: string; // YYYY-MM
  totalBudgetCapCents: Cents;
  dailyBurnCapCents?: Cents;
  paydayStartDay?: number; // 1..31, default 1
}

/**
 * One-time month-budget suggestion lifecycle (issue #18).
 *
 * There is at most ONE suggestion per vault lifetime, so the state is a
 * single discriminated marker instead of a table. Amounts and editable
 * drafts are deliberately absent: evidence lives in memory only.
 */
export type BudgetSuggestionOutcome =
  | "accepted"
  | "skipped"
  | "suppressed"
  | "retired";

/** First calendar evaluation found a saved expense dated today or earlier. */
export interface BudgetSuggestionObservation {
  status: "observing";
  startedOn: string; // YYYY-MM-DD local calendar day
}

/** Atomically claimed by exactly one tab; only the claimant renders it. */
export interface BudgetSuggestionOffer {
  status: "offered";
  offerId: UUID;
  offeredAt: string; // ISO 8601 UTC
  targetMonth: string; // YYYY-MM
}

/** Terminal state — no later offer may be made in this vault. */
export interface BudgetSuggestionResolution {
  status: "resolved";
  outcome: BudgetSuggestionOutcome;
  resolvedAt: string; // ISO 8601 UTC
}

export type BudgetSuggestionState =
  | BudgetSuggestionObservation
  | BudgetSuggestionOffer
  | BudgetSuggestionResolution;

/**
 * One-time Tier-3 audio-tick prompt lifecycle (issue #23).
 *
 * Stored only once the user answers permanently ("enabled" | "never") or
 * explicitly toggles Sound Tick in Settings ("settings"). Session-only
 * "Not now" snoozes stay ephemeral in sessionStorage/memory.
 */
export type AudioTickPromptStatus = "enabled" | "never" | "settings";

export interface AudioTickPromptState {
  status: AudioTickPromptStatus;
  decidedAt: string; // ISO 8601 UTC
}

/**
 * Theme primitives (S02-T01 consolidation): `models.ts` is the CANONICAL home
 * per TECH §5's single-file mandate; `types/theme.ts` re-exports for the
 * Sprint-01 theme engine consumers (decision recorded in the sprint report).
 */
export type ThemeMode =
  | "aurora-sage"
  | "twilight-slate"
  | "frost-light"
  | "oled-black"
  // v2 palettes (Premium UX P0-01/02) — additive; legacy ids unchanged.
  | "porcelain"
  | "sandstone"
  | "evergreen"
  | "midnight";
export type AccentColor = "emerald" | "violet" | "cyan" | "amber";

export interface AppSettings {
  theme: ThemeMode;
  accentColor: AccentColor;
  currencyCode: CurrencyCode;
  /** Changes on every denomination switch, even a switch back to the same code. */
  currencyRevision?: UUID;
  /** First money-entry acknowledgement; absent on older settings rows. */
  currencyConfirmedAt?: string;
  autoSnapshotEnabled: boolean;
  lastSnapshotAt?: string;
  reduceTransparency: boolean;
  hapticFeedbackEnabled: boolean;
  /**
   * Tier-3 audio tick (P2-10). Absent = OFF — old rows validate untouched,
   * same additive-optional pattern as the stamps below (no Dexie bump, I04).
   * Plays even in silent mode: WebAudio cannot read the iOS silent switch.
   */
  audioTickEnabled?: boolean;
  /**
   * Permanent/settings resolution for the one-time audio-tick prompt (#23).
   * Absent = never resolved (eligible at N expenses unless already enabled).
   */
  audioTickPrompt?: AudioTickPromptState;
  /**
   * Threshold in minor currency units at or above which Quick-Log requires an
   * extra confirmation step before saving (#20). Absent = currency-aware
   * default; 0 = never confirm.
   */
  largeAmountConfirmThresholdCents?: Cents;
  privacyShieldEnabled: boolean;
  /**
   * First-run onboarding completion stamp (P1-08). Absent = never completed.
   * Optional record field — old rows validate untouched, so no Dexie version
   * bump is needed (I04 governs store definitions, not record fields).
   */
  onboardingCompletedAt?: string;
  /**
   * Starter-taxonomy seed stamp (P1-08a). Same additive-optional pattern:
   * old rows validate untouched, deletions are never resurrected because
   * the marker (not table emptiness) guards reseeding.
   */
  taxonomySeededAt?: string;
  budgetModelNoticeDismissedAt?: string;
  /**
   * Once-only month-budget suggestion marker (issue #18). Additive optional
   * field on the singleton row — no new store and no Dexie version bump.
   */
  budgetSuggestion?: BudgetSuggestionState;
  /**
   * Last owner-confirmed one-shot re-denomination (issue #28, model a).
   * The vault every OTHER stamp leaves alone; like the stamps above this is
   * an additive-optional record field, so no Dexie version bump is needed
   * (I04 governs store definitions, not record fields).
   */
  lastCurrencyConversion?: CurrencyConversionRecord;
}

/**
 * Audit trail for the one explicit vault re-denomination allowed in Phase 1.
 * Amounts are rewritten once at `rate`; there is no live FX anywhere.
 */
export interface CurrencyConversionRecord {
  from: CurrencyCode;
  to: CurrencyCode;
  /** Normalized decimal text the owner entered, e.g. "83.25". */
  rate: string;
  convertedAt: string;
  /** Counts include soft-deleted rows, which are converted too (sync fidelity). */
  transactionCount: number;
  categoryCapCount: number;
  budgetCount: number;
  billCount: number;
  totalBeforeCents: Cents;
  totalAfterCents: Cents;
}

/** Singleton row persisted under fixed id (ADR-15). */
export interface AppSettingsRecord extends AppSettings {
  id: "app-settings";
}

/** Encrypted snapshot plaintext payload (valibot-validated around crypto). */
export interface BackupSnapshotData {
  format: "auraspend-vault";
  version: "4.0";
  exportedAt: string;
  categories: CategoryNode[];
  transactions: Transaction[];
  budgets: MonthlyBudgetConfig[];
  settings: AppSettings;
  /** Receipts serialized to base64 transiently for portability (I13 exception). */
  receipts: Array<{
    receiptId: UUID;
    transactionId: UUID;
    mimeType: string;
    base64Data: string;
  }>;
}
