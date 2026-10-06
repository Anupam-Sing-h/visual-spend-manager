import type { ThemeMode, AccentColor } from "@/types/models";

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
  // v2 palettes (Premium UX P0-01/02): AA-verified, additive.
  "porcelain",
  "sandstone",
  "evergreen",
  "midnight",
] as const satisfies readonly ThemeMode[];

export type ThemeName = (typeof THEMES)[number];

/** v2 palettes carry the AA-verified accent roles (theme-contrast.test). */
export const V2_THEMES = [
  "porcelain",
  "sandstone",
  "evergreen",
  "midnight",
] as const satisfies readonly ThemeMode[];

export function isV2Theme(theme: ThemeMode): boolean {
  return (V2_THEMES as readonly string[]).includes(theme);
}

/** Display names — single source for settings rows and the picker. */
export const THEME_LABELS: Record<ThemeMode, string> = {
  "aurora-sage": "Aurora Sage",
  "twilight-slate": "Twilight Slate",
  "frost-light": "Frost Light",
  "oled-black": "OLED Black",
  porcelain: "Porcelain",
  sandstone: "Sandstone",
  evergreen: "Evergreen",
  midnight: "Midnight",
};

/**
 * Browser/status-bar chrome colour (`<meta name="theme-color">`, P0-10).
 * Legacy themes keep the historical system blue so they look exactly as
 * before; v2 themes blend the chrome into their own canvas.
 */
export const LEGACY_THEME_COLOR = "#007AFF";
export const THEME_CHROME_COLOR: Record<ThemeMode, string> = {
  "aurora-sage": LEGACY_THEME_COLOR,
  "twilight-slate": LEGACY_THEME_COLOR,
  "frost-light": LEGACY_THEME_COLOR,
  "oled-black": LEGACY_THEME_COLOR,
  porcelain: "#f2f2f7",
  sandstone: "#f5f1ea",
  evergreen: "#0f1412",
  midnight: "#0b0f19",
};

export const DEFAULT_THEME: ThemeMode = "frost-light";

export const ACCENTS = [
  "emerald",
  "violet",
  "cyan",
  "amber",
] as const satisfies readonly AccentColor[];

export type AccentName = (typeof ACCENTS)[number];

export const DEFAULT_ACCENT: AccentColor = "emerald";

/** Shared with ThemeProvider persistence + inline bootstrap (TECH §10.3). */
export const THEME_STORAGE_KEY = "auraspend-theme";
export const ACCENT_STORAGE_KEY = "auraspend-accent";

export function isThemeMode(value: unknown): value is ThemeMode {
  return (
    typeof value === "string" &&
    (THEMES as readonly string[]).includes(value)
  );
}

export function isAccentColor(value: unknown): value is AccentColor {
  return (
    typeof value === "string" &&
    (ACCENTS as readonly string[]).includes(value)
  );
}
