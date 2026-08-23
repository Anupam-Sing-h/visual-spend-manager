import { create } from "zustand";

export type DrawerName = "quick-log" | "day-detail" | null;

interface AppStoreState {
  /** Selected calendar date, YYYY-MM-DD. Null until a client sets it. */
  activeDate: string | null;
  drawer: DrawerName;
  subtreeFilterId: string | null;
  setActiveDate: (date: string) => void;
  openDrawer: (drawer: Exclude<DrawerName, null>) => void;
  closeDrawer: () => void;
  setSubtreeFilter: (categoryId: string | null) => void;
}

/**
 * Ephemeral UI state (ADR-04). Fine-grained selectors only — never store
 * entity lists here; entity data flows through the repository/live seam.
 */
export const useAppStore = create<AppStoreState>()((set) => ({
  activeDate: null,
  drawer: null,
  subtreeFilterId: null,
  setActiveDate: (date) => set({ activeDate: date }),
  openDrawer: (drawer) => set({ drawer }),
  closeDrawer: () => set({ drawer: null }),
  setSubtreeFilter: (subtreeFilterId) => set({ subtreeFilterId }),
}));
