import type {
  AppSettings,
  AppSettingsRecord,
  BackupSnapshotData,
  BillDefinition,
  CategoryNode,
  CategoryTreeItem,
  Cents,
  MonthlyBudgetConfig,
  ReceiptAttachment,
  Transaction,
  UUID,
} from "@/types/models";

type EntityBase = "id" | "createdAt" | "updatedAt" | "isDeleted" | "syncStatus" | "version";

/**
 * Storage repository contract (TECH_STACK.md §7, I10).
 * UI components consume this interface — never Dexie/IndexedDB directly.
 * Phase 2's SupabaseCloudRepository swaps in behind this identical seam.
 */
export interface IExpenseRepository {
  // --- Transactions ---
  getTransactionsByDate(dateStr: string): Promise<Transaction[]>;
  getTransactionsByMonth(yearMonth: string): Promise<Transaction[]>;
  getTransactionById(id: UUID): Promise<Transaction | null>;
  addTransaction(tx: Omit<Transaction, EntityBase>): Promise<Transaction>;
  updateTransaction(id: UUID, updates: Partial<Transaction>): Promise<Transaction>;
  /** Soft tombstone by default. */
  deleteTransaction(id: UUID, hardDelete?: boolean): Promise<void>;

  // --- Category tree ---
  getAllCategoryNodes(): Promise<CategoryNode[]>;
  getCategoryTree(monthYear?: string): Promise<CategoryTreeItem[]>;
  getLeafCategoryShortcuts(limit?: number): Promise<CategoryNode[]>;
  addCategoryNode(node: Omit<CategoryNode, EntityBase>): Promise<CategoryNode>;
  updateCategoryNode(id: UUID, updates: Partial<CategoryNode>): Promise<CategoryNode>;
  reparentCategoryNode(
    nodeId: UUID,
    newParentId: UUID | null,
    newOrderIndex: number
  ): Promise<void>;
  /** Blocked while transactions reference the node. */
  deleteCategoryNode(id: UUID): Promise<void>;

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

  // --- Vault ---
  createBackupSnapshot(): Promise<BackupSnapshotData>;
  restoreFromSnapshot(data: BackupSnapshotData): Promise<boolean>;
  clearAllData(): Promise<void>;
}
