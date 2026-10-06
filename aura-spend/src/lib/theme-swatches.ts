import type { AccentColor, ThemeMode } from "@/types/models";

/**
 * Static mirror of the palette tokens in `src/app/globals.css` used by the
 * theme picker previews (P0-08). Previews render OTHER themes than the
 * active one, so they cannot read live CSS variables; instead this table is
 * kept honest by `src/test/theme-contrast.test.ts`, which parses
 * globals.css and fails if any value here drifts from the real tokens.
 */
export interface ThemeSwatch {
  canvas: string;
  card: string;
  textPrimary: string;
  textSecondary: string;
  hairline: string;
  /** Heat bands 1 → over, as rendered in the month grid. */
  heat: readonly [string, string, string, string];
  /** Resolved accent fill per accent choice, plus the ink placed on it. */
  accent: Record<AccentColor, { fill: string; on: string }>;
}

/** Legacy accents: one fill for every legacy theme, white on-accent. */
const LEGACY_ACCENTS: ThemeSwatch["accent"] = {
  emerald: { fill: "#10b981", on: "#ffffff" },
  violet: { fill: "#8b5cf6", on: "#ffffff" },
  cyan: { fill: "#06b6d4", on: "#ffffff" },
  amber: { fill: "#f59e0b", on: "#ffffff" },
};

const V2_LIGHT_ACCENTS: ThemeSwatch["accent"] = {
  emerald: { fill: "#047857", on: "#ffffff" },
  violet: { fill: "#6d28d9", on: "#ffffff" },
  cyan: { fill: "#0e7490", on: "#ffffff" },
  amber: { fill: "#a4520b", on: "#ffffff" },
};

const V2_DARK_ACCENTS: ThemeSwatch["accent"] = {
  emerald: { fill: "#10b981", on: "#022c22" },
  violet: { fill: "#a78bfa", on: "#2e1065" },
  cyan: { fill: "#22d3ee", on: "#083344" },
  amber: { fill: "#fbbf24", on: "#451a03" },
};

export const THEME_SWATCHES: Record<ThemeMode, ThemeSwatch> = {
  "aurora-sage": {
    canvas: "#0f1412",
    card: "#1a2420",
    textPrimary: "#f0fdf4",
    textSecondary: "#86efac",
    hairline: "rgba(255, 255, 255, 0.08)",
    heat: [
      "rgba(46, 125, 50, 0.1)",
      "rgba(46, 125, 50, 0.18)",
      "rgba(245, 127, 23, 0.16)",
      "rgba(211, 47, 47, 0.2)",
    ],
    accent: LEGACY_ACCENTS,
  },
  "twilight-slate": {
    canvas: "#0b0f19",
    card: "#131c2e",
    textPrimary: "#eef2ff",
    textSecondary: "#93c5fd",
    hairline: "rgba(255, 255, 255, 0.09)",
    heat: [
      "rgba(46, 125, 50, 0.1)",
      "rgba(46, 125, 50, 0.18)",
      "rgba(245, 127, 23, 0.16)",
      "rgba(211, 47, 47, 0.2)",
    ],
    accent: LEGACY_ACCENTS,
  },
  "frost-light": {
    canvas: "#f2f2f7",
    card: "#ffffff",
    textPrimary: "#1c1c1e",
    textSecondary: "#8e8e93",
    hairline: "#e5e5ea",
    heat: ["#f0f7f1", "#e8f5e9", "#fff8e1", "#ffebee"],
    accent: LEGACY_ACCENTS,
  },
  "oled-black": {
    canvas: "#000000",
    card: "#121212",
    textPrimary: "#ffffff",
    textSecondary: "#8e8e93",
    hairline: "#38383a",
    heat: [
      "rgba(46, 125, 50, 0.11)",
      "rgba(46, 125, 50, 0.2)",
      "rgba(245, 127, 23, 0.18)",
      "rgba(211, 47, 47, 0.22)",
    ],
    accent: LEGACY_ACCENTS,
  },
  porcelain: {
    canvas: "#f2f2f7",
    card: "#ffffff",
    textPrimary: "#1c1c1e",
    textSecondary: "#6c6c70",
    hairline: "#e5e5ea",
    heat: ["#e9f6ee", "#c9ecd7", "#f3cf7d", "#f3aba3"],
    accent: V2_LIGHT_ACCENTS,
  },
  sandstone: {
    canvas: "#f5f1ea",
    card: "#fffdf8",
    textPrimary: "#211c16",
    textSecondary: "#6b6158",
    hairline: "#e8e1d6",
    heat: ["#eef4e6", "#d3e8c6", "#f1cf80", "#f0aa9c"],
    accent: V2_LIGHT_ACCENTS,
  },
  evergreen: {
    canvas: "#0f1412",
    card: "#1a2420",
    textPrimary: "#eef5f1",
    textSecondary: "#a3b5ab",
    hairline: "rgba(255, 255, 255, 0.08)",
    heat: ["#1f3229", "#24493a", "#5a4a1c", "#9a3a33"],
    accent: V2_DARK_ACCENTS,
  },
  midnight: {
    canvas: "#0b0f19",
    card: "#131c2e",
    textPrimary: "#eef2ff",
    textSecondary: "#a0aec4",
    hairline: "rgba(255, 255, 255, 0.09)",
    heat: ["#17283a", "#1c3d44", "#51451f", "#8f3546"],
    accent: V2_DARK_ACCENTS,
  },
};
