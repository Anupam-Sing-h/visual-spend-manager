import { create } from "zustand";
import { DEFAULT_THEME, THEME_STORAGE_KEY, isThemeMode } from "@/lib/theme-config";
import type { ThemeMode } from "@/types/theme";

interface ThemeStoreState {
  theme: ThemeMode;
  privacyShield: boolean;
  reduceTransparency: boolean;
  setTheme: (theme: ThemeMode) => void;
  setPrivacyShield: (enabled: boolean) => void;
  setReduceTransparency: (enabled: boolean) => void;
}

function readInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return DEFAULT_THEME; // prerender-safe (I06)
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    // The pre-paint bootstrap already mirrored this onto <html>; trust it.
    const fromDom = document.documentElement.dataset.theme as ThemeMode | undefined;
    if (isThemeMode(fromDom)) return fromDom;
    return isThemeMode(raw) ? raw : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/**
 * Appearance state (ADR-04). Persistence to localStorage + `data-theme` /
 * `data-reduce-transparency` attributes is owned by ThemeProvider effects.
 */
export const useThemeStore = create<ThemeStoreState>()((set) => ({
  theme: readInitialTheme(),
  privacyShield: false,
  reduceTransparency: false,
  setTheme: (theme) => set({ theme }),
  setPrivacyShield: (privacyShield) => set({ privacyShield }),
  setReduceTransparency: (reduceTransparency) => set({ reduceTransparency }),
}));

export function persistTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private-mode failures degrade silently; dataset still applied.
  }
}
