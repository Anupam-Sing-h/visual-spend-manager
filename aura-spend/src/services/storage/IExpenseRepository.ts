import type {
  AppSettings,
  AppSettingsRecord,
  BackupSnapshotData,
  BillDefinition,
  CategoryNode,
  CategoryTreeItem,
  Cents,
  CurrencyCode,
  MonthlyBudgetConfig,
  ReceiptAttachment,
  Transaction,
  UUID,
} from "@/types/models";
import type { CurrencyRate } from "@/utils/money";
import type { BudgetSuggestionEvidence } from "@/utils/budgetSuggestion";

type EntityBase = "id" | "createdAt" | "updatedAt" | "isDeleted" | "syncStatus" | "version";

/** Non-deleted and tombstoned row counts that decide the switch UX. */
export interface CurrencyAmountSummary {
  /** Every transaction row, tombstones included (they are converted too). */
  transactionCount: number;
  liveTransactionCount: number;
  categoryCapCount: number;
  budgetCount: number;
  billCount: number;
}

/** Before/after totals for one entity family in the confirmation preview. */
export interface CurrencyAmountBucket {
  count: number;
  beforeCents: Cents;
  afterCents: Cents;
}

/**
 * Everything the owner reviews before confirming. Counts and totals include
 * tombstones, matching what `convertVaultCurrency` will rewrite; live
 * transactions are broken out so the UI can name the difference.
 */
export interface CurrencyConversionPreview {
  /** Exact amount-row snapshot reviewed by the owner. */
  snapshot: string;
  from: CurrencyCode;
  to: CurrencyCode;
  rate: string;
  allTransactions: CurrencyAmountBucket;
  liveTransactions: CurrencyAmountBucket;
  categoryCaps: CurrencyAmountBucket;
  budgets: CurrencyAmountBucket;
  bills: CurrencyAmountBucket;
  totalBeforeCents: Cents;
  totalAfterCents: Cents;
  zeroedCount: number;
}

export interface CurrencyConversionInput {
  from: CurrencyCode;
  to: CurrencyCode;
  rate: CurrencyRate;
}

export interface CurrencyWriteContext {
  currencyCode: CurrencyCode;
  currencyRevision?: UUID;
}

/** One starter-taxonomy leaf (issue #56). */
export interface StarterCategoryLeaf {
  name: string;
  icon: string;
  colorHex: string;
}

/** One starter-taxonomy root plus its children, in insert order (issue #56). */
export interface StarterCategoryNode extends StarterCategoryLeaf {
  children: readonly StarterCategoryLeaf[];
}

export interface CurrencyConversionCommit extends CurrencyConversionInput {
  expectedSnapshot: string;
}

export interface CurrencyConversionResult {
  settings: AppSettingsRecord;
  preview: CurrencyConversionPreview;
}

/** In-memory presentation payload for the claimed one-time offer (issue #18). */
export interface BudgetSuggestionClaim {
  offerId: UUID;
  offeredAt: string;
  targetMonth: string;
  evidence: BudgetSuggestionEvidence;
  currencyCode: CurrencyCode;
  currencyRevision?: UUID;
}

export interface BudgetSuggestionSaveInput {
  offerId: UUID;
  targetMonth: string;
  todayIso: string;
  amountCents: Cents;
  expectedEvidenceToken: string;
}

export type BudgetSuggestionSaveStaleReason =
  | "offer"
  | "month"
  | "budget"
  | "expenses";

export type BudgetSuggestionSaveResult =
  | { status: "saved"; budget: MonthlyBudgetConfig }
  | { status: "stale"; reason: BudgetSuggestionSaveStaleReason };

export type BudgetSuggestionRefreshResult =
  | { status: "refreshed"; claim: BudgetSuggestionClaim }
  | { status: "gone"; outcome: "retired" | "suppressed" };

export type BudgetSuggestionResolveOutcome =
  | "skipped"
  | "retired"
  | "suppressed";

/**
 * Storage repository contract (TECH_STACK.md §7, I10).
 * UI components consume this interface — never Dexie/IndexedDB directly.
 * Phase 2's SupabaseCloudRepository swaps in behind this identical seam.
 */
export interface IExpenseRepository {
  /** Shares the connection, but refuses money writes from an older denomination. */
  withCurrencyGuard(expected: CurrencyWriteContext): IExpenseRepository;
  // --- Transactions ---
  getTransactionsByDate(dateStr: string): Promise<Transaction[]>;
  getTransactionsByMonth(yearMonth: string): Promise<Transaction[]>;
  getTransactionById(id: UUID): Promise<Transaction | null>;
  addTransaction(tx: Omit<Transaction, EntityBase>): Promise<Transaction>;
  updateTransaction(id: UUID, updates: Partial<Transaction>, expectedVersion?: number): Promise<Transaction>;
  /** Soft tombstone by default. */
  deleteTransaction(id: UUID, hardDelete?: boolean): Promise<void>;

  // --- Category tree ---
  getAllCategoryNodes(): Promise<CategoryNode[]>;
  getCategoryTree(monthYear?: string): Promise<CategoryTreeItem[]>;
  getLeafCategoryShortcuts(limit?: number): Promise<CategoryNode[]>;
  addCategoryNode(node: Omit<CategoryNode, EntityBase>): Promise<CategoryNode>;
  updateCategoryNode(id: UUID, updates: Partial<CategoryNode>, expectedVersion?: number): Promise<CategoryNode>;
  reparentCategoryNode(
    nodeId: UUID,
    newParentId: UUID | null,
    newOrderIndex: number
  ): Promise<void>;
  /** Blocked while transactions reference the node. */
  deleteCategoryNode(id: UUID): Promise<void>;
  /**
   * Issue #56: installs the starter taxonomy AND its `taxonomySeededAt` marker
   * in ONE transaction. The marker is re-read inside that transaction, so two
   * booting tabs serialise and the loser writes nothing. Any validation or
   * duplicate-name failure aborts the whole install, so a partial starter set
   * can never be persisted.
   */
  seedStarterTaxonomy(
    nodes: readonly StarterCategoryNode[]
  ): Promise<{ seeded: boolean }>;

  // --- Taxonomy lifecycle helpers (S04-T04 · additive amendment) ----------
  /**
   * Count of transaction rows referencing the node — INCLUDING soft-deleted
   * tombstones, deliberately matching `deleteCategoryNode`'s guard so the
   * guided flow's numbers can never disagree with the enforcement.
   */
  countCategoryTransactions(categoryId: UUID): Promise<number>;
  /**
   * Atomically move EVERY referencing row (tombstones included) from one
   * category to another — the guided delete flow's bulk-reassignment
   * primitive. Returns the number of rows moved.
   */
  reassignCategoryTransactions(
    fromCategoryId: UUID,
    toCategoryId: UUID
  ): Promise<number>;

  // --- Budgets & analytics ---
  getBudgetForMonth(yearMonth: string): Promise<MonthlyBudgetConfig | null>;
  setMonthlyBudget(
    budget: Omit<MonthlyBudgetConfig, EntityBase>
  ): Promise<MonthlyBudgetConfig>;
  getDailySpendSummary(yearMonth: string): Promise<Record<string, Cents>>;
  /**
   * Freshness probes for first-run seeding (P1-08a): non-deleted row
   * counts. Tombstones don't count as history.
   */
  countTransactions(): Promise<number>;
  countBudgets(): Promise<number>;
  /**
   * Bounded live-expense probe (issue #23): true once at least `minCount`
   * non-deleted `type === "expense"` transactions exist.
   */
  hasExpenseCountAtLeast(minCount: number): Promise<boolean>;

  // --- One-time month-budget suggestion (issue #18) ---
  /** Starts observation once, on the first evaluation with qualifying spend. */
  observeBudgetSuggestion(todayIso: string): Promise<boolean>;
  /** Atomically observes/claims; only the successful claimant gets a payload. */
  claimBudgetSuggestion(input: {
    todayIso: string;
    targetMonth: string;
  }): Promise<BudgetSuggestionClaim | null>;
  /** Re-reads evidence for an already claimed offer without replaying it. */
  refreshBudgetSuggestion(input: {
    offerId: UUID;
    todayIso: string;
  }): Promise<BudgetSuggestionRefreshResult>;
  /** Resolves the claimed offer; a mismatched or consumed offer is a no-op. */
  resolveBudgetSuggestion(
    offerId: UUID,
    outcome: BudgetSuggestionResolveOutcome
  ): Promise<boolean>;
  /**
   * Conditional month-budget save: offer identity, current month, currency,
   * competing positive budgets and expense evidence are rechecked atomically.
   */
  saveSuggestedMonthlyBudget(
    input: BudgetSuggestionSaveInput
  ): Promise<BudgetSuggestionSaveResult>;

  // --- Recurring bills (S03-T12, schema v2; lifecycle S03-T13) ---
  /** All live definitions sorted by nextDueDate (tombstones excluded). */
  getAllBills(): Promise<BillDefinition[]>;
  addBill(bill: Omit<BillDefinition, EntityBase>): Promise<BillDefinition>;
  updateBill(id: UUID, updates: Partial<BillDefinition>): Promise<BillDefinition>;
  /** Soft tombstone — history survives for sync. */
  deleteBill(id: UUID): Promise<void>;
  /**
   * Materializes the CURRENT occurrence (FR-BILL-02): creates the dated
   * expense transaction, then advances `nextDueDate` one cycle (month-end
   * clamped). Single logical IndexedDB transaction.
   */
  markBillPaid(
    billId: UUID
  ): Promise<{ bill: BillDefinition; transaction: Transaction }>;
  /** Advances the occurrence WITHOUT creating a transaction (dismissal). */
  skipBillOccurrence(billId: UUID): Promise<BillDefinition>;
  /**
   * Boot-time catch-up for auto-log bills: materializes every past-due
   * cycle up to today (iteration-capped), advancing each definition.
   */
  materializeAutoLogBills(todayIso: string): Promise<Transaction[]>;

  // --- Receipt attachments ---
  attachReceipt(
    transactionId: UUID,
    file: Blob,
    mimeType: string
  ): Promise<ReceiptAttachment>;
  getReceipt(receiptId: UUID): Promise<ReceiptAttachment | null>;
  deleteReceipt(receiptId: UUID): Promise<void>;

  // --- Settings ---
  getSettings(): Promise<AppSettingsRecord>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettingsRecord>;

  // --- Currency re-denomination (issue #28, model a) ---
  /** Row counts only; reads no sums and writes nothing. */
  getCurrencyAmountSummary(): Promise<CurrencyAmountSummary>;
  /** Atomic empty/zero-valued vault check and denomination switch. */
  switchEmptyVaultCurrency(
    expected: CurrencyWriteContext,
    to: CurrencyCode
  ): Promise<AppSettingsRecord | null>;
  /**
   * Read-only before/after totals for a candidate rate. Throws a
   * `CurrencyConversionError` when the vault is on another currency or a
   * converted value would exceed safe-integer cents.
   */
  previewCurrencyConversion(
    input: CurrencyConversionInput
  ): Promise<CurrencyConversionPreview>;
  /**
   * One atomic re-denomination: rewrites every amount-bearing row at `rate`,
   * flips `settings.currencyCode`, and records the audit in the same
   * transaction. Either all rows move or none do.
   */
  convertVaultCurrency(
    input: CurrencyConversionCommit
  ): Promise<CurrencyConversionResult>;

  // --- Vault ---
  createBackupSnapshot(): Promise<BackupSnapshotData>;
  restoreFromSnapshot(data: BackupSnapshotData): Promise<boolean>;
  clearAllData(): Promise<void>;
}
