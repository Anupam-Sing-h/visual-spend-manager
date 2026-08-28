import { describe, expect, it } from "vitest";

/**
 * Theme Contrast Audit (S07-T07 · PRD Audit #11 · WCAG 2.1 AA Compliance).
 * Validates text-primary, text-secondary, and accent against background canvas/cards
 * for all 4 curated themes (aurora-sage, twilight-slate, frost-light, oled-black).
 */

interface ThemePalette {
  name: string;
  bgCanvas: string;
  cardSolid: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
}

const PALETTES: ThemePalette[] = [
  {
    name: "aurora-sage",
    bgCanvas: "#0f1412",
    cardSolid: "#1a2420",
    textPrimary: "#f2f7f4",
    textSecondary: "#8ca398",
    accent: "#007AFF",
  },
  {
    name: "twilight-slate",
    bgCanvas: "#0e1117",
    cardSolid: "#171c24",
    textPrimary: "#f0f3f8",
    textSecondary: "#8b95a5",
    accent: "#007AFF",
  },
  {
    name: "frost-light",
    bgCanvas: "#f4f6f8",
    cardSolid: "#ffffff",
    textPrimary: "#0d131a",
    textSecondary: "#526071",
    accent: "#007AFF",
  },
  {
    name: "oled-black",
    bgCanvas: "#000000",
    cardSolid: "#111111",
    textPrimary: "#ffffff",
    textSecondary: "#888888",
    accent: "#007AFF",
  },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const srgb = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0]! + 0.7152 * srgb[1]! + 0.0722 * srgb[2]!;
}

function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hexToRgb(hex1));
  const l2 = relativeLuminance(hexToRgb(hex2));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("Theme Contrast Compliance (S07-T07 · Audit #11)", () => {
  for (const theme of PALETTES) {
    describe(`Theme: ${theme.name}`, () => {
      it("textPrimary meets WCAG AA (>= 4.5:1) on bgCanvas and cardSolid", () => {
        const ratioCanvas = contrastRatio(theme.textPrimary, theme.bgCanvas);
        const ratioCard = contrastRatio(theme.textPrimary, theme.cardSolid);

        expect(
          ratioCanvas,
          `${theme.name} textPrimary vs bgCanvas (${ratioCanvas.toFixed(2)}:1)`
        ).toBeGreaterThanOrEqual(4.5);

        expect(
          ratioCard,
          `${theme.name} textPrimary vs cardSolid (${ratioCard.toFixed(2)}:1)`
        ).toBeGreaterThanOrEqual(4.5);
      });

      it("textSecondary meets WCAG AA for UI/large text (>= 3.0:1) on canvas and cards", () => {
        const ratioCanvas = contrastRatio(theme.textSecondary, theme.bgCanvas);
        const ratioCard = contrastRatio(theme.textSecondary, theme.cardSolid);

        expect(
          ratioCanvas,
          `${theme.name} textSecondary vs bgCanvas (${ratioCanvas.toFixed(2)}:1)`
        ).toBeGreaterThanOrEqual(3.0);

        expect(
          ratioCard,
          `${theme.name} textSecondary vs cardSolid (${ratioCard.toFixed(2)}:1)`
        ).toBeGreaterThanOrEqual(3.0);
      });

      it("accent meets UI component contrast floor (>= 3.0:1) on canvas", () => {
        const ratio = contrastRatio(theme.accent, theme.bgCanvas);
        expect(
          ratio,
          `${theme.name} accent vs bgCanvas (${ratio.toFixed(2)}:1)`
        ).toBeGreaterThanOrEqual(3.0);
      });
    });
  }
});
