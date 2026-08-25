import type {
  AppSettingsRecord,
  BackupSnapshotData,
  CategoryNode,
  CategoryTreeItem,
  Cents,
  MonthlyBudgetConfig,
  ReceiptAttachment,
  Transaction,
  UUID,
} from "@/types/models";
import type { AppSettings } from "@/types/models";
import type { IExpenseRepository } from "./IExpenseRepository";

type EntityBase = "id" | "createdAt" | "updatedAt" | "isDeleted" | "syncStatus" | "version";

export const DEFAULT_APP_SETTINGS: AppSettingsRecord = {
  id: "app-settings",
  theme: "aurora-sage",
  accentColor: "emerald",
  currencyCode: "USD",
  autoSnapshotEnabled: true,
  reduceTransparency: false,
  hapticFeedbackEnabled: true,
  privacyShieldEnabled: false,
};

function now(): string {
  return new Date().toISOString();
}

/**
 * Sprint-01 in-memory repository stub (repository contract §7): implements
 * the FULL IExpenseRepository interface and returns empty fixtures — zero
 * feature code may outgrow this seam before Dexie lands in Sprint 02.
 * Pure JS (no window/indexedDB) so it is prerender-safe by construction (I06).
 */
export class StubRepository implements IExpenseRepository {
  private transactions = new Map<UUID, Transaction>();
  private categories = new Map<UUID, CategoryNode>();
  private budgets = new Map<string, MonthlyBudgetConfig>();
  private receipts = new Map<UUID, ReceiptAttachment>();
  private settings: AppSettingsRecord = { ...DEFAULT_APP_SETTINGS };

  // --- Transactions ---
  async getTransactionsByDate(dateStr: string): Promise<Transaction[]> {
    return [...this.transactions.values()].filter(
      (t) => t.date === dateStr && !t.isDeleted
    );
  }

  async getTransactionsByMonth(yearMonth: string): Promise<Transaction[]> {
    return [...this.transactions.values()].filter(
      (t) => t.date.startsWith(yearMonth) && !t.isDeleted
    );
  }

  async getTransactionById(id: UUID): Promise<Transaction | null> {
    return this.transactions.get(id) ?? null;
  }

  async addTransaction(tx: Omit<Transaction, EntityBase>): Promise<Transaction> {
    const record: Transaction = {
      ...tx,
      id: crypto.randomUUID(),
      createdAt: now(),
      updatedAt: now(),
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    };
    this.transactions.set(record.id, record);
    return { ...record };
  }

  async updateTransaction(
    id: UUID,
    updates: Partial<Transaction>
  ): Promise<Transaction> {
    const current = this.transactions.get(id);
    if (!current || current.isDeleted) throw new Error(`transaction ${id} not found`);
    const updated: Transaction = {
      ...current,
      ...updates,
      id,
      updatedAt: now(),
      version: current.version + 1,
    };
    this.transactions.set(id, updated);
    return { ...updated };
  }

  async deleteTransaction(id: UUID, hardDelete = false): Promise<void> {
    if (hardDelete) {
      this.transactions.delete(id);
      return;
    }
    const current = this.transactions.get(id);
    if (!current) return;
    this.transactions.set(id, {
      ...current,
      isDeleted: true,
      updatedAt: now(),
      version: current.version + 1,
    });
  }

  // --- Category tree ---
  async getAllCategoryNodes(): Promise<CategoryNode[]> {
    return [...this.categories.values()].filter((c) => !c.isDeleted);
  }

  /** Empty fixture until the rollup engine exists (Sprint 04). */
  async getCategoryTree(_monthYear?: string): Promise<CategoryTreeItem[]> {
    void _monthYear;
    return [];
  }

  async getLeafCategoryShortcuts(limit?: number): Promise<CategoryNode[]> {
    const leaves = [...this.categories.values()].filter(
      (c) => !c.isDeleted && ![...this.categories.values()].some(
        (other) => other.parentId === c.id
      )
    );
    return limit ? leaves.slice(0, limit) : leaves;
  }

  async addCategoryNode(node: Omit<CategoryNode, EntityBase>): Promise<CategoryNode> {
    const record: CategoryNode = {
      ...node,
      id: crypto.randomUUID(),
      createdAt: now(),
      updatedAt: now(),
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    };
    this.categories.set(record.id, record);
    return { ...record };
  }

  async updateCategoryNode(
    id: UUID,
    updates: Partial<CategoryNode>
  ): Promise<CategoryNode> {
    const current = this.categories.get(id);
    if (!current) throw new Error(`category ${id} not found`);
    const updated: CategoryNode = {
      ...current,
      ...updates,
      id,
      updatedAt: now(),
      version: current.version + 1,
    };
    this.categories.set(id, updated);
    return { ...updated };
  }

  async reparentCategoryNode(
    nodeId: UUID,
    newParentId: UUID | null,
    newOrderIndex: number
  ): Promise<void> {
    await this.updateCategoryNode(nodeId, {
      parentId: newParentId,
      orderIndex: newOrderIndex,
    });
  }

  async deleteCategoryNode(id: UUID): Promise<void> {
    const referenced = [...this.transactions.values()].some(
      (t) => t.categoryId === id && !t.isDeleted
    );
    if (referenced) {
      throw new Error("category has transactions; reassignment required");
    }
    await this.updateCategoryNode(id, { isDeleted: true });
  }

  // --- Taxonomy lifecycle helpers (S04-T04 additive amendment) ------------
  async countCategoryTransactions(categoryId: UUID): Promise<number> {
    return [...this.transactions.values()].filter(
      (t) => t.categoryId === categoryId
    ).length;
  }

  async reassignCategoryTransactions(
    fromCategoryId: UUID,
    toCategoryId: UUID
  ): Promise<number> {
    if (!this.categories.has(toCategoryId)) {
      throw new Error(`category ${toCategoryId} not found`);
    }
    let moved = 0;
    for (const [id, t] of [...this.transactions]) {
      if (t.categoryId !== fromCategoryId) continue;
      this.transactions.set(id, {
        ...t,
        categoryId: toCategoryId,
        updatedAt: now(),
        version: t.version + 1,
      });
      moved += 1;
    }
    return moved;
  }

  // --- Budgets & analytics ---
  async getBudgetForMonth(yearMonth: string): Promise<MonthlyBudgetConfig | null> {
    return this.budgets.get(yearMonth) ?? null;
  }

  async setMonthlyBudget(
    budget: Omit<MonthlyBudgetConfig, EntityBase>
  ): Promise<MonthlyBudgetConfig> {
    const existing = this.budgets.get(budget.monthYear);
    const record: MonthlyBudgetConfig = existing
      ? {
          ...existing,
          ...budget,
          updatedAt: now(),
          version: existing.version + 1,
        }
      : {
          ...budget,
          id: crypto.randomUUID(),
          createdAt: now(),
          updatedAt: now(),
          isDeleted: false,
          syncStatus: "local_only",
          version: 1,
        };
    this.budgets.set(record.monthYear, record);
    return { ...record };
  }

  async getDailySpendSummary(yearMonth: string): Promise<Record<string, Cents>> {
    const summary: Record<string, Cents> = {};
    for (const t of await this.getTransactionsByMonth(yearMonth)) {
      if (t.type !== "expense") continue;
      summary[t.date] = (summary[t.date] ?? 0) + t.amountCents;
    }
    return summary;
  }

  // --- Receipt attachments ---
  async attachReceipt(
    transactionId: UUID,
    file: Blob,
    mimeType: string
  ): Promise<ReceiptAttachment> {
    const receipt: ReceiptAttachment = {
      id: crypto.randomUUID(),
      transactionId,
      mimeType,
      byteSize: file.size,
      createdAt: now(),
      blob: file,
    };
    this.receipts.set(receipt.id, receipt);
    return receipt;
  }

  async getReceipt(receiptId: UUID): Promise<ReceiptAttachment | null> {
    return this.receipts.get(receiptId) ?? null;
  }

  async deleteReceipt(receiptId: UUID): Promise<void> {
    this.receipts.delete(receiptId);
  }

  // --- Settings ---
  async getSettings(): Promise<AppSettingsRecord> {
    return { ...this.settings };
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettingsRecord> {
    this.settings = { ...this.settings, ...patch, id: "app-settings" as const };
    return { ...this.settings };
  }

  // --- Vault ---
  async createBackupSnapshot(): Promise<BackupSnapshotData> {
    return {
      format: "auraspend-vault",
      version: "4.0",
      exportedAt: now(),
      categories: await this.getAllCategoryNodes(),
      transactions: [...this.transactions.values()],
      budgets: [...this.budgets.values()],
      settings: { ...this.settings },
      receipts: [],
    };
  }

  async restoreFromSnapshot(data: BackupSnapshotData): Promise<boolean> {
    this.clearAllData();
    for (const tx of data.transactions) this.transactions.set(tx.id, { ...tx });
    for (const c of data.categories) this.categories.set(c.id, { ...c });
    for (const b of data.budgets) this.budgets.set(b.monthYear, { ...b });
    this.settings = { ...DEFAULT_APP_SETTINGS, ...data.settings, id: "app-settings" as const };
    return true;
  }

  async clearAllData(): Promise<void> {
    this.transactions.clear();
    this.categories.clear();
    this.budgets.clear();
    this.receipts.clear();
    this.settings = { ...DEFAULT_APP_SETTINGS };
  }
}
