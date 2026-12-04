import { create } from "zustand";
import {
  isCalendarViewMode,
  isValidIsoDate,
  isValidYearMonth,
  readViewPrefs,
  writeViewPrefs,
  type CalendarViewMode,
} from "@/lib/view-prefs";

export type { CalendarViewMode } from "@/lib/view-prefs";

/**
 * Drawer payloads travel with the open action so the store never accumulates
 * per-drawer bookkeeping fields. Entity data (transactions/categories) is
 * FORBIDDEN here — drawers re-read live state from the storage seam.
 */
export type ActiveDrawer =
  | { name: "quick-log"; prefillDate?: string; prefillCategoryId?: string }
  | { name: "day-detail"; date: string }
  | { name: "bill-detail"; billId: string }
  | { name: "edit-transaction"; transactionId: string; origin: "ledger" | "day" }
  | { name: "overspend"; month: string }
  | null;

/** Reports sub-tabs (S05-T01 · PRD §5 journey J3). Ephemeral — not persisted. */
export type ReportsTab = "overview" | "categories" | "trends";

export function isReportsTab(value: unknown): value is ReportsTab {
  return value === "overview" || value === "categories" || value === "trends";
}

/**
 * Donut tri-sync selection (S05-T04 · FR-RPT-02): ONE id shared by the
 * donut segment, its legend chip and its ranked-list row. Ephemeral.
 */
export type ReportsSegmentId = string;

interface AppStoreState {
  /** Visible month key YYYY-MM. Null until client hydration seeds it. */
  activeMonth: string | null;
  /** Selected day YYYY-MM-DD (grid tap target; week view selection). */
  activeDate: string | null;
  /** Persisted across reloads (FR-CAL-06) via localStorage view prefs. */
  viewMode: CalendarViewMode;
  activeDrawer: ActiveDrawer;
  subtreeFilterId: string | null;
  /** Active reports sub-tab — ONE source shared by all three sections. */
  reportsTab: ReportsTab;
  /** Donut ⇄ legend ⇄ ranked-list tri-sync selection (S05-T04). */
  reportsSegmentId: ReportsSegmentId | null;
  /**
   * Last Quick-Log landing (P1-05 log→land): date + monotonic stamp driving
   * the target cell's receive pulse. Ephemeral — never persisted, never an
   * entity (I10/I11: data stays in the repository).
   */
  lastLoggedAt: { date: string; at: number } | null;
  /** True while Month-view budget suggestion is claiming or actively offered. */
  budgetSuggestionBusy: boolean;
  budgetSuggestionCheckedKey: string | null;

  setActiveMonth: (month: string) => void;
  setActiveDate: (date: string) => void;
  setViewMode: (mode: CalendarViewMode) => void;
  openQuickLog: (prefillDate?: string, prefillCategoryId?: string) => void;
  openDayDetail: (date: string) => void;
  openBillDetail: (billId: string) => void;
  openTransactionEditor: (transactionId: string, origin: "ledger" | "day") => void;
  openOverspend: (month: string) => void;
  closeDrawer: () => void;
  setSubtreeFilter: (categoryId: string | null) => void;
  setReportsTab: (tab: ReportsTab) => void;
  setReportsSegment: (segmentId: ReportsSegmentId | null) => void;
  markLogged: (date: string) => void;
  setBudgetSuggestionBusy: (busy: boolean) => void;
  setBudgetSuggestionCheckedKey: (key: string | null) => void;

}

/**
 * Ephemeral UI state (ADR-04 · invariant I14). Fine-grained selectors only;
 * entity lists NEVER enter this store — data flows through the repository /
 * live seam (I10/I11). Guarded by the source-scan regression test in
 * useAppStore.test.tsx.
 */
export const useAppStore = create<AppStoreState>()((set, get) => ({
  activeMonth: null,
  activeDate: null,
  viewMode: "month",
  activeDrawer: null,
  subtreeFilterId: null,
  reportsTab: "overview",
  reportsSegmentId: null,
  lastLoggedAt: null,
  budgetSuggestionBusy: false,
  budgetSuggestionCheckedKey: null,

  setActiveMonth: (month) => {
    if (!isValidYearMonth(month)) return;
    set({ activeMonth: month });
    persistViewPrefs(get());
  },

  setActiveDate: (date) => {
    if (!isValidIsoDate(date)) return;
    // Selecting a date always realigns the visible month to it so the two
    // coordinates can never disagree after a week-strip or deep-link jump.
    set({ activeDate: date, activeMonth: date.slice(0, 7) });
    persistViewPrefs(get());
  },

  setViewMode: (mode) => {
    set({ viewMode: mode });
    persistViewPrefs(get());
  },

  openQuickLog: (prefillDate, prefillCategoryId) =>
    set(
      prefillDate || prefillCategoryId
        ? {
            activeDrawer: { name: "quick-log", prefillDate, prefillCategoryId },
          }
        : { activeDrawer: { name: "quick-log" } }
    ),

  openDayDetail: (date) =>
    set({
      activeDrawer: { name: "day-detail", date },
      activeDate: date,
      activeMonth: date.slice(0, 7),
    }),

  openBillDetail: (billId) =>
    set({ activeDrawer: { name: "bill-detail", billId } }),

  openTransactionEditor: (transactionId, origin) =>
    set({ activeDrawer: { name: "edit-transaction", transactionId, origin } }),

  openOverspend: (month) => set({ activeDrawer: { name: "overspend", month } }),

  closeDrawer: () => set({ activeDrawer: null }),
  setSubtreeFilter: (subtreeFilterId) => set({ subtreeFilterId }),
  setReportsTab: (reportsTab) => set({ reportsTab }),
  setReportsSegment: (reportsSegmentId) => set({ reportsSegmentId }),
  markLogged: (date) => {
    if (!isValidIsoDate(date)) return;
    set({ lastLoggedAt: { date, at: Date.now() } });
  },
  setBudgetSuggestionBusy: (budgetSuggestionBusy) => set({ budgetSuggestionBusy }),
  setBudgetSuggestionCheckedKey: (budgetSuggestionCheckedKey) =>
    set({ budgetSuggestionCheckedKey }),
}));

function persistViewPrefs(state: AppStoreState): void {
  writeViewPrefs({
    activeMonth: state.activeMonth,
    activeDate: state.activeDate,
    viewMode: state.viewMode,
  });
}

/** Clamp a selected day into `yearMonth` without changing its intent. */
function dateInMonth(dateIso: string, yearMonth: string): string {
  const day = Number(dateIso.slice(8, 10));
  const year = Number(yearMonth.slice(0, 4));
  const month = Number(yearMonth.slice(5, 7));
  const lastDay = new Date(year, month, 0).getDate();
  const clamped = Math.min(Math.max(day, 1), lastDay);
  return `${yearMonth}-${String(clamped).padStart(2, "0")}`;
}

/**
 * Client hydration entry (call once after mount): restores the last viewed
 * month/mode and derives a sane selected date (FR-CAL-06 persistence).
 * Never runs during prerender (I06).
 *
 * Month chevrons change `activeMonth` without moving the selected day (the
 * week position is deliberately untouched), so a persisted pair can disagree.
 * In Month view the visible month is authoritative; in Week view the selected
 * date is. Both paths end with a date inside the restored month.
 */
export function hydrateViewPrefs(todayIso: string): void {
  const prefs = readViewPrefs();
  const viewMode = isCalendarViewMode(prefs.viewMode) ? prefs.viewMode : "month";
  const storedDate =
    typeof prefs.activeDate === "string" && isValidIsoDate(prefs.activeDate)
      ? prefs.activeDate
      : null;
  const storedMonth =
    typeof prefs.activeMonth === "string" && isValidYearMonth(prefs.activeMonth)
      ? prefs.activeMonth
      : null;
  const todayMonth = todayIso.slice(0, 7);

  let month: string;
  let date: string;
  if (viewMode === "week" && storedDate !== null) {
    date = storedDate;
    month = storedDate.slice(0, 7);
  } else {
    month = storedMonth ?? (storedDate?.slice(0, 7) ?? todayMonth);
    if (storedDate !== null && storedDate.slice(0, 7) === month) {
      date = storedDate;
    } else if (storedDate !== null) {
      date = dateInMonth(storedDate, month);
    } else {
      date = month === todayMonth ? todayIso : `${month}-01`;
    }
  }

  useAppStore.setState({ activeMonth: month, activeDate: date, viewMode });
}
