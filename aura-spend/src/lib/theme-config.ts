import type { ThemeMode } from "@/types/theme";

/**
 * Plain (non-client) module so BOTH the server layout's inline pre-paint
 * bootstrap and client providers can consume these constants at build time.
 * Importing value-exports across the "use client" boundary would yield
 * client-reference proxies instead of raw values.
 */

export const THEMES = [
  "aurora-sage",
  "twilight-slate",
  "frost-light",
  "oled-black",
] as const satisfies readonly ThemeMode[];

export type ThemeName = (typeof THEMES)[number];

export const DEFAULT_THEME: ThemeMode = "aurora-sage";

/** Shared with ThemeProvider persistence + inline bootstrap (TECH §10.3). */
export const THEME_STORAGE_KEY = "auraspend-theme";

export function isThemeMode(value: unknown): value is ThemeMode {
  return (
    typeof value === "string" &&
    (THEMES as readonly string[]).includes(value)
  );
}
