"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { persistTheme, useThemeStore } from "@/stores/useThemeStore";
import { THEMES } from "@/lib/theme-config";
import type { ThemeMode } from "@/types/theme";

/** Re-exported for consumer convenience; source of truth is theme-config. */
export { DEFAULT_THEME, THEMES, THEME_STORAGE_KEY } from "@/lib/theme-config";

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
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
  const setStoreTheme = useThemeStore((s) => s.setTheme);
  const reduceTransparency = useThemeStore((s) => s.reduceTransparency);

  // Reconcile with the pre-paint attribute on mount (bootstrap wrote it).
  useEffect(() => {
    const fromDom = document.documentElement.dataset.theme;
    if (fromDom && fromDom !== theme && THEMES.includes(fromDom as ThemeMode)) {
      setStoreTheme(fromDom as ThemeMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Apply + persist on every change (also runs once after hydration).
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    persistTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (reduceTransparency) {
      document.documentElement.dataset.reduceTransparency = "true";
    } else {
      delete document.documentElement.dataset.reduceTransparency;
    }
  }, [reduceTransparency]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme: setStoreTheme }),
    [theme, setStoreTheme]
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
