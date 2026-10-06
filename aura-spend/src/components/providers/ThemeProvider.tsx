"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import {
  persistTheme,
  persistAccent,
  useThemeStore,
} from "@/stores/useThemeStore";
import { THEMES, ACCENTS, THEME_CHROME_COLOR } from "@/lib/theme-config";
import type { ThemeMode, AccentColor } from "@/types/models";

/** Re-exported for consumer convenience; source of truth is theme-config. */
export {
  DEFAULT_THEME,
  THEMES,
  THEME_STORAGE_KEY,
  DEFAULT_ACCENT,
  ACCENTS,
  ACCENT_STORAGE_KEY,
} from "@/lib/theme-config";

interface ThemeContextValue {
  theme: ThemeMode;
  accent: AccentColor;
  setTheme: (theme: ThemeMode) => void;
  setAccent: (accent: AccentColor) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Store-backed theme engine. First-paint correctness is guaranteed by the
 * inline bootstrap in `src/app/layout.tsx` reading the same storage key
 * (TECH §10.3); the store hydrates from the DOM attribute, so state and
 * pre-paint visuals agree without flashing.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useThemeStore((s) => s.theme);
  const accent = useThemeStore((s) => s.accentColor);
  const setStoreTheme = useThemeStore((s) => s.setTheme);
  const setStoreAccent = useThemeStore((s) => s.setAccentColor);
  const reduceTransparency = useThemeStore((s) => s.reduceTransparency);

  // Reconcile with the pre-paint attribute on mount (bootstrap wrote it).
  useEffect(() => {
    const fromDom = document.documentElement.dataset.theme;
    if (fromDom && fromDom !== theme && THEMES.includes(fromDom as ThemeMode)) {
      setStoreTheme(fromDom as ThemeMode);
    }
    const accentFromDom = document.documentElement.dataset.accent;
    if (
      accentFromDom &&
      accentFromDom !== accent &&
      ACCENTS.includes(accentFromDom as AccentColor)
    ) {
      setStoreAccent(accentFromDom as AccentColor);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Apply + persist on every change (also runs once after hydration).
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    persistTheme(theme);
    // P0-10: browser/status-bar chrome follows the palette (legacy themes
    // keep the historical system blue — see THEME_CHROME_COLOR).
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    meta?.setAttribute("content", THEME_CHROME_COLOR[theme]);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.accent = accent;
    persistAccent(accent);
  }, [accent]);

  useEffect(() => {
    if (reduceTransparency) {
      document.documentElement.dataset.reduceTransparency = "true";
    } else {
      delete document.documentElement.dataset.reduceTransparency;
    }
  }, [reduceTransparency]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      accent,
      setTheme: setStoreTheme,
      setAccent: setStoreAccent,
    }),
    [theme, accent, setStoreTheme, setStoreAccent]
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within <ThemeProvider>");
  }
  return ctx;
}
