import * as v from "valibot";
import type {
  AppSettings,
  AppSettingsRecord,
  BackupSnapshotData,
  BillDefinition,
  CategoryNode,
  CategoryTreeItem,
  Cents,
  CurrencyCode,
  CurrencyConversionRecord,
  MonthlyBudgetConfig,
  ReceiptAttachment,
  Transaction,
  UUID,
} from "@/types/models";
import {
  AppSettingsSchema,
  BackupSnapshotSchema,
  BillDefinitionInputSchema,
  CategoryNodeSchema,
  IsoDateSchema,
  MonthYearSchema,
  MonthlyBudgetInputSchema,
  SchemaValidationError,
  StoredBillDefinitionSchema,
  StoredCategoryNodeSchema,
  StoredTransactionSchema,
  TransactionInputSchema,
  isAllowedReceiptMime,
  summarizeIssues,
  validateWith,
} from "@/utils/validation";
import type {
  BudgetSuggestionClaim,
  BudgetSuggestionRefreshResult,
  BudgetSuggestionResolveOutcome,
  BudgetSuggestionSaveInput,
  BudgetSuggestionSaveResult,
  CurrencyAmountBucket,
  CurrencyAmountSummary,
  CurrencyConversionInput,
  CurrencyConversionCommit,
  CurrencyConversionPreview,
  CurrencyConversionResult,
  CurrencyWriteContext,
  IExpenseRepository,
  StarterCategoryNode,
} from "./IExpenseRepository";
import type { AuraSpendDatabase } from "./DexieDatabase";
import { getDatabase } from "./DexieDatabase";
import { hydrateCategoryTree } from "@/utils/categoryTree";
import { computeLeafShortcuts } from "@/utils/leafShortcuts";
import { advanceOccurrence } from "@/utils/billProjection";
import {
  parseCurrencyRate,
  prepareCurrencyConverter,
  type CurrencyConverter,
  type CurrencyRate,
} from "@/utils/money";
import {
  BUDGET_SUGGESTION_SAMPLE_DAYS,
  MAX_EDITABLE_AMOUNT_CENTS,
  evaluateBudgetSuggestion,
  isBudgetSuggestionConsumed,
  shiftIsoDate,
  type BudgetSuggestionEvaluation,
  type BudgetSuggestionEvidence,
  type BudgetSuggestionTransaction,
} from "@/utils/budgetSuggestion";
import {
  convertLargeAmountThreshold,
  resetCustomThresholdForEmptySwitch,
} from "@/utils/largeAmountConfirm";

/** Keep absent thresholds omitted so default-mode rows stay clean. */
function withLargeAmountThreshold(
  row: AppSettingsRecord,
  thresholdCents: Cents | undefined
): AppSettingsRecord {
  if (thresholdCents === undefined) {
    const rest = { ...row };
    delete rest.largeAmountConfirmThresholdCents;
    return rest;
  }
  return { ...row, largeAmountConfirmThresholdCents: thresholdCents };
}

type EntityBase =
  | "id"
  | "createdAt"
  | "updatedAt"
  | "isDeleted"
  | "syncStatus"
  | "version";

/** Receipt intake ceiling — PRD FR-LOG-04 (≤5 MB). */
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

/** Fixed singleton row key (ADR-15). */
const SETTINGS_ID = "app-settings" as const;

/**
 * Documented first-boot defaults (PRD FR-SET-07): frost-light theme,
 * emerald accent, INR currency; haptics + auto-snapshot ON;
 * reduce-transparency, privacy-shield and the Tier-3 audio tick OFF. Fresh installs and
 * legacy-fill only — stored user preferences are never migrated.
 */
export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: "frost-light",
  accentColor: "emerald",
  currencyCode: "INR",
  autoSnapshotEnabled: true,
  reduceTransparency: false,
  hapticFeedbackEnabled: true,
  audioTickEnabled: false,
  privacyShieldEnabled: false,
};

/** Blob → base64 in 32 KiB chunks (transient — I13 exception only). */
async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// ---------------------------------------------------------------------------
// Typed repository errors
// ---------------------------------------------------------------------------

export class RepositoryError extends Error {
  override name: string = "RepositoryError";
}

/** Record missing from its table. (Not named NotFoundError: Dexie reserves it.) */
export class RecordNotFoundError extends RepositoryError {
  override name: string = "RecordNotFoundError";

  constructor(entity: string, id: string) {
    super(`${entity} ${id} not found`);
  }
}

/** A reparent was attempted into the node's own subtree (PRD FR-CAT-02). */
export class CategoryCycleError extends RepositoryError {
  override name: string = "CategoryCycleError";
}

/** Name collision within the same parent scope (PRD FR-CAT-01). */
export class DuplicateCategoryError extends RepositoryError {
  override name: string = "DuplicateCategoryError";
}

function assertMutableCategory(node: CategoryNode): void {
  if (node.systemKey !== undefined) {
    throw new RepositoryError("system categories are read-only");
  }
}

/**
 * Delete blocked while referencing records exist (PRD FR-CAT-04).
 * `blockers` carries the count so guided-reassignment UX can render it.
 */
export class CategoryInUseError extends RepositoryError {
  override name: string = "CategoryInUseError";
  readonly blockers: number;

  constructor(categoryId: UUID, blockers: number, kind: "transactions" | "child categories") {
    super(
      `category ${categoryId} is referenced by ${blockers} ${kind}; resolve them before deleting`
    );
    this.blockers = blockers;
  }
}

/** Receipt media exceeds the 5 MB intake ceiling (PRD FR-LOG-04). */
export class ReceiptTooLargeError extends RepositoryError {
  override name: string = "ReceiptTooLargeError";

  constructor(actualBytes: number) {
    super(
      `receipt is ${actualBytes} bytes; the intake ceiling is ${MAX_RECEIPT_BYTES} bytes (5 MB)`
    );
  }
}

/** Receipt media outside the jpeg/png/webp/heic whitelist (PRD FR-LOG-04). */
export class UnsupportedReceiptMediaError extends RepositoryError {
  override name: string = "UnsupportedReceiptMediaError";

  constructor(mimeType: string) {
    super(
      `media type '${mimeType}' is not accepted; allowed: image/jpeg, image/png, image/webp, image/heic`
    );
  }
}

/** A re-denomination was refused before writing (stale currency, unsafe total). */
export class CurrencyConversionError extends RepositoryError {
  override name: string = "CurrencyConversionError";
}

export function nowIso(): string {
  return new Date().toISOString();
}

function byChronological(a: Transaction, b: Transaction): number {
  return (
    a.date.localeCompare(b.date) ||
    (a.time ?? "").localeCompare(b.time ?? "") ||
    a.createdAt.localeCompare(b.createdAt)
  );
}

/** Every amount-bearing row family a re-denomination must move together. */
interface CurrencySourceRows {
  transactions: Transaction[];
  categories: CategoryNode[];
  budgets: MonthlyBudgetConfig[];
  bills: BillDefinition[];
}

function emptyBucket(): CurrencyAmountBucket {
  return { count: 0, beforeCents: 0, afterCents: 0 };
}

function assertSafeRate(rate: CurrencyRate): void {
  const parsed = parseCurrencyRate(rate.text);
  if (
    !parsed ||
    parsed.text !== rate.text ||
    parsed.scale !== rate.scale ||
    parsed.scaled !== rate.scaled
  ) {
    throw new CurrencyConversionError(
      "the conversion rate is invalid; re-enter a positive decimal with up to 6 fraction digits"
    );
  }
}

function assertCurrencyContext(
  current: AppSettingsRecord,
  expected: CurrencyWriteContext
): void {
  if (
    current.currencyCode !== expected.currencyCode ||
    current.currencyRevision !== expected.currencyRevision
  ) {
    throw new CurrencyConversionError(
      "The vault currency changed. Reopen this form before saving amounts."
    );
  }
}

/** Exact tokens avoid hash collisions; sorting makes table iteration irrelevant. */
function currencySnapshot(rows: CurrencySourceRows, revision?: UUID): string {
  const ordered = (values: Array<[string, ...unknown[]]>) =>
    values.sort((a, b) => a[0].localeCompare(b[0]));
  return JSON.stringify([
    revision ?? null,
    ordered(rows.transactions.map((r) => [r.id, r.version, r.amountCents, r.isDeleted])),
    ordered(rows.categories.filter((r) => r.monthlyBudgetCapCents !== undefined)
      .map((r) => [r.id, r.version, r.monthlyBudgetCapCents, r.isDeleted])),
    ordered(rows.budgets.map((r) => [r.id, r.version, r.totalBudgetCapCents, r.dailyBurnCapCents, r.isDeleted])),
    ordered(rows.bills.map((r) => [r.id, r.version, r.amountCents, r.isDeleted])),
  ]);
}

/** Safe-integer addition so aggregate previews cannot silently lose cents. */
function addCents(left: Cents, right: Cents, context: string): Cents {
  const next = left + right;
  if (!Number.isSafeInteger(next)) {
    throw new CurrencyConversionError(
      `${context} exceeds safe integer cents; convert a smaller vault or split it first`
    );
  }
  return next;
}

function convertedOrThrow(
  cents: Cents,
  convert: CurrencyConverter,
  context: string
): Cents {
  const converted = convert(cents);
  if (converted === null) {
    throw new CurrencyConversionError(
      `${context} cannot be converted at this rate (unsafe cents value)`
    );
  }
  return converted;
}

/**
 * Compute each target amount once. Preview-only calls avoid row copies;
 * commits reuse the same computed amounts for totals and persisted rows.
 */
function buildCurrencyConversionPlan(
  from: CurrencyCode,
  to: CurrencyCode,
  rate: CurrencyRate,
  rows: CurrencySourceRows,
  snapshot: string,
  stamp?: { updatedAt: string; currencyRevision: UUID }
): { preview: CurrencyConversionPreview; convertedRows: CurrencySourceRows } {
  const convert = prepareCurrencyConverter(rate);
  if (!convert) throw new CurrencyConversionError("The conversion rate is invalid.");
  const convertedRows: CurrencySourceRows = { transactions: [], categories: [], budgets: [], bills: [] };
  const allTransactions = emptyBucket();
  const liveTransactions = emptyBucket();
  let zeroedCount = 0;

  for (const tx of rows.transactions) {
    const after = convertedOrThrow(
      tx.amountCents,
      convert,
      `transaction ${tx.id}`
    );
    if (stamp) {
      convertedRows.transactions.push({
        ...tx, ...stamp, amountCents: after, version: tx.version + 1,
      });
    }
    allTransactions.count += 1;
    allTransactions.beforeCents = addCents(
      allTransactions.beforeCents,
      tx.amountCents,
      "transaction total"
    );
    allTransactions.afterCents = addCents(
      allTransactions.afterCents,
      after,
      "converted transaction total"
    );
    if (tx.amountCents > 0 && after === 0) zeroedCount += 1;

    if (!tx.isDeleted) {
      liveTransactions.count += 1;
      liveTransactions.beforeCents = addCents(
        liveTransactions.beforeCents,
        tx.amountCents,
        "live transaction total"
      );
      liveTransactions.afterCents = addCents(
        liveTransactions.afterCents,
        after,
        "converted live transaction total"
      );
    }
  }

  const categoryCaps = emptyBucket();
  for (const node of rows.categories) {
    if (node.monthlyBudgetCapCents === undefined) continue;
    const after = convertedOrThrow(
      node.monthlyBudgetCapCents,
      convert,
      `category cap ${node.id}`
    );
    if (stamp) {
      convertedRows.categories.push({
        ...node, ...stamp, monthlyBudgetCapCents: after, version: node.version + 1,
      });
    }
    categoryCaps.count += 1;
    categoryCaps.beforeCents = addCents(
      categoryCaps.beforeCents,
      node.monthlyBudgetCapCents,
      "category cap total"
    );
    categoryCaps.afterCents = addCents(
      categoryCaps.afterCents,
      after,
      "converted category cap total"
    );
    if (node.monthlyBudgetCapCents > 0 && after === 0) zeroedCount += 1;
  }

  const budgets = emptyBucket();
  for (const budget of rows.budgets) {
    const afterTotal = convertedOrThrow(
      budget.totalBudgetCapCents,
      convert,
      `monthly budget ${budget.id}`
    );
    budgets.count += 1;
    budgets.beforeCents = addCents(
      budgets.beforeCents,
      budget.totalBudgetCapCents,
      "monthly budget total"
    );
    budgets.afterCents = addCents(
      budgets.afterCents,
      afterTotal,
      "converted monthly budget total"
    );
    if (budget.totalBudgetCapCents > 0 && afterTotal === 0) zeroedCount += 1;

    let afterDaily: Cents | undefined;
    if (budget.dailyBurnCapCents !== undefined) {
      afterDaily = convertedOrThrow(
        budget.dailyBurnCapCents,
        convert,
        `daily budget ${budget.id}`
      );
      budgets.beforeCents = addCents(
        budgets.beforeCents,
        budget.dailyBurnCapCents,
        "daily budget total"
      );
      budgets.afterCents = addCents(
        budgets.afterCents,
        afterDaily,
        "converted daily budget total"
      );
      if (budget.dailyBurnCapCents > 0 && afterDaily === 0) zeroedCount += 1;
    }
    if (stamp) {
      convertedRows.budgets.push({
        ...budget, ...stamp, totalBudgetCapCents: afterTotal,
        dailyBurnCapCents: afterDaily, version: budget.version + 1,
      });
    }
  }

  const bills = emptyBucket();
  for (const bill of rows.bills) {
    const after = convertedOrThrow(
      bill.amountCents,
      convert,
      `bill ${bill.id}`
    );
    if (stamp) {
      convertedRows.bills.push({
        ...bill, ...stamp, amountCents: after, version: bill.version + 1,
      });
    }
    bills.count += 1;
    bills.beforeCents = addCents(
      bills.beforeCents,
      bill.amountCents,
      "bill total"
    );
    bills.afterCents = addCents(
      bills.afterCents,
      after,
      "converted bill total"
    );
    if (bill.amountCents > 0 && after === 0) zeroedCount += 1;
  }

  const totalBeforeCents = addCents(
    addCents(
      addCents(allTransactions.beforeCents, categoryCaps.beforeCents, "vault total"),
      budgets.beforeCents,
      "vault total"
    ),
    bills.beforeCents,
    "vault total"
  );
  const totalAfterCents = addCents(
    addCents(
      addCents(allTransactions.afterCents, categoryCaps.afterCents, "converted vault total"),
      budgets.afterCents,
      "converted vault total"
    ),
    bills.afterCents,
    "converted vault total"
  );

  const preview: CurrencyConversionPreview = {
    snapshot,
    from,
    to,
    rate: rate.text,
    allTransactions,
    liveTransactions,
    categoryCaps,
    budgets,
    bills,
    totalBeforeCents,
    totalAfterCents,
    zeroedCount,
  };
  return { preview, convertedRows };
}

// ---------------------------------------------------------------------------
// Shared read models — consumed by DexieRepository methods AND the live-query
// seam (live.ts), so filters/sorting/rollups exist in exactly one place.
// ---------------------------------------------------------------------------

/** Live (non-tombstoned) transactions for one YYYY-MM-DD slice, chronological. */
export async function fetchTransactionsByDate(
  db: AuraSpendDatabase,
  dateStr: string
): Promise<Transaction[]> {
  validateWith("date", IsoDateSchema, dateStr);
  const rows = await db.transactions.where("date").equals(dateStr).toArray();
  return rows.filter((t) => !t.isDeleted).sort(byChronological);
}

/** Live transactions across one YYYY-MM month via an O(index) date range. */
export async function fetchTransactionsByMonth(
  db: AuraSpendDatabase,
  yearMonth: string
): Promise<Transaction[]> {
  validateWith("monthYear", MonthYearSchema, yearMonth);
  const rows = await db.transactions
    .where("date")
    .between(`${yearMonth}-00`, `${yearMonth}-99`, true, true)
    .toArray();
  return rows.filter((t) => !t.isDeleted).sort(byChronological);
}

/** Non-deleted category nodes (archived included — pickers filter later). */
export async function fetchActiveCategories(
  db: AuraSpendDatabase
): Promise<CategoryNode[]> {
  const rows = await db.categories.toArray();
  return rows.filter((c) => !c.isDeleted);
}

/**
 * Bottom-up rollup tree (TECH §8.3) shared by repository + live seam.
 * Delegates to the pure `hydrateCategoryTree` fold (S04-T01) so the manager,
 * tree graph and reports all consume ONE computation.
 */
export async function buildCategoryTree(
  db: AuraSpendDatabase,
  monthYear?: string
): Promise<CategoryTreeItem[]> {
  const nodes = await fetchActiveCategories(db);

  const directSpend = new Map<UUID, number>();
  if (monthYear) {
    const txs = await fetchTransactionsByMonth(db, monthYear);
    for (const t of txs) {
      if (t.type !== "expense") continue;
      directSpend.set(
        t.categoryId,
        (directSpend.get(t.categoryId) ?? 0) + t.amountCents
      );
    }
  }

  return hydrateCategoryTree(nodes, directSpend);
}

/** O(index) per-day expense totals (heatmap/KPI source, PRD FR-CAL-03/05). */
export async function summarizeDailySpend(
  db: AuraSpendDatabase,
  yearMonth: string
): Promise<Record<string, Cents>> {
  const txs = await fetchTransactionsByMonth(db, yearMonth);
  const summary: Record<string, Cents> = {};
  for (const t of txs) {
    if (t.type !== "expense") continue;
    summary[t.date] = (summary[t.date] ?? 0) + t.amountCents;
  }
  return summary;
}

/** Non-seeding singleton read — `getSettings()` layers seeding on top. */
export async function readSettingsRow(
  db: AuraSpendDatabase
): Promise<AppSettingsRecord | null> {
  return (await db.appSettings.get(SETTINGS_ID)) ?? null;
}

/**
 * Bounded live-expense threshold probe (issue #23): stops at `minCount`.
 * Counts non-deleted `type === "expense"` rows only (income, transfers, and
 * tombstones are excluded).
 */
export async function hasLiveExpenseCountAtLeast(
  db: AuraSpendDatabase,
  minCount: number
): Promise<boolean> {
  if (minCount <= 0) return true;
  const count = await db.transactions
    .where("type")
    .equals("expense")
    .filter((t) => !t.isDeleted)
    .limit(minCount)
    .count();
  return count >= minCount;
}

/**
 * Active local storage engine (TECH_STACK.md §7, invariant I10).
 *
 * Every write stamps sync-ready base fields (I01/I02/I10): UUIDv4 id,
 * UTC ISO timestamps, monotonic version counter. Deletes are reversible
 * tombstones unless explicitly hard-purged (PRD FR-LOG-05).
 *
 * Ticket staging note (S02): method groups land with their tickets —
 * transactions (T04), categories (T05), budgets/analytics (T06),
 * receipts (T07), settings/vault (T08). Groups not yet landed throw.
 */
export class DexieRepository implements IExpenseRepository {
  private readonly db: AuraSpendDatabase;

  constructor(db?: AuraSpendDatabase, private readonly currencyGuard?: CurrencyWriteContext) {
    this.db = db ?? getDatabase();
  }

  withCurrencyGuard(expected: CurrencyWriteContext): IExpenseRepository {
    return new DexieRepository(this.db, { ...expected });
  }

  /** Called inside the same transaction as each draft-originated money write. */
  private async assertDraftCurrency(): Promise<void> {
    if (!this.currencyGuard) return;
    const current = await this.db.appSettings.get(SETTINGS_ID);
    if (!current) throw new CurrencyConversionError("Settings are loading. Reopen this form.");
    assertCurrencyContext(current, this.currencyGuard);
  }

  // --- Transactions -------------------------------------------------------

  async addTransaction(tx: Omit<Transaction, EntityBase>): Promise<Transaction> {
    const input = validateWith("transaction", TransactionInputSchema, tx);
    const record: Transaction = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    };
    await this.db.transaction("rw", [this.db.transactions, this.db.appSettings], async () => {
      await this.assertDraftCurrency();
      await this.db.transactions.add(record);
      const settings = await this.db.appSettings.get(SETTINGS_ID);
      if (!settings?.onboardingCompletedAt) {
        await this.db.appSettings.put({
          ...DEFAULT_APP_SETTINGS,
          ...settings,
          id: SETTINGS_ID,
          onboardingCompletedAt: nowIso(),
        });
      }
    });
    return { ...record };
  }

  async updateTransaction(
    id: UUID,
    updates: Partial<Transaction>,
    expectedVersion?: number
  ): Promise<Transaction> {
    return await this.db.transaction("rw", [this.db.transactions, this.db.appSettings], async () => {
      await this.assertDraftCurrency();
      const current = await this.db.transactions.get(id);
      if (!current) throw new RecordNotFoundError("transaction", id);
      // Undo supplies a full snapshot. Never restore its old-denomination amount.
      if (updates.createdAt !== undefined && updates.currencyRevision !== current.currencyRevision) {
        throw new CurrencyConversionError("The vault currency changed. The old amount cannot be restored.");
      }
      if (expectedVersion !== undefined && current.version !== expectedVersion) {
        throw new RepositoryError("This transaction changed. Reopen it before saving.");
      }

      const merged: Transaction = { ...current, ...updates, id };

      // Full-record revalidation keeps every write inside the model contract
      // (floats/negative cents cannot sneak in through Partial updates).
      const check = v.safeParse(StoredTransactionSchema, merged);
      if (!check.success) {
        throw new SchemaValidationError(
          "transaction update",
          summarizeIssues(check.issues)
        );
      }

      const next: Transaction = {
        ...check.output,
        updatedAt: nowIso(),
        version: current.version + 1,
      };
      await this.db.transactions.put(next);
      return next;
    });
  }

  /**
   * Soft tombstone default (PRD FR-LOG-05): the row stays resident with
   * `isDeleted=true` so an undo can resurrect it field-intact. Hard deletes
   * purge irreversibly AND remove any attached receipt blob (orphan guard).
   */
  async deleteTransaction(id: UUID, hardDelete = false): Promise<void> {
    await this.db.transaction(
      "rw",
      [this.db.transactions, this.db.receiptBlobs],
      async () => {
        const current = await this.db.transactions.get(id);
        if (!current) return;
        if (hardDelete) {
          if (current.receiptId) {
            await this.db.receiptBlobs.delete(current.receiptId);
          }
          await this.db.transactions.delete(id);
          return;
        }
        await this.db.transactions.put({
          ...current,
          isDeleted: true,
          updatedAt: nowIso(),
          version: current.version + 1,
        });
      }
    );
  }

  async getTransactionsByDate(dateStr: string): Promise<Transaction[]> {
    return fetchTransactionsByDate(this.db, dateStr);
  }

  /**
   * Freshness probes for first-run seeding (P1-08a): non-deleted row counts.
   * Tombstones don't count as history — a wiped vault reseeds cleanly only
   * when the marker is also absent (the marker is the real guard).
   */
  async countTransactions(): Promise<number> {
    return this.db.transactions.filter((t) => !t.isDeleted).count();
  }

  async hasExpenseCountAtLeast(minCount: number): Promise<boolean> {
    return hasLiveExpenseCountAtLeast(this.db, minCount);
  }

  async countBudgets(): Promise<number> {
    return this.db.budgets.filter((b) => !b.isDeleted).count();
  }

  async getTransactionsByMonth(yearMonth: string): Promise<Transaction[]> {
    return fetchTransactionsByMonth(this.db, yearMonth);
  }

  async getTransactionById(id: UUID): Promise<Transaction | null> {
    return (await this.db.transactions.get(id)) ?? null;
  }

  // --- Category tree --------------------------------------------------------

  async getAllCategoryNodes(): Promise<CategoryNode[]> {
    return fetchActiveCategories(this.db);
  }

  /** Hydrated tree with bottom-up rollups (TECH §8.3). */
  async getCategoryTree(monthYear?: string): Promise<CategoryTreeItem[]> {
    if (monthYear) validateWith("monthYear", MonthYearSchema, monthYear);
    return buildCategoryTree(this.db, monthYear);
  }

  /**
   * §8.4 leaf shortcuts: leaves ranked by the trailing-50 scorer so the
   * 2-tap chips (I15) reflect real usage the moment a write lands.
   */
  async getLeafCategoryShortcuts(limit = 6): Promise<CategoryNode[]> {
    const [nodes, recentLogs] = await Promise.all([
      fetchActiveCategories(this.db),
      // headroom superset of the scorer's trailing-50 after tombstone filtering
      this.db.transactions.orderBy("date").reverse().limit(200).toArray(),
    ]);
    return computeLeafShortcuts(recentLogs, nodes, limit);
  }

  async addCategoryNode(
    node: Omit<CategoryNode, EntityBase>
  ): Promise<CategoryNode> {
    const input = validateWith("category", CategoryNodeSchema, node);
    return await this.db.transaction("rw", [this.db.categories, this.db.appSettings], async () => {
      await this.assertDraftCurrency();
      if (
        input.systemKey !== undefined &&
        (input.parentId !== null || input.monthlyBudgetCapCents !== undefined)
      ) {
        throw new RepositoryError("system categories must be uncapped roots");
      }
      if (input.parentId) {
        const parent = await this.requireCategory(input.parentId);
        if (parent.systemKey !== undefined) {
          throw new RepositoryError("system categories cannot have children");
        }
      }
      if (input.systemKey !== undefined) {
        const existingSystem = (await this.db.categories.toArray()).find(
          (category) =>
            !category.isDeleted && category.systemKey === input.systemKey
        );
        if (existingSystem) {
          throw new DuplicateCategoryError(
            `system category '${input.systemKey}' already exists (${existingSystem.id})`
          );
        }
      }
      await this.assertUniqueSiblingName(input.parentId, input.name);
      const record = this.buildCategoryRecord(input);
      await this.db.categories.add(record);
      return { ...record };
    });
  }

  /**
   * Shared stamping for every category insert (I01/I02/I10). The single-node
   * path and the issue-#56 atomic seed both use it so the two can never drift
   * on ids, timestamps or sync fields.
   */
  private buildCategoryRecord(
    input: v.InferOutput<typeof CategoryNodeSchema>
  ): CategoryNode {
    return {
      ...input,
      id: crypto.randomUUID(),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    };
  }

  /**
   * Issue #56: the starter taxonomy and its `taxonomySeededAt` marker commit in
   * ONE transaction over `categories` + `appSettings`. IndexedDB aborts an
   * uncommitted transaction when the page goes away, so a reload or a crash
   * mid-install writes nothing at all — the marker included. The next boot is
   * then a clean fresh vault and seeds the whole set again, which is why this
   * path needs no resume logic and can never persist a partial starter set.
   *
   * The marker is re-read INSIDE the transaction, so two booting tabs serialise
   * and only the first installs anything. The install is not a
   * draft-originated money write, so no currency guard applies.
   */
  async seedStarterTaxonomy(
    nodes: readonly StarterCategoryNode[]
  ): Promise<{ seeded: boolean }> {
    return await this.db.transaction(
      "rw",
      [this.db.categories, this.db.appSettings],
      async (): Promise<{ seeded: boolean }> => {
        const current = await this.db.appSettings.get(SETTINGS_ID);
        if (current?.taxonomySeededAt != null) return { seeded: false };

        // One flat counter across roots and leaves keeps the visible order
        // identical to the pre-#56 loop (roots land on 0, 3, 6…).
        let orderIndex = 0;
        for (const parent of nodes) {
          const parentRecord = this.buildCategoryRecord(
            validateWith("category", CategoryNodeSchema, {
              name: parent.name,
              icon: parent.icon,
              colorHex: parent.colorHex,
              parentId: null,
              orderIndex: orderIndex++,
            })
          );
          await this.assertUniqueSiblingName(null, parentRecord.name);
          await this.db.categories.add(parentRecord);

          for (const leaf of parent.children) {
            const leafRecord = this.buildCategoryRecord(
              validateWith("category", CategoryNodeSchema, {
                name: leaf.name,
                icon: leaf.icon,
                colorHex: leaf.colorHex,
                parentId: parentRecord.id,
                orderIndex: orderIndex++,
              })
            );
            await this.assertUniqueSiblingName(parentRecord.id, leafRecord.name);
            await this.db.categories.add(leafRecord);
          }
        }

        // Same merge + validation as `updateSettings`, so an existing row keeps
        // every stored preference and a missing row still gets the documented
        // defaults (PRD FR-SET-07).
        const merged = this.mergeSettingsRow(current, {
          taxonomySeededAt: nowIso(),
        });
        await this.db.appSettings.put(merged);
        return { seeded: true };
      }
    );
  }

  /**
   * Generic field updates (rename, recolor, budget cap, archive toggle —
   * PRD FR-CAT-03). Structural moves are refused here: reparenting MUST go
   * through `reparentCategoryNode`, the only path that runs cycle detection
   * and dense sibling reindexing.
   */
  async updateCategoryNode(
    id: UUID,
    updates: Partial<CategoryNode>,
    expectedVersion?: number
  ): Promise<CategoryNode> {
    return await this.db.transaction("rw", [this.db.categories, this.db.appSettings], async () => {
      await this.assertDraftCurrency();
      const current = await this.requireCategory(id);
      assertMutableCategory(current);
      if (updates.systemKey !== current.systemKey) {
        throw new RepositoryError("system category markers are immutable");
      }
      if (expectedVersion !== undefined && current.version !== expectedVersion) {
        throw new RepositoryError("This category changed. Reopen it before saving.");
      }
      if (
        updates.parentId !== undefined &&
        updates.parentId !== current.parentId
      ) {
        throw new RepositoryError(
          "moving a category requires reparentCategoryNode (cycle-safe path)"
        );
      }
      const merged: CategoryNode = { ...current, ...updates, id };
      const check = v.safeParse(StoredCategoryNodeSchema, merged);
      if (!check.success) {
        throw new SchemaValidationError(
          "category update",
          summarizeIssues(check.issues)
        );
      }
      await this.assertUniqueSiblingName(merged.parentId, merged.name, id);
      const next: CategoryNode = {
        ...check.output,
        monthlyBudgetCapCents: check.output.monthlyBudgetCapCents === 0 ? undefined : check.output.monthlyBudgetCapCents,
        updatedAt: nowIso(),
        version: current.version + 1,
      };
      await this.db.categories.put(next);
      return next;
    });
  }

  /**
   * Cycle-free structural move with dense sibling reindexing on BOTH scopes
   * (PRD FR-CAT-02): order indexes stay 0..n-1 with no gaps or duplicates.
   * Same-parent calls are pure reorders; ancestor walks reject self-subtree
   * targets with a typed cycle error before anything is written.
   */
  async reparentCategoryNode(
    nodeId: UUID,
    newParentId: UUID | null,
    newOrderIndex: number
  ): Promise<void> {
    await this.db.transaction("rw", this.db.categories, async () => {
      const node = await this.requireCategory(nodeId);
      assertMutableCategory(node);
      if (newParentId !== null) {
        const parent = await this.requireCategory(newParentId);
        if (parent.systemKey !== undefined) {
          throw new RepositoryError("system categories cannot have children");
        }
      }

      let cursor: UUID | null = newParentId;
      while (cursor !== null) {
        if (cursor === nodeId) {
          throw new CategoryCycleError(
            `cannot move category ${nodeId} into its own subtree`
          );
        }
        cursor = (await this.requireCategory(cursor)).parentId;
      }

      const sourceScope = (await this.activeSiblingsOf(node.parentId)).filter(
        (s) => s.id !== nodeId
      );
      const movingParent = newParentId !== node.parentId;
      const targetScope = movingParent
        ? [...(await this.activeSiblingsOf(newParentId))]
        : [...sourceScope];

      const insertAt = Math.max(
        0,
        Math.min(newOrderIndex, targetScope.length)
      );
      targetScope.splice(insertAt, 0, { ...node, parentId: newParentId });

      for (const [index, sibling] of targetScope.entries()) {
        if (sibling.id === nodeId || sibling.orderIndex !== index) {
          await this.bumpAndPut({
            ...sibling,
            parentId: sibling.id === nodeId ? newParentId : sibling.parentId,
            orderIndex: index,
          });
        }
      }

      if (movingParent) {
        for (const [index, sibling] of sourceScope.entries()) {
          if (sibling.orderIndex !== index) {
            await this.bumpAndPut({ ...sibling, orderIndex: index });
          }
        }
      }
    });
  }

  /**
   * Guard-matching reference count (S04-T04): includes tombstones so the
   * guided blocker sheet always agrees with what `deleteCategoryNode` will
   * enforce a moment later.
   */
  async countCategoryTransactions(categoryId: UUID): Promise<number> {
    return await this.db.transactions.where("categoryId").equals(categoryId).count();
  }

  /**
   * Single-transaction bulk reassignment (PRD FR-CAT-04 guided flow):
   * every referencing row — tombstones included, so history stays coherent —
   * moves atomically; a mid-flight failure leaves the graph untouched.
   */
  async reassignCategoryTransactions(
    fromCategoryId: UUID,
    toCategoryId: UUID
  ): Promise<number> {
    return await this.db.transaction(
      "rw",
      // categories must be in scope: target existence is verified inside
      [this.db.transactions, this.db.categories],
      async () => {
        await this.requireCategory(toCategoryId);
        const rows = await this.db.transactions
          .where("categoryId")
          .equals(fromCategoryId)
          .toArray();
        for (const row of rows) {
          await this.db.transactions.put({
            ...row,
            categoryId: toCategoryId,
            updatedAt: nowIso(),
            version: row.version + 1,
          });
        }
        return rows.length;
      }
    );
  }

  /**
   * Delete-guarded removal (PRD FR-CAT-04): blocked with a typed error
   * naming the blocker count while live transactions reference the node —
   * or while active child categories hang below it (tree-integrity guard);
   * soft-tombstoned otherwise so sync history survives.
   */
  async deleteCategoryNode(id: UUID): Promise<void> {
    await this.db.transaction(
      "rw",
      [this.db.categories, this.db.transactions],
      async () => {
        const node = await this.requireCategory(id);
        assertMutableCategory(node);

        const referencing =
          await this.db.transactions.where("categoryId").equals(id).count();
        if (referencing > 0) {
          throw new CategoryInUseError(id, referencing, "transactions");
        }

        const children = await this.activeSiblingsOf(id);
        if (children.length > 0) {
          throw new CategoryInUseError(id, children.length, "child categories");
        }

        await this.bumpAndPut({ ...node, isDeleted: true });
      }
    );
  }

  /** Load a non-deleted category or throw RecordNotFoundError. */
  private async requireCategory(id: UUID): Promise<CategoryNode>;
  private async requireCategory(id: null): Promise<never>;
  private async requireCategory(id: UUID | null): Promise<CategoryNode | never> {
    if (!id) throw new RecordNotFoundError("category", "null");
    const row = await this.db.categories.get(id);
    if (!row || row.isDeleted) throw new RecordNotFoundError("category", id);
    return row;
  }

  /**
   * Siblings of a given parent scope. NOTE: IndexedDB does not index `null`
   * keys, so root scoping filters a full table scan instead of an index
   * range — category tables stay small (tens of rows), O(n) is fine here.
   */
  private async activeSiblingsOf(parentId: UUID | null): Promise<CategoryNode[]> {
    const rows = await this.db.categories.toArray();
    return rows
      .filter((c) => !c.isDeleted && c.parentId === parentId)
      .sort(
        (a, b) =>
          a.orderIndex - b.orderIndex ||
          a.createdAt.localeCompare(b.createdAt)
      );
  }

  /** Every mutation stamps sync-ready base fields (I01/I10). */
  private async bumpAndPut(row: CategoryNode): Promise<void> {
    await this.db.categories.put({
      ...row,
      updatedAt: nowIso(),
      version: row.version + 1,
    });
  }

  private async assertUniqueSiblingName(
    parentId: UUID | null,
    name: string,
    excludeId?: UUID
  ): Promise<void> {
    const siblings = await this.activeSiblingsOf(parentId);
    const clash = siblings.find(
      (s) => s.id !== excludeId && s.name.toLowerCase() === name.toLowerCase()
    );
    if (clash) {
      throw new DuplicateCategoryError(
        `name '${name}' already exists in this parent scope (${clash.id})`
      );
    }
  }

  // --- Budgets & analytics --------------------------------------------------

  async getBudgetForMonth(
    yearMonth: string
  ): Promise<MonthlyBudgetConfig | null> {
    validateWith("monthYear", MonthYearSchema, yearMonth);
    const rows = await this.db.budgets
      .where("monthYear")
      .equals(yearMonth)
      .toArray();
    return rows.find((b) => !b.isDeleted) ?? null;
  }

  /**
   * Upsert semantics: at most ONE budget row per `monthYear`, ever.
   * A positive manual save also permanently suppresses an unconsumed
   * one-time suggestion (issue #18) in the same transaction.
   */
  async setMonthlyBudget(
    budget: Omit<MonthlyBudgetConfig, EntityBase>
  ): Promise<MonthlyBudgetConfig> {
    const input = validateWith("monthly budget", MonthlyBudgetInputSchema, budget);
    return await this.db.transaction("rw", [this.db.budgets, this.db.appSettings], async () => {
      await this.assertDraftCurrency();
      const record = await this.upsertMonthlyBudget(input);
      if (input.totalBudgetCapCents > 0) {
        await this.suppressUnconsumedSuggestion();
      }
      return record;
    });
  }

  /** Shared single-row-per-month upsert; callers own the transaction. */
  private async upsertMonthlyBudget(
    input: v.InferOutput<typeof MonthlyBudgetInputSchema>
  ): Promise<MonthlyBudgetConfig> {
    const rows = await this.db.budgets
      .where("monthYear")
      .equals(input.monthYear)
      .toArray();
    const existing = rows[0];
    if (existing) {
      // resurrect-and-merge keeps the single-row-per-month invariant even
      // if the previous row was a soft-deleted tombstone
      const next: MonthlyBudgetConfig = {
        ...existing,
        ...input,
        isDeleted: false,
        updatedAt: nowIso(),
        version: existing.version + 1,
      };
      await this.db.budgets.put(next);
      return { ...next };
    }
    const record: MonthlyBudgetConfig = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    };
    await this.db.budgets.add(record);
    return { ...record };
  }

  /** A positive manual budget permanently suppresses observation or an offer. */
  private async suppressUnconsumedSuggestion(): Promise<void> {
    const settings = await this.db.appSettings.get(SETTINGS_ID);
    if (!settings) return;
    const state = settings.budgetSuggestion;
    // Suppress even before observation starts: a budget saved first and
    // cleared later must never unlock the once-only suggestion.
    if (state?.status === "resolved") return;
    await this.writeSuggestionResolution(settings, "suppressed");
  }

  private async writeSuggestionResolution(
    settings: AppSettingsRecord,
    outcome: "accepted" | "skipped" | "suppressed" | "retired"
  ): Promise<AppSettingsRecord> {
    const next: AppSettingsRecord = {
      ...settings,
      budgetSuggestion: {
        status: "resolved",
        outcome,
        resolvedAt: nowIso(),
      },
    };
    validateWith("budget suggestion settings", AppSettingsSchema, next);
    await this.db.appSettings.put(next);
    return next;
  }

  /**
   * O(index) daily totals powering heatmap/KPI/gauges (PRD FR-CAL-03/05).
   * Timezone-naive YYYY-MM-DD strings throughout — no Date parsing anywhere.
   * Income rows and tombstones are excluded from spend sums.
   */
  async getDailySpendSummary(yearMonth: string): Promise<Record<string, Cents>> {
    validateWith("monthYear", MonthYearSchema, yearMonth);
    return summarizeDailySpend(this.db, yearMonth);
  }

  // --- One-time month-budget suggestion (issue #18) ------------------------

  /** Positive cap in ANY budget row, tombstones included. */
  private async hasPositiveBudgetRow(): Promise<boolean> {
    return (
      (await this.db.budgets
        .filter((row) => row.totalBudgetCapCents > 0)
        .first()) !== undefined
    );
  }

  /** Non-deleted expense rows that can affect the sample or month-to-date. */
  private async readSuggestionTransactions(
    todayIso: string,
    targetMonth: string
  ): Promise<BudgetSuggestionTransaction[]> {
    const monthStart = `${targetMonth}-01`;
    const sampleStart = shiftIsoDate(todayIso, -BUDGET_SUGGESTION_SAMPLE_DAYS);
    const rangeStart =
      sampleStart !== null && sampleStart < monthStart ? sampleStart : monthStart;
    const rows = await this.db.transactions
      .where("date")
      .between(rangeStart, todayIso, true, true)
      .toArray();
    return rows.map((row) => ({
      id: row.id,
      amountCents: row.amountCents,
      type: row.type,
      date: row.date,
      isDeleted: row.isDeleted,
      updatedAt: row.updatedAt,
    }));
  }

  private async evaluateCurrentSuggestion(
    todayIso: string,
    targetMonth: string,
    startedOn: string
  ): Promise<BudgetSuggestionEvaluation> {
    const [transactions, hasPositiveBudgetRow] = await Promise.all([
      this.readSuggestionTransactions(todayIso, targetMonth),
      this.hasPositiveBudgetRow(),
    ]);
    return evaluateBudgetSuggestion({
      startedOn,
      todayIso,
      targetMonth,
      transactions,
      hasPositiveBudgetRow,
    });
  }

  private buildSuggestionClaim(
    settings: AppSettingsRecord,
    state: { offerId: UUID; offeredAt: string; targetMonth: string },
    evidence: BudgetSuggestionEvidence
  ): BudgetSuggestionClaim {
    return {
      ...state,
      evidence,
      currencyCode: settings.currencyCode,
      currencyRevision: settings.currencyRevision,
    };
  }

  async observeBudgetSuggestion(todayIso: string): Promise<boolean> {
    validateWith("suggestion date", IsoDateSchema, todayIso);
    return await this.db.transaction(
      "rw",
      [this.db.appSettings, this.db.transactions],
      async () => {
        const settings = await this.db.appSettings.get(SETTINGS_ID);
        if (!settings || settings.budgetSuggestion !== undefined) return false;
        const qualifying = await this.db.transactions
          .where("date")
          .belowOrEqual(todayIso)
          .filter((row) => !row.isDeleted && row.type === "expense")
          .first();
        if (!qualifying) return false;
        const next: AppSettingsRecord = {
          ...settings,
          budgetSuggestion: { status: "observing", startedOn: todayIso },
        };
        validateWith("budget suggestion settings", AppSettingsSchema, next);
        await this.db.appSettings.put(next);
        return true;
      }
    );
  }

  async claimBudgetSuggestion(input: {
    todayIso: string;
    targetMonth: string;
  }): Promise<BudgetSuggestionClaim | null> {
    validateWith("suggestion date", IsoDateSchema, input.todayIso);
    validateWith("suggestion month", MonthYearSchema, input.targetMonth);
    if (input.targetMonth !== input.todayIso.slice(0, 7)) return null;

    return await this.db.transaction(
      "rw",
      [this.db.appSettings, this.db.transactions, this.db.budgets],
      async () => {
        const settings = await this.db.appSettings.get(SETTINGS_ID);
        if (!settings || !settings.currencyConfirmedAt) return null;

        const state = settings.budgetSuggestion;
        if (state === undefined) {
          const qualifying = await this.db.transactions
            .where("date")
            .belowOrEqual(input.todayIso)
            .filter((row) => !row.isDeleted && row.type === "expense")
            .first();
          if (!qualifying) return null;
          const next: AppSettingsRecord = {
            ...settings,
            budgetSuggestion: {
              status: "observing",
              startedOn: input.todayIso,
            },
          };
          validateWith("budget suggestion settings", AppSettingsSchema, next);
          await this.db.appSettings.put(next);
          return null;
        }
        if (state.status !== "observing") return null;

        const evaluation = await this.evaluateCurrentSuggestion(
          input.todayIso,
          input.targetMonth,
          state.startedOn
        );
        if (evaluation.status !== "eligible") return null;

        const offeredAt = nowIso();
        const offerState = {
          status: "offered" as const,
          offerId: crypto.randomUUID(),
          offeredAt,
          targetMonth: input.targetMonth,
        };
        const next: AppSettingsRecord = {
          ...settings,
          budgetSuggestion: offerState,
        };
        validateWith("budget suggestion settings", AppSettingsSchema, next);
        await this.db.appSettings.put(next);
        return this.buildSuggestionClaim(settings, offerState, evaluation.evidence);
      }
    );
  }

  async refreshBudgetSuggestion(input: {
    offerId: UUID;
    todayIso: string;
  }): Promise<BudgetSuggestionRefreshResult> {
    validateWith("suggestion date", IsoDateSchema, input.todayIso);
    return await this.db.transaction(
      "rw",
      [this.db.appSettings, this.db.transactions, this.db.budgets],
      async () => {
        const settings = await this.db.appSettings.get(SETTINGS_ID);
        const state = settings?.budgetSuggestion;
        if (
          !settings ||
          !state ||
          state.status !== "offered" ||
          state.offerId !== input.offerId
        ) {
          return { status: "gone", outcome: "retired" } as const;
        }
        if (
          !settings.currencyConfirmedAt ||
          state.targetMonth !== input.todayIso.slice(0, 7)
        ) {
          await this.writeSuggestionResolution(settings, "retired");
          return { status: "gone", outcome: "retired" } as const;
        }

        const sampleStart = shiftIsoDate(
          input.todayIso,
          -BUDGET_SUGGESTION_SAMPLE_DAYS
        );
        const evaluation =
          sampleStart === null
            ? ({ status: "ineligible", reason: "invalid_dates" } as const)
            : await this.evaluateCurrentSuggestion(
                input.todayIso,
                state.targetMonth,
                sampleStart
              );
        if (evaluation.status !== "eligible") {
          const suppressed = evaluation.reason === "positive_budget";
          await this.writeSuggestionResolution(
            settings,
            suppressed ? "suppressed" : "retired"
          );
          return {
            status: "gone",
            outcome: suppressed ? "suppressed" : "retired",
          } as const;
        }

        return {
          status: "refreshed",
          claim: this.buildSuggestionClaim(
            settings,
            {
              offerId: state.offerId,
              offeredAt: state.offeredAt,
              targetMonth: state.targetMonth,
            },
            evaluation.evidence
          ),
        };
      }
    );
  }

  async resolveBudgetSuggestion(
    offerId: UUID,
    outcome: BudgetSuggestionResolveOutcome
  ): Promise<boolean> {
    return await this.db.transaction("rw", this.db.appSettings, async () => {
      const settings = await this.db.appSettings.get(SETTINGS_ID);
      const state = settings?.budgetSuggestion;
      if (
        !settings ||
        !state ||
        state.status !== "offered" ||
        state.offerId !== offerId
      ) {
        return false;
      }
      await this.writeSuggestionResolution(settings, outcome);
      return true;
    });
  }

  async saveSuggestedMonthlyBudget(
    input: BudgetSuggestionSaveInput
  ): Promise<BudgetSuggestionSaveResult> {
    validateWith("suggestion date", IsoDateSchema, input.todayIso);
    validateWith("suggestion month", MonthYearSchema, input.targetMonth);
    if (
      !Number.isSafeInteger(input.amountCents) ||
      input.amountCents <= 0 ||
      input.amountCents > MAX_EDITABLE_AMOUNT_CENTS ||
      typeof input.expectedEvidenceToken !== "string" ||
      input.expectedEvidenceToken.length === 0
    ) {
      throw new SchemaValidationError("suggested monthly budget", [
        { path: "amountCents", message: "amount must be a positive editable integer" },
      ]);
    }

    return await this.db.transaction(
      "rw",
      [this.db.appSettings, this.db.budgets, this.db.transactions],
      async () => {
        await this.assertDraftCurrency();
        const settings = await this.db.appSettings.get(SETTINGS_ID);
        const state = settings?.budgetSuggestion;
        if (
          !settings ||
          !settings.currencyConfirmedAt ||
          !state ||
          state.status !== "offered" ||
          state.offerId !== input.offerId
        ) {
          return { status: "stale", reason: "offer" } as const;
        }
        if (
          state.targetMonth !== input.targetMonth ||
          input.targetMonth !== input.todayIso.slice(0, 7)
        ) {
          return { status: "stale", reason: "month" } as const;
        }
        if (await this.hasPositiveBudgetRow()) {
          await this.writeSuggestionResolution(settings, "suppressed");
          return { status: "stale", reason: "budget" } as const;
        }

        const sampleStart = shiftIsoDate(
          input.todayIso,
          -BUDGET_SUGGESTION_SAMPLE_DAYS
        );
        const evaluation =
          sampleStart === null
            ? ({ status: "ineligible", reason: "invalid_dates" } as const)
            : await this.evaluateCurrentSuggestion(
                input.todayIso,
                input.targetMonth,
                sampleStart
              );
        if (
          evaluation.status !== "eligible" ||
          evaluation.evidence.evidenceToken !== input.expectedEvidenceToken
        ) {
          return { status: "stale", reason: "expenses" } as const;
        }

        const budgetInput = validateWith("monthly budget", MonthlyBudgetInputSchema, {
          monthYear: input.targetMonth,
          totalBudgetCapCents: input.amountCents,
        });
        const budget = await this.upsertMonthlyBudget(budgetInput);
        await this.writeSuggestionResolution(settings, "accepted");
        return { status: "saved", budget } as const;
      }
    );
  }

  // --- Recurring bills (S03-T12 · schema v2) --------------------------------

  /** Live definitions in nextDueDate order — the projection engine's input. */
  async getAllBills(): Promise<BillDefinition[]> {
    const rows = await this.db.bills.toArray();
    return rows
      .filter((b) => !b.isDeleted)
      .sort(
        (a, b) =>
          a.nextDueDate.localeCompare(b.nextDueDate) ||
          a.createdAt.localeCompare(b.createdAt)
      );
  }

  async addBill(bill: Omit<BillDefinition, EntityBase>): Promise<BillDefinition> {
    const input = validateWith("bill", BillDefinitionInputSchema, bill);
    const record: BillDefinition = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    };
    await this.db.transaction("rw", [this.db.bills, this.db.appSettings], async () => {
      await this.assertDraftCurrency();
      await this.db.bills.add(record);
    });
    return { ...record };
  }

  async updateBill(
    id: UUID,
    updates: Partial<BillDefinition>
  ): Promise<BillDefinition> {
    return await this.db.transaction("rw", [this.db.bills, this.db.appSettings], async () => {
      await this.assertDraftCurrency();
      const current = await this.db.bills.get(id);
      if (!current || current.isDeleted) {
        throw new RecordNotFoundError("bill", id);
      }
      const merged: BillDefinition = { ...current, ...updates, id };
      const check = v.safeParse(StoredBillDefinitionSchema, merged);
      if (!check.success) {
        throw new SchemaValidationError(
          "bill update",
          summarizeIssues(check.issues)
        );
      }
      const next: BillDefinition = {
        ...check.output,
        updatedAt: nowIso(),
        version: current.version + 1,
      };
      await this.db.bills.put(next);
      return next;
    });
  }

  /** Soft tombstone (sync history survives), mirroring deleteTransaction. */
  async deleteBill(id: UUID): Promise<void> {
    await this.db.transaction("rw", this.db.bills, async () => {
      const current = await this.db.bills.get(id);
      if (!current) return;
      await this.db.bills.put({
        ...current,
        isDeleted: true,
        updatedAt: nowIso(),
        version: current.version + 1,
      });
    });
  }

  /**
   * Mark Paid (FR-BILL-02): one atomic step — dated expense transaction ON
   * the due date + nextDueDate advanced with month-end clamping. The
   * generated transaction links back via `billId`.
   */
  async markBillPaid(
    billId: UUID
  ): Promise<{ bill: BillDefinition; transaction: Transaction }> {
    return await this.db.transaction(
      "rw",
      [this.db.bills, this.db.transactions],
      async (): Promise<{ bill: BillDefinition; transaction: Transaction }> => {
        const bill = await this.db.bills.get(billId);
        if (!bill || bill.isDeleted) {
          throw new RecordNotFoundError("bill", billId);
        }

        const dueDate = bill.nextDueDate;
        const record: Transaction = {
          id: crypto.randomUUID(),
          createdAt: nowIso(),
          updatedAt: nowIso(),
          isDeleted: false,
          syncStatus: "local_only",
          version: 1,
          amountCents: bill.amountCents,
          type: "expense",
          date: dueDate,
          time: undefined,
          categoryId: bill.categoryId,
          note: bill.title,
          isRecurring: true,
          recurringFrequency: bill.frequency,
          billId,
        };
        await this.db.transactions.add(record);

        const advanced = advanceOccurrence(
          bill.nextDueDate,
          bill.frequency,
          Number(bill.nextDueDate.slice(8, 10))
        );
        const nextBill: BillDefinition = {
          ...bill,
          nextDueDate: advanced,
          updatedAt: nowIso(),
          version: bill.version + 1,
        };
        await this.db.bills.put(nextBill);

        return { bill: nextBill, transaction: { ...record } };
      }
    );
  }

  /** Skip (FR-BILL-03): dismissal recorded by advancing — no transaction. */
  async skipBillOccurrence(billId: UUID): Promise<BillDefinition> {
    return await this.db.transaction("rw", this.db.bills, async () => {
      const bill = await this.db.bills.get(billId);
      if (!bill || bill.isDeleted) {
        throw new RecordNotFoundError("bill", billId);
      }
      const next: BillDefinition = {
        ...bill,
        nextDueDate: advanceOccurrence(
          bill.nextDueDate,
          bill.frequency,
          Number(bill.nextDueDate.slice(8, 10))
        ),
        updatedAt: nowIso(),
        version: bill.version + 1,
      };
      await this.db.bills.put(next);
      return next;
    });
  }

  /**
   * Auto-log catch-up (FR-BILL-02 opt-in): materializes EVERY past-due
   * cycle for autoLog bills up to today, advancing as it goes. Iteration
   * cap keeps a corrupted definition from writing unbounded rows.
   */
  async materializeAutoLogBills(todayIso: string): Promise<Transaction[]> {
    validateWith("today", IsoDateSchema, todayIso);
    const created: Transaction[] = [];
    const bills = await this.getAllBills();

    for (const bill of bills) {
      if (!bill.autoLog) continue;
      let guard = 0;
      let cursor: BillDefinition | null =
        bill.nextDueDate <= todayIso ? bill : null;

      while (cursor !== null && guard < 60) {
        const { transaction, bill: advanced } = await this.markBillPaid(
          cursor.id
        );
        created.push(transaction);
        cursor = advanced.nextDueDate <= todayIso ? advanced : null;
        guard++;
      }
    }
    return created;
  }

  // --- Receipt attachments --------------------------------------------------

  /**
   * Binary-native attachment intake (I13, PRD FR-LOG-04): guards the
   * 5 MB ceiling and the jpeg/png/webp/heic whitelist with friendly typed
   * errors, links the blob row onto the owning transaction, and REPLACES
   * any prior attachment so no orphan blobs linger.
   */
  async attachReceipt(
    transactionId: UUID,
    file: Blob,
    mimeType: string
  ): Promise<ReceiptAttachment> {
    return await this.db.transaction(
      "rw",
      [this.db.receiptBlobs, this.db.transactions],
      async () => {
        const tx = await this.db.transactions.get(transactionId);
        if (!tx || tx.isDeleted) {
          throw new RecordNotFoundError("transaction", transactionId);
        }
        if (!isAllowedReceiptMime(mimeType)) {
          throw new UnsupportedReceiptMediaError(mimeType);
        }
        if (file.size > MAX_RECEIPT_BYTES) {
          throw new ReceiptTooLargeError(file.size);
        }

        if (tx.receiptId) {
          await this.db.receiptBlobs.delete(tx.receiptId); // replace, not orphan
        }

        const receipt: ReceiptAttachment = {
          id: crypto.randomUUID(),
          transactionId,
          mimeType,
          byteSize: file.size,
          createdAt: nowIso(),
          blob: file,
        };
        await this.db.receiptBlobs.add(receipt);

        await this.db.transactions.put({
          ...tx,
          receiptId: receipt.id,
          updatedAt: nowIso(),
          version: tx.version + 1,
        });
        return { ...receipt, blob: receipt.blob };
      }
    );
  }

  async getReceipt(receiptId: UUID): Promise<ReceiptAttachment | null> {
    return (await this.db.receiptBlobs.get(receiptId)) ?? null;
  }

  /** Removes the blob row and unlinks it from the owning transaction. */
  async deleteReceipt(receiptId: UUID): Promise<void> {
    await this.db.transaction(
      "rw",
      [this.db.receiptBlobs, this.db.transactions],
      async () => {
        const receipt = await this.db.receiptBlobs.get(receiptId);
        if (!receipt) return;
        await this.db.receiptBlobs.delete(receiptId);

        const owner = await this.db.transactions.get(receipt.transactionId);
        if (owner?.receiptId === receiptId) {
          const { receiptId: _unlink, ...rest } = owner;
          void _unlink;
          await this.db.transactions.put({
            ...rest,
            updatedAt: nowIso(),
            version: owner.version + 1,
          });
        }
      }
    );
  }

  // --- Currency re-denomination (issue #28, model a) ------------------------

  private currencyTables() {
    return [this.db.transactions, this.db.categories, this.db.budgets,
      this.db.bills, this.db.appSettings];
  }

  /** Cursor scans stop at the first nonzero amount and retain no row arrays. */
  private async hasCurrencyAmounts(): Promise<boolean> {
    if (await this.db.transactions.filter((row) => row.amountCents !== 0).first()) return true;
    if (await this.db.categories.filter((row) => (row.monthlyBudgetCapCents ?? 0) !== 0).first()) return true;
    if (await this.db.budgets.filter((row) =>
      row.totalBudgetCapCents !== 0 || (row.dailyBurnCapCents ?? 0) !== 0
    ).first()) return true;
    return (await this.db.bills.filter((row) => row.amountCents !== 0).first()) !== undefined;
  }

  async switchEmptyVaultCurrency(
    expected: CurrencyWriteContext,
    to: CurrencyCode
  ): Promise<AppSettingsRecord | null> {
    return this.db.transaction("rw", this.currencyTables(), async () => {
      const current = await this.db.appSettings.get(SETTINGS_ID);
      if (!current) throw new CurrencyConversionError("Settings are loading. Reopen the picker.");
      assertCurrencyContext(current, expected);
      if (current.currencyCode === to) return current;
      if (await this.hasCurrencyAmounts()) return null;
      const next = withLargeAmountThreshold(
        { ...current, currencyCode: to, currencyRevision: crypto.randomUUID() },
        resetCustomThresholdForEmptySwitch(current.largeAmountConfirmThresholdCents)
      );
      validateWith("currency settings", AppSettingsSchema, next);
      await this.db.appSettings.put(next);
      return next;
    });
  }

  /** Informational row counts, including tombstones, without retaining rows. */
  async getCurrencyAmountSummary(): Promise<CurrencyAmountSummary> {
    return this.db.transaction("r", this.currencyTables(), async () => {
      const [transactionCount, liveTransactionCount, categoryCapCount, budgetCount, billCount] = await Promise.all([
        this.db.transactions.count(),
        this.db.transactions.filter((row) => !row.isDeleted).count(),
        this.db.categories.filter((row) => row.monthlyBudgetCapCents !== undefined).count(),
        this.db.budgets.count(),
        this.db.bills.count(),
      ]);
      return { transactionCount, liveTransactionCount, categoryCapCount, budgetCount, billCount };
    });
  }

  /**
   * Read-only preview. Refuses a stale `from` so a tab that missed another
   * conversion cannot preview or confirm against the wrong denomination.
   */
  async previewCurrencyConversion(
    input: CurrencyConversionInput
  ): Promise<CurrencyConversionPreview> {
    assertSafeRate(input.rate);
    return this.db.transaction("r", this.currencyTables(), async () => {
      const current = await readSettingsRow(this.db);
      if (!current) {
        throw new CurrencyConversionError(
          "settings are not ready yet; reopen the picker and retry"
        );
      }
      if (current.currencyCode !== input.from) {
        throw new CurrencyConversionError(
          `the vault is on ${current.currencyCode}, not ${input.from}; refresh and retry`
        );
      }
      const rows = await this.readCurrencyRows();
      return buildCurrencyConversionPlan(
        input.from,
        input.to,
        input.rate,
        rows,
        currencySnapshot(rows, current.currencyRevision)
      ).preview;
    });
  }

  /**
   * One atomic re-denomination. Every amount-bearing row (tombstones and
   * archived/inactive rows included) is rewritten at `rate`, the settings
   * singleton flips currency in the same IndexedDB transaction, and the audit
   * records the confirmed preview. A throw anywhere aborts the whole batch.
   */
  async convertVaultCurrency(
    input: CurrencyConversionCommit
  ): Promise<CurrencyConversionResult> {
    assertSafeRate(input.rate);
    if (input.from === input.to) {
      throw new CurrencyConversionError(
        "choose a target currency different from the current one"
      );
    }

    return await this.db.transaction(
      "rw",
      [
        this.db.transactions,
        this.db.categories,
        this.db.budgets,
        this.db.bills,
        this.db.appSettings,
      ],
      async (): Promise<CurrencyConversionResult> => {
        let current = await this.db.appSettings.get(SETTINGS_ID);
        if (!current) {
          current = { ...DEFAULT_APP_SETTINGS, id: SETTINGS_ID };
          await this.db.appSettings.add(current);
        }
        if (current.currencyCode !== input.from) {
          throw new CurrencyConversionError(
            `the vault is on ${current.currencyCode}, not ${input.from}; refresh and retry`
          );
        }

        const rows = await this.readCurrencyRows();
        const snapshot = currencySnapshot(rows, current.currencyRevision);
        if (snapshot !== input.expectedSnapshot) {
          throw new CurrencyConversionError(
            "The vault changed since this preview. Refresh the preview and confirm again."
          );
        }
        const stamp = nowIso();
        const currencyRevision = crypto.randomUUID();
        const convert = prepareCurrencyConverter(input.rate);
        if (!convert) {
          throw new CurrencyConversionError("The conversion rate is invalid.");
        }
        const convertedThreshold = convertLargeAmountThreshold(
          current.largeAmountConfirmThresholdCents,
          convert
        );
        if (convertedThreshold.overflow) {
          throw new CurrencyConversionError(
            "large-amount confirmation threshold overflowed supported bounds"
          );
        }
        const { preview, convertedRows } = buildCurrencyConversionPlan(
          input.from, input.to, input.rate, rows, snapshot,
          { updatedAt: stamp, currencyRevision }
        );
        if (convertedRows.transactions.length > 0) {
          await this.db.transactions.bulkPut(convertedRows.transactions);
        }
        if (convertedRows.categories.length > 0) {
          await this.db.categories.bulkPut(convertedRows.categories);
        }
        if (convertedRows.budgets.length > 0) {
          await this.db.budgets.bulkPut(convertedRows.budgets);
        }
        if (convertedRows.bills.length > 0) {
          await this.db.bills.bulkPut(convertedRows.bills);
        }

        const audit: CurrencyConversionRecord = {
          from: input.from,
          to: input.to,
          rate: input.rate.text,
          convertedAt: stamp,
          transactionCount: preview.allTransactions.count,
          categoryCapCount: preview.categoryCaps.count,
          budgetCount: preview.budgets.count,
          billCount: preview.bills.count,
          totalBeforeCents: preview.totalBeforeCents,
          totalAfterCents: preview.totalAfterCents,
        };
        const nextSettings = withLargeAmountThreshold(
          {
            ...current,
            currencyCode: input.to,
            currencyRevision,
            lastCurrencyConversion: audit,
          },
          convertedThreshold.thresholdCents
        );
        const check = v.safeParse(AppSettingsSchema, nextSettings);
        if (!check.success) {
          throw new SchemaValidationError(
            "currency conversion settings",
            summarizeIssues(check.issues)
          );
        }
        await this.db.appSettings.put(nextSettings);

        return { settings: nextSettings, preview };
      }
    );
  }

  /** Every amount-bearing table read in one consistency scope. */
  private async readCurrencyRows(): Promise<CurrencySourceRows> {
    const [transactions, categories, budgets, bills] = await Promise.all([
      this.db.transactions.toArray(),
      this.db.categories.toArray(),
      this.db.budgets.toArray(),
      this.db.bills.toArray(),
    ]);
    return { transactions, categories, budgets, bills };
  }

  // --- Settings --------------------------------------------------------------

  /**
   * Fixed-row settings store (ADR-15/I04): first call seeds exactly one
   * `'app-settings'` row with the documented defaults (PRD FR-SET);
   * every later read merges nothing and never duplicates rows.
   */
  async getSettings(): Promise<AppSettingsRecord> {
    return await this.db.transaction("rw", this.db.appSettings, async () => {
      const existing = await readSettingsRow(this.db);
      if (existing) return existing;

      const seeded: AppSettingsRecord = {
        ...DEFAULT_APP_SETTINGS,
        id: SETTINGS_ID,
        currencyRevision: crypto.randomUUID(),
      };
      await this.db.appSettings.add(seeded);
      return seeded;
    });
  }

  /**
   * One settings-row merge + validation, shared by `updateSettings` and the
   * issue-#56 starter install so the two can never drift on defaults,
   * validation or the revision stamp. Defaults fill only a row that does not
   * exist yet; an existing row keeps every stored preference.
   */
  private mergeSettingsRow(
    current: AppSettingsRecord | undefined,
    patch: Partial<AppSettings>
  ): AppSettingsRecord {
    const merged = {
      ...(current ?? DEFAULT_APP_SETTINGS),
      ...patch,
      id: SETTINGS_ID,
    };
    const check = v.safeParse(AppSettingsSchema, merged);
    if (!check.success) {
      throw new SchemaValidationError(
        "settings update",
        summarizeIssues(check.issues)
      );
    }
    // Revisions belong to the repository, never to a patch (issue #28). A
    // legacy row without one keeps that shape; only a missing row gets a new
    // revision, exactly as `getSettings`'s first-boot seed does.
    return withLargeAmountThreshold(
      {
        ...merged,
        currencyRevision: current ? current.currencyRevision : crypto.randomUUID(),
      },
      merged.largeAmountConfirmThresholdCents
    );
  }

  /** Partial patch merge onto the singleton row; unknown values rejected. */
  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettingsRecord> {
    const tables = patch.currencyCode === undefined
      ? [this.db.appSettings] : this.currencyTables();
    return await this.db.transaction("rw", tables, async () => {
      await this.assertDraftCurrency();
      const current =
        (await this.db.appSettings.get(SETTINGS_ID)) ??
        (await this.getSettings());

      let next = this.mergeSettingsRow(current, patch);
      if (patch.currencyRevision !== undefined && patch.currencyRevision !== current.currencyRevision) {
        throw new CurrencyConversionError("Currency revisions are managed by the repository.");
      }
      if (next.currencyCode !== current.currencyCode) {
        if (await this.hasCurrencyAmounts()) {
          throw new CurrencyConversionError("Use the currency picker to convert stored amounts.");
        }
        next.currencyRevision = crypto.randomUUID();
        if (!Object.prototype.hasOwnProperty.call(patch, "largeAmountConfirmThresholdCents")) {
          next = withLargeAmountThreshold(
            next,
            resetCustomThresholdForEmptySwitch(current.largeAmountConfirmThresholdCents)
          );
        }
      }
      await this.db.appSettings.put(next);
      return next;
    });
  }

  // --- Vault (serialization layer — crypto envelope arrives Sprint 06) -------

  /**
   * Serializes the full dataset into the v4 snapshot plaintext payload
   * (TECH §5). Receipt blobs are base64-encoded TRANSIENTLY here — the sole
   * I13 exception, valid only inside the encrypted export artifact.
   */
  async createBackupSnapshot(): Promise<BackupSnapshotData> {
    const [categories, transactions, budgets, settingsRow, receiptRows] =
      await Promise.all([
        this.getAllCategoryNodes(),
        this.db.transactions.toArray(), // tombstones included: sync fidelity
        this.db.budgets.toArray(),
        this.getSettings(),
        this.db.receiptBlobs.toArray(),
      ]);

    const { id: _settingsId, ...settings } = settingsRow;
    void _settingsId;

    const receipts = [];
    for (const row of receiptRows) {
      receipts.push({
        receiptId: row.id,
        transactionId: row.transactionId,
        mimeType: row.mimeType,
        base64Data: await blobToBase64(row.blob),
      });
    }

    return {
      format: "auraspend-vault",
      version: "4.0",
      exportedAt: nowIso(),
      categories,
      transactions,
      budgets,
      settings,
      receipts,
    };
  }

  /**
   * Transactional replace-all restore: validates the payload FIRST, then
   * wipes and rewrites every store inside a single IndexedDB transaction —
   * a failed validation leaves current data untouched (FR-VLT-02).
   */
  async restoreFromSnapshot(data: BackupSnapshotData): Promise<boolean> {
    const validated = v.safeParse(BackupSnapshotSchema, data);
    if (!validated.success) {
      throw new SchemaValidationError(
        "backup snapshot",
        summarizeIssues(validated.issues)
      );
    }
    const snapshot = validated.output;
    const currencyRevision = crypto.randomUUID();

    await this.db.transaction(
      "rw",
      [
        this.db.transactions,
        this.db.categories,
        this.db.budgets,
        this.db.appSettings,
        this.db.receiptBlobs,
        this.db.bills,
      ],
      async () => {
        // Read BEFORE clearing: a consumed one-time offer or permanent audio
        // prompt decision in the current vault must survive a restore even when
        // the incoming backup predates it.
        const currentSettings = await this.db.appSettings.get(SETTINGS_ID);
        const currentSuggestion = currentSettings?.budgetSuggestion;
        const incomingSuggestion = snapshot.settings.budgetSuggestion;
        // Keep the recorded terminal outcome when either side has one; a
        // stale `offered` marker must never overwrite a resolved snapshot.
        const preservedSuggestion =
          currentSuggestion?.status === "resolved"
            ? currentSuggestion
            : incomingSuggestion?.status === "resolved"
              ? incomingSuggestion
              : isBudgetSuggestionConsumed(currentSuggestion)
                ? currentSuggestion
                : incomingSuggestion;
        const currentAudioPrompt = currentSettings?.audioTickPrompt;
        const incomingAudioPrompt = snapshot.settings.audioTickPrompt;
        const preservedAudioPrompt =
          snapshot.settings.audioTickEnabled &&
          incomingAudioPrompt?.status === "enabled"
            ? incomingAudioPrompt
            : (currentAudioPrompt ?? incomingAudioPrompt);

        await Promise.all([
          this.db.transactions.clear(),
          this.db.categories.clear(),
          this.db.budgets.clear(),
          this.db.appSettings.clear(),
          this.db.receiptBlobs.clear(),
          this.db.bills.clear(),
        ]);

        await this.db.categories.bulkPut(snapshot.categories.map((row) => ({ ...row, currencyRevision })));
        await this.db.transactions.bulkPut(snapshot.transactions.map((row) => ({ ...row, currencyRevision })));
        await this.db.budgets.bulkPut(snapshot.budgets.map((row) => ({ ...row, currencyRevision })));
        await this.db.appSettings.put({
          ...snapshot.settings,
          id: SETTINGS_ID,
          currencyRevision,
          ...(preservedSuggestion === undefined
            ? {}
            : { budgetSuggestion: preservedSuggestion }),
          ...(preservedAudioPrompt === undefined
            ? {}
            : { audioTickPrompt: preservedAudioPrompt }),
        });

        for (const entry of snapshot.receipts) {
          const bytes = base64ToBytes(entry.base64Data);
          await this.db.receiptBlobs.put({
            id: entry.receiptId,
            transactionId: entry.transactionId,
            mimeType: entry.mimeType,
            byteSize: bytes.byteLength,
            createdAt: nowIso(),
            blob: new Blob([bytes.buffer as ArrayBuffer]),
          });
        }
      }
    );

    return true;
  }

  /** Hard purge of every store — the FR-VLT-04 wipe primitive. */
  async clearAllData(): Promise<void> {
    await this.db.transaction(
      "rw",
      [
        this.db.transactions,
        this.db.categories,
        this.db.budgets,
        this.db.appSettings,
        this.db.receiptBlobs,
        this.db.bills,
      ],
      async () => {
        await Promise.all([
          this.db.transactions.clear(),
          this.db.categories.clear(),
          this.db.budgets.clear(),
          this.db.appSettings.clear(),
          this.db.receiptBlobs.clear(),
          this.db.bills.clear(),
        ]);
      }
    );
  }
}

