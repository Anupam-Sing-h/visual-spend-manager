import { describe, expect, it } from "vitest";
import { ACCENTS, THEMES, V2_THEMES } from "@/lib/theme-config";
import { THEME_SWATCHES } from "@/lib/theme-swatches";
import type { AccentColor } from "@/types/models";
import {
  HEAT_KEYS,
  contrast,
  luminance,
  over,
  parseColor,
  resolveTokens,
} from "./css-tokens";

/**
 * Theme Contrast Audit (S07-T07 · PRD §8.4 · Premium UX P0-01/02).
 *
 * Reads the REAL tokens from src/app/globals.css (no hand-copied palette),
 * resolves them per theme × accent exactly as the cascade does, and checks
 * WCAG 2.x ratios:
 *   - v2 themes (porcelain, sandstone, evergreen, midnight): strict AA for
 *     every role and every accent.
 *   - legacy themes: kept visually frozen by owner decision, so their known
 *     shortfalls are recorded as exact snapshots (a regression guard, not an
 *     endorsement). Any change to a legacy value fails here on purpose.
 */

describe("globals.css parsing sanity", () => {
  it("finds a canvas, card and accent for every theme × accent", () => {
    for (const theme of THEMES) {
      for (const accent of ACCENTS) {
        const t = resolveTokens(theme, accent);
        expect(t["--bg-canvas"], `${theme} canvas`).toMatch(/^#/);
        expect(t["--card-solid"], `${theme} card`).toMatch(/^#/);
        expect(t["--accent-primary"], `${theme}/${accent}`).toMatch(/^#/);
        expect(t["--on-accent"], `${theme}/${accent} on-accent`).toMatch(/^#/);
      }
    }
  });

  it("legacy themes keep white on-accent and the historical accent fills", () => {
    const legacyFill: Record<AccentColor, string> = {
      emerald: "#10b981",
      violet: "#8b5cf6",
      cyan: "#06b6d4",
      amber: "#f59e0b",
    };
    for (const theme of THEMES.filter((t) => !(V2_THEMES as readonly string[]).includes(t))) {
      for (const accent of ACCENTS) {
        const t = resolveTokens(theme, accent);
        expect(t["--accent-primary"]).toBe(legacyFill[accent]);
        expect(t["--on-accent"]).toBe("#ffffff");
      }
    }
  });
});

describe("v2 themes — strict WCAG AA (P0-01/02)", () => {
  for (const theme of V2_THEMES) {
    describe(theme, () => {
      const t = resolveTokens(theme, "emerald");
      const canvas = t["--bg-canvas"]!;
      const card = t["--card-solid"]!;

      it("primary and secondary text ≥ 4.5:1 on canvas and card", () => {
        for (const key of ["--text-primary", "--text-secondary"]) {
          expect(contrast(t[key]!, canvas), `${key}/canvas`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(t[key]!, card), `${key}/card`).toBeGreaterThanOrEqual(4.5);
        }
      });

      it("budget semantic text ≥ 4.5:1 on card and on its own tint", () => {
        for (const tone of ["mint", "amber", "coral"]) {
          const fg = t[`--tint-${tone}-fg`]!;
          const bg = t[`--tint-${tone}-bg`]!;
          expect(contrast(fg, card), `${tone}/card`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(fg, bg, card), `${tone}/tint`).toBeGreaterThanOrEqual(4.5);
        }
      });

      it("sub-count chip ink reads on the hairline wash (#42)", () => {
        // The .chip-hairline remap in globals.css resolves --text-secondary
        // to the on-heat ink inside v2 hairline chips; light-palette secondary
        // misses AA there (porcelain 4.28:1).
        expect(
          contrast(t["--text-secondary-on-heat"]!, t["--hairline"]!, card),
          "on-heat ink/hairline",
        ).toBeGreaterThanOrEqual(4.5);
      });

      for (const accent of ACCENTS) {
        it(`${accent}: fill ≥ 3:1 on canvas, as text ≥ 4.5:1, on-accent ≥ 4.5:1`, () => {
          const a = resolveTokens(theme, accent);
          const fill = a["--accent-primary"]!;
          expect(contrast(fill, canvas), "fill/canvas").toBeGreaterThanOrEqual(3);
          expect(contrast(fill, canvas), "ink/canvas").toBeGreaterThanOrEqual(4.5);
          expect(contrast(fill, card), "ink/card").toBeGreaterThanOrEqual(4.5);
          expect(contrast(a["--on-accent"]!, fill), "on-accent/fill").toBeGreaterThanOrEqual(4.5);
        });
      }

      it("heat ramp is luminance-monotonic and every step is visible", () => {
        const dark = luminance(parseColor(card)) < 0.5;
        const lums = [card, ...HEAT_KEYS.map((k) => t[k]!)].map((c) =>
          luminance(over(c, card))
        );
        for (let i = 1; i < lums.length; i++) {
          if (dark) expect(lums[i]!, `step ${i} brighter`).toBeGreaterThan(lums[i - 1]!);
          else expect(lums[i]!, `step ${i} darker`).toBeLessThan(lums[i - 1]!);
        }
        for (let i = 0; i < HEAT_KEYS.length; i++) {
          const prev = i === 0 ? card : t[HEAT_KEYS[i - 1]!]!;
          // P1-03: every heat step must clear 1.1:1 (was 1.08 at P0).
          expect(contrast(t[HEAT_KEYS[i]!]!, prev, card), `band ${i + 1} vs previous`).toBeGreaterThanOrEqual(1.1);
        }
      });

      it("day totals, day numbers and the over-budget ring read on every band", () => {
        for (const key of HEAT_KEYS) {
          const band = t[key]!;
          expect(contrast(t["--text-primary"]!, band, card), `total on ${key}`).toBeGreaterThanOrEqual(4.5);
          const secondary = key === "--heat-band-1-bg" ? t["--text-secondary"]! : t["--text-secondary-on-heat"]!;
          expect(contrast(secondary, band, card), `day number on ${key}`).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(t["--heat-over-ring"]!, t["--heat-over-bg"]!, card), "ring/over").toBeGreaterThanOrEqual(3);
      });

      // P1-04 §5.1: accent-ink is the readable accent text on surfaces.
      for (const accent of ACCENTS) {
        it(`${accent}: accent-ink ≥ 4.5:1 on card and canvas`, () => {
          const a = resolveTokens(theme, accent);
          expect(a["--accent-ink"], "ink token present").toMatch(/^#/);
          expect(contrast(a["--accent-ink"]!, a["--card-solid"]!), `${accent} ink/card`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(a["--accent-ink"]!, a["--bg-canvas"]!), `${accent} ink/canvas`).toBeGreaterThanOrEqual(4.5);
        });
      }
    });
  }
});

describe("legacy themes — frozen snapshot (no visual change allowed)", () => {
  it("primary text stays ≥ 4.5:1 everywhere", () => {
    for (const theme of THEMES) {
      const t = resolveTokens(theme, "emerald");
      expect(contrast(t["--text-primary"]!, t["--bg-canvas"]!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["--text-primary"]!, t["--card-solid"]!)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("records the known accent shortfalls exactly (white on fill)", () => {
    const t = resolveTokens("frost-light", "emerald");
    const onFill = Object.fromEntries(
      ACCENTS.map((a) => {
        const r = resolveTokens("frost-light", a);
        return [a, contrast(r["--on-accent"]!, r["--accent-primary"]!)];
      })
    );
    expect(t["--text-secondary"]).toBe("#8e8e93");
    expect(onFill).toEqual({ emerald: 2.54, violet: 4.23, cyan: 2.43, amber: 2.15 });
  });
});

describe("picker swatches mirror globals.css (P0-08)", () => {
  for (const theme of THEMES) {
    it(`${theme} preview uses the real tokens`, () => {
      const s = THEME_SWATCHES[theme];
      const base = resolveTokens(theme, "emerald");
      expect(s.canvas).toBe(base["--bg-canvas"]);
      expect(s.card).toBe(base["--card-solid"]);
      expect(s.textPrimary).toBe(base["--text-primary"]);
      expect(s.textSecondary).toBe(base["--text-secondary"]);
      expect(s.hairline).toBe(base["--hairline"]);
      expect([...s.heat]).toEqual(HEAT_KEYS.map((k) => base[k]));
      for (const accent of ACCENTS) {
        const a = resolveTokens(theme, accent);
        expect(s.accent[accent]).toEqual({
          fill: a["--accent-primary"],
          on: a["--on-accent"],
        });
      }
    });
  }
});
