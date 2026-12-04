import { useLiveQuery } from "dexie-react-hooks";
import { liveQuery } from "dexie";
import type { ChromeSettingsSnapshot } from "@/stores/useChromeSettingsStore";
import type {
  AppSettingsRecord,
  BillDefinition,
  CategoryNode,
  CategoryTreeItem,
  Cents,
  MonthlyBudgetConfig,
  Transaction,
} from "@/types/models";
import { getDatabase } from "./DexieDatabase";
import { buildCategoryTree, fetchActiveCategories, fetchTransactionsByDate, fetchTransactionsByMonth, hasLiveExpenseCountAtLeast, readSettingsRow, summarizeDailySpend } from "./DexieRepository";
import { computeLeafShortcuts } from "@/utils/leafShortcuts";

export function subscribeChromeSettings(
  listener: (settings: ChromeSettingsSnapshot) => void
): { unsubscribe: () => void } {
  const subscription = liveQuery(async () => {
    const row = await getDatabase().appSettings.get("app-settings");
    return {
      hapticFeedbackEnabled: row?.hapticFeedbackEnabled ?? true,
      audioTickEnabled: row?.audioTickEnabled,
      privacyShieldEnabled: row?.privacyShieldEnabled ?? false,
    };
  }).subscribe({ next: listener, error: () => undefined });
  return { unsubscribe: () => subscription.unsubscribe() };
}

/**
 * Live-query seam (TECH §7, invariants I10/I11).
 *
 * This file is the ONLY reactive door between Dexie and React. Components
 * consume these hooks and never import `dexie`, the database class, or the
 * repository directly — enforced by an ESLint rule over `src/components/**`.
 *
 * Dexie's liveQuery re-runs the querier whenever an underlying table changes
 * — including writes arriving from OTHER connections/tabs to the same DB —
 * so no manual invalidation exists anywhere in the app.
 */

export function useLiveTransactionsByDate(
  dateStr: string
): Transaction[] | undefined {
  return useLiveQuery(
    () =>
      // Empty key = "not mounted yet" (closed drawers keep hooks alive per
      // React's rules-of-hooks); an empty slice beats a validation throw.
      dateStr === "" ? Promise.resolve([]) : fetchTransactionsByDate(getDatabase(), dateStr),
    [dateStr]
  );
}

export function useLiveTransactionsByMonth(
  yearMonth: string
): Transaction[] | undefined {
  return useLiveQuery(
    () =>
      yearMonth === ""
        ? Promise.resolve([])
        : fetchTransactionsByMonth(getDatabase(), yearMonth),
    [yearMonth]
  );
}

export function useLiveCategoryTree(
  monthYear?: string
): CategoryTreeItem[] | undefined {
  const month = monthYear ?? null;
  return useLiveQuery(() => buildCategoryTree(getDatabase(), month ?? undefined), [
    month,
  ]);
}

export function useLiveLeafShortcuts(limit = 6): CategoryNode[] | undefined {
  return useLiveQuery(async () => {
    const db = getDatabase();
    const [nodes, recentLogs] = await Promise.all([
      fetchActiveCategories(db),
      // headroom superset of the scorer's trailing-50 after tombstone filtering
      db.transactions.orderBy("date").reverse().limit(200).toArray(),
    ]);
    return computeLeafShortcuts(recentLogs, nodes, limit);
  }, [limit]);
}

export function useLiveAllTransactions(): Transaction[] | undefined {
  return useLiveQuery(async () => {
    const rows = await getDatabase()
      .transactions.orderBy("date")
      .reverse()
      .filter((r) => !r.isDeleted)
      .toArray();
    return rows;
  }, []);
}

export function useLiveDailySpend(
  yearMonth: string
): Record<string, Cents> | undefined {
  return useLiveQuery(
    () => summarizeDailySpend(getDatabase(), yearMonth),
    [yearMonth]
  );
}

export function useLiveDailySpendForMonths(
  yearMonths: readonly string[]
): Record<string, Cents> | undefined {
  const key = yearMonths.slice().sort().join(",");
  return useLiveQuery(async () => {
    if (!yearMonths.length) return {};
    const db = getDatabase();
    const result: Record<string, Cents> = {};
    for (const ym of yearMonths) {
      if (!ym) continue;
      const spend = await summarizeDailySpend(db, ym);
      Object.assign(result, spend);
    }
    return result;
  }, [key]);
}

/**
 * Bounded existence probe for the issue-#18 observation start: stops at the
 * first live expense dated today or earlier. Returns undefined while loading.
 */
export function useLiveHasExpenseThrough(
  todayIso: string
): boolean | undefined {
  return useLiveQuery(async () => {
    if (todayIso === "") return false;
    const row = await getDatabase()
      .transactions.where("date")
      .belowOrEqual(todayIso)
      .filter(
        (transaction) =>
          !transaction.isDeleted && transaction.type === "expense"
      )
      .first();
    return row !== undefined;
  }, [todayIso]);
}

/**
 * Bounded threshold probe for the issue-#23 audio-tick prompt: resolves
 * without scanning once `minCount` live expenses exist, or returns false when
 * disabled (`null`).
 */
export function useLiveHasExpenseCountAtLeast(
  minCount: number | null
): boolean | undefined {
  return useLiveQuery(
    () =>
      minCount === null
        ? Promise.resolve(false)
        : hasLiveExpenseCountAtLeast(getDatabase(), minCount),
    [minCount]
  );
}

/** Single-row-per-month budget read (heatmap/KPI calibration source). */
export function useLiveBudgetForMonth(
  yearMonth: string
): MonthlyBudgetConfig | undefined {
  return useLiveQuery(async () => {
    const rows = await getDatabase()
      .budgets.where("monthYear")
      .equals(yearMonth)
      .toArray();
    return rows.find((b) => !b.isDeleted);
  }, [yearMonth]);
}

/** Flat live category pool (badge lookups, pickers). Archived included. */
export function useLiveCategories(): CategoryNode[] | undefined {
  return useLiveQuery(() => fetchActiveCategories(getDatabase()), []);
}

/** Single live transaction (edit sheet). Null after load = not found. */
export function useLiveTransactionById(
  id: string | null
): Transaction | null | undefined {
  return useLiveQuery(async () => {
    if (id === null) return null;
    const row = await getDatabase().transactions.get(id);
    if (row === undefined || row.isDeleted) return null;
    return row;
  }, [id]);
}

/**
 * Active bill definitions in due-date order (S03-T13 projection input).
 * Tombstoned and deactivated definitions drop out reactively.
 */
export function useLiveActiveBills(): BillDefinition[] | undefined {
  return useLiveQuery(async () => {
    const rows = await getDatabase().bills.toArray();
    return rows
      .filter((b) => !b.isDeleted && b.isActive)
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }, []);
}

/** Single live bill definition (Bill Detail sheet). */
export function useLiveBillById(
  id: string | null
): BillDefinition | null | undefined {
  return useLiveQuery(async () => {
    if (id === null) return null;
    const row = await getDatabase().bills.get(id);
    if (row === undefined || row.isDeleted) return null;
    return row;
  }, [id]);
}

/** `undefined` while loading OR before first seeding; never a bare null. */
export function useLiveSettings(): AppSettingsRecord | undefined {
  return useLiveQuery(async () => {
    const row = await readSettingsRow(getDatabase());
    return row === null ? undefined : row;
  }, []);
}

/**
 * S04-T04 — live referencing-row count for the guided delete flow. Includes
 * tombstones BY DESIGN so the blocker sheet's number always matches what
 * `deleteCategoryNode` will enforce (guard parity).
 */
export function useLiveCategoryReferenceCount(
  categoryId: string | null
): number | undefined {
  return useLiveQuery(
    async () => {
      if (categoryId === null) return 0;
      const db = getDatabase();
      return await db.transactions.where("categoryId").equals(categoryId).count();
    },
    [categoryId]
  );
}
