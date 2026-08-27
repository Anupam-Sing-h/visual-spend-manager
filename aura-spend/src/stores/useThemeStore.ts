import { create } from "zustand";
import {
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
  isThemeMode,
  DEFAULT_ACCENT,
  ACCENT_STORAGE_KEY,
  isAccentColor,
} from "@/lib/theme-config";
import type { ThemeMode, AccentColor } from "@/types/models";

interface ThemeStoreState {
  theme: ThemeMode;
  accentColor: AccentColor;
  privacyShield: boolean;
  reduceTransparency: boolean;
  setTheme: (theme: ThemeMode) => void;
  setAccentColor: (accent: AccentColor) => void;
  setPrivacyShield: (enabled: boolean) => void;
  setReduceTransparency: (enabled: boolean) => void;
}

function readInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return DEFAULT_THEME; // prerender-safe (I06)
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    const fromDom = document.documentElement.dataset.theme as ThemeMode | undefined;
    if (isThemeMode(fromDom)) return fromDom;
    return isThemeMode(raw) ? raw : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function readInitialAccent(): AccentColor {
  if (typeof window === "undefined") return DEFAULT_ACCENT;
  try {
    const raw = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    const fromDom = document.documentElement.dataset.accent as AccentColor | undefined;
    if (isAccentColor(fromDom)) return fromDom;
    return isAccentColor(raw) ? raw : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

/**
 * Appearance state (ADR-04). Persistence to localStorage + `data-theme` /
 * `data-accent` / `data-reduce-transparency` attributes is owned by ThemeProvider effects.
 */
export const useThemeStore = create<ThemeStoreState>()((set) => ({
  theme: readInitialTheme(),
  accentColor: readInitialAccent(),
  privacyShield: false,
  reduceTransparency: false,
  setTheme: (theme) => set({ theme }),
  setAccentColor: (accentColor) => set({ accentColor }),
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

export function persistAccent(accent: AccentColor): void {
  try {
    window.localStorage.setItem(ACCENT_STORAGE_KEY, accent);
  } catch {
    // Private-mode failures degrade silently
  }
}
