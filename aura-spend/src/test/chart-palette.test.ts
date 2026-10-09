import { describe, expect, it } from "vitest";
import { V2_THEMES } from "@/lib/theme-config";
import { VIZ_HEXES, vizVarForRank } from "@/lib/chartPalette";
import {
  CSS_RAW,
  contrast,
  luminance,
  parseColor,
  resolveTokens,
} from "./css-tokens";

/**
 * Data-viz palette audit (Premium UX P1-03, roadmap §5.5).
 *
 * Reads the REAL `--viz-*` tokens from globals.css per v2 theme and checks:
 *   - every hue ≥ 3:1 against its own card;
 *   - the eight hues sit in a tight luminance band (no hue dominates);
 *   - `VIZ_HEXES` mirrors the CSS vars (single source of truth);
 *   - legacy themes carry no `--viz-*` vars (frozen rendering).
 * Plus a sanity pass over the P3 boost block (valid OKLCH, sane ranges).
 */
describe("v2 data-viz hues read on their own card", () => {
  for (const theme of V2_THEMES) {
    it(`${theme}: all 8 hues ≥ 3:1 vs card`, () => {
      const t = resolveTokens(theme, "emerald");
      const card = t["--card-solid"]!;
      for (let n = 1; n <= 8; n++) {
        const hex = t[`--viz-${n}`]!;
        expect(hex, `${theme} --viz-${n} is a hex fallback`).toMatch(/^#[0-9a-f]{6}$/i);
        expect(contrast(hex, card), `${theme} viz-${n}/card`).toBeGreaterThanOrEqual(3);
      }
    });

    it(`${theme}: hues share one lightness band`, () => {
      const t = resolveTokens(theme, "emerald");
      const lums = Array.from({ length: 8 }, (_, i) =>
        luminance(parseColor(t[`--viz-${i + 1}`]!))
      );
      const spread = Math.max(...lums) - Math.min(...lums);
      expect(spread).toBeLessThan(0.06);
    });
  }

  it("VIZ_HEXES mirrors the CSS vars and rank mapping covers all eight", () => {
    const t = resolveTokens("porcelain", "emerald");
    expect([...VIZ_HEXES].map((h) => h.toUpperCase())).toEqual(
      Array.from({ length: 8 }, (_, i) => t[`--viz-${i + 1}`]!.toUpperCase())
    );
    for (let r = 0; r < 8; r++) {
      expect(vizVarForRank(r)).toBe(`var(--viz-${r + 1})`);
    }
    expect(vizVarForRank(8)).toBe("var(--viz-1)");
  });

  it("legacy themes carry no viz vars (frozen rendering)", () => {
    for (const theme of ["aurora-sage", "twilight-slate", "frost-light", "oled-black"] as const) {
      const t = resolveTokens(theme, "emerald");
      for (let n = 1; n <= 8; n++) {
        expect(t[`--viz-${n}`], `${theme} --viz-${n}`).toBeUndefined();
      }
    }
  });
});

describe("P3 boost block sanity", () => {
  it("declares valid OKLCH overrides inside @media (color-gamut: p3)", () => {
    expect(CSS_RAW).toContain("@media (color-gamut: p3)");
    const oklchRe = /--[\w-]+\s*:\s*oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/g;
    let m: RegExpExecArray | null;
    let count = 0;
    while ((m = oklchRe.exec(CSS_RAW)) !== null) {
      count++;
      const [, L, C, H] = m.map(Number);
      expect(L, "lightness 0..1").toBeGreaterThanOrEqual(0);
      expect(L, "lightness 0..1").toBeLessThanOrEqual(1);
      expect(C, "chroma sane").toBeLessThanOrEqual(0.37);
      expect(H, "hue 0..360").toBeGreaterThanOrEqual(0);
      expect(H, "hue 0..360").toBeLessThanOrEqual(360);
    }
    // 16 heat + 2 base accents + 6 per-accent accents + 8 viz = 32.
    expect(count).toBe(32);
  });
});
