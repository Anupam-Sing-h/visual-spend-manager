import Dexie, { type Table } from "dexie";
import type {
  AppSettingsRecord,
  BillDefinition,
  CategoryNode,
  MonthlyBudgetConfig,
  ReceiptAttachment,
  Transaction,
} from "@/types/models";

/**
 * AuraSpend IndexedDB schema (TECH_STACK.md §6).
 *
 * Versioning discipline (Invariant I04): stores evolve ONLY via additive
 * `this.version(n)` blocks — a shipped store definition is never mutated.
 * The compound index `[date+categoryId]` powers day+category grouping in
 * O(log n) from Sprint 03 onward.
 *
 * v2 (S03-T12): adds the `bills` store for recurring definitions
 * (FR-BILL-01..03). The v1 block below is byte-identical to the Sprint-02
 * release — a regression test in DexieDatabase.test.ts guards this.
 */
export class AuraSpendDatabase extends Dexie {
  transactions!: Table<Transaction, string>;
  categories!: Table<CategoryNode, string>;
  budgets!: Table<MonthlyBudgetConfig, string>;
  appSettings!: Table<AppSettingsRecord, string>;
  receiptBlobs!: Table<ReceiptAttachment, string>;
  bills!: Table<BillDefinition, string>;

  constructor() {
    super("AuraSpendDB");
    this.version(1).stores({
      // compound index [date+categoryId] powers day+category grouping in O(log n)
      transactions:
        "id, date, categoryId, type, isRecurring, [date+categoryId], syncStatus",
      categories: "id, parentId, orderIndex, syncStatus",
      budgets: "id, monthYear, syncStatus",
      appSettings: "id", // singleton row 'app-settings'
      receiptBlobs: "id, transactionId", // Blob objects stored natively
      // Phase 2 will add via a future version: outbox: '++seq, entityRef, createdAt'
    });
    // v2 — ADDITIVE ONLY (I04): recurring bill definitions land here; no v1
    // store definition string is touched. Dexie merges cumulative versions,
    // so existing installs upgrade in place and fresh installs get v2.
    this.version(2).stores({
      bills: "id, nextDueDate, isActive, syncStatus",
    });
  }
}

let dbInstance: AuraSpendDatabase | null = null;

/**
 * Client-only singleton accessor (Invariant I06): never executes during
 * prerender — throws the specified guard error outside a browser context.
 */
export function getDatabase(): AuraSpendDatabase {
  if (typeof window === "undefined") {
    throw new Error("AuraSpendDatabase is client-only (Invariant I06).");
  }
  if (!dbInstance) dbInstance = new AuraSpendDatabase();
  return dbInstance;
}

/**
 * Test-support hook: closes the singleton and wipes the backing store so a
 * fresh database can be opened. Never call from feature code.
 */
export async function resetDatabaseForTests(): Promise<void> {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  await Dexie.delete("AuraSpendDB");
}
