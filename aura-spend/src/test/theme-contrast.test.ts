import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ACCENTS, THEMES, V2_THEMES } from "@/lib/theme-config";
import { THEME_SWATCHES } from "@/lib/theme-swatches";
import type { AccentColor, ThemeMode } from "@/types/models";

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

const CSS = readFileSync(resolve(__dirname, "../app/globals.css"), "utf8");

type Vars = Record<string, string>;

/** Collect `--name: value;` pairs from every rule whose selector matches. */
function varsFor(selectorTest: (selector: string) => boolean): Vars {
  const out: Vars = {};
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = ruleRe.exec(CSS)) !== null) {
    const selectors = m[1]!
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split(",")
      .map((s) => s.trim());
    if (!selectors.some(selectorTest)) continue;
    const declRe = /(--[\w-]+)\s*:\s*([^;]+);/g;
    let d: RegExpExecArray | null;
    while ((d = declRe.exec(m[2]!)) !== null) out[d[1]!] = d[2]!.trim();
  }
  return out;
}

/** Cascade: :root → theme block → legacy accent block → theme×accent block. */
function resolveTokens(theme: ThemeMode, accent: AccentColor): Vars {
  const base = varsFor((s) => s === ":root");
  const themed = varsFor((s) => s === `:root[data-theme="${theme}"]`);
  const legacyAccent = varsFor((s) => s === `:root[data-accent="${accent}"]`);
  const pair = varsFor(
    (s) => s === `:root[data-theme="${theme}"][data-accent="${accent}"]`
  );
  const merged: Vars = { ...base, ...themed, ...legacyAccent, ...pair };
  const deref = (value: string, depth = 0): string => {
    const ref = /^var\((--[\w-]+)\)$/.exec(value);
    if (!ref || depth > 5) return value;
    return deref(merged[ref[1]!] ?? value, depth + 1);
  };
  return Object.fromEntries(
    Object.entries(merged).map(([k, v]) => [k, deref(v)])
  );
}

type Rgba = [number, number, number, number];

function parseColor(value: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgba) {
    const [r, g, b, a = "1"] = rgba[1]!.split(",").map((p) => p.trim());
    return [Number(r), Number(g), Number(b), Number(a)];
  }
  throw new Error(`Unparseable colour token: ${value}`);
}

/** Composite a (possibly translucent) colour over an opaque backdrop. */
function over(fg: string, bg: string): Rgba {
  const [r, g, b, a] = parseColor(fg);
  const [br, bgG, bb] = parseColor(bg);
  return [
    r * a + br * (1 - a),
    g * a + bgG * (1 - a),
    b * a + bb * (1 - a),
    1,
  ];
}

function luminance([r, g, b]: Rgba): number {
  const lin = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
}

function ratio(a: Rgba, b: Rgba): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Contrast of `fg` drawn on `bg` (bg itself composited over `backdrop`). */
function contrast(fg: string, bg: string, backdrop = bg): number {
  const bgSolid = over(bg, backdrop);
  const fgSolid = over(fg, `rgb(${bgSolid.slice(0, 3).join(",")})`);
  return +ratio(fgSolid, bgSolid).toFixed(2);
}

const HEAT_KEYS = [
  "--heat-band-1-bg",
  "--heat-band-2-bg",
  "--heat-band-3-bg",
  "--heat-over-bg",
] as const;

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
          expect(contrast(t[HEAT_KEYS[i]!]!, prev, card), `band ${i + 1} vs previous`).toBeGreaterThanOrEqual(1.08);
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
