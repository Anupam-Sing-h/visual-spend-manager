/**
 * View-preference persistence (S03-T01 · FR-CAL-06).
 *
 * localStorage carries ONLY presentation coordinates (visible month, mode,
 * selected date) — never entity data (PRD §3 pillar 5: entity data belongs
 * to the IndexedDB vault alone). All reads/writes are guarded: private-mode
 * or corrupted payloads degrade to defaults instead of throwing.
 */

export type CalendarViewMode = "month" | "week";

export interface ViewPrefs {
  activeMonth?: unknown;
  activeDate?: unknown;
  viewMode?: unknown;
}

/** Shared by the store's persistence calls (single key space). */
export const VIEW_PREFS_STORAGE_KEY = "auraspend-view-prefs";

const MONTH_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidYearMonth(value: string): boolean {
  return MONTH_PATTERN.test(value);
}

/** Shape check only — real-calendar semantics are the storage layer's job. */
export function isValidIsoDate(value: string): boolean {
  return DATE_PATTERN.test(value);
}

export function isCalendarViewMode(value: unknown): value is CalendarViewMode {
  return value === "month" || value === "week";
}

function canUseLocalStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function readViewPrefs(): ViewPrefs {
  if (!canUseLocalStorage()) return {};
  try {
    const raw = window.localStorage.getItem(VIEW_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    return parsed as ViewPrefs;
  } catch {
    return {};
  }
}

export function writeViewPrefs(prefs: {
  activeMonth: string | null;
  activeDate: string | null;
  viewMode: CalendarViewMode;
}): void {
  if (!canUseLocalStorage()) return;
  try {
    window.localStorage.setItem(
      VIEW_PREFS_STORAGE_KEY,
      JSON.stringify({
        activeMonth: prefs.activeMonth,
        activeDate: prefs.activeDate,
        viewMode: prefs.viewMode,
      })
    );
  } catch {
    // Quota/private-mode failures degrade silently — view state is ephemeral.
  }
}
