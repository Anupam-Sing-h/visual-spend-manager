import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AccentColor, ThemeMode } from "@/types/models";

/**
 * Shared CSS-token test helpers (extracted from theme-contrast.test.ts,
 * P1-03). Reads the REAL tokens from src/app/globals.css — no hand-copied
 * palettes. `@media` blocks (the P3 boost) are stripped for token
 * resolution: tests assert the sRGB fallbacks, which is what headless
 * Chromium and jsdom actually render.
 */

const RAW = readFileSync(resolve(__dirname, "../app/globals.css"), "utf8");

export const CSS_RAW = RAW;

/** Remove `@media … { … }` blocks (balanced braces) so flat parsing stays sound. */
export function stripMedia(css: string): string {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const at = css.indexOf("@media", i);
    if (at === -1) {
      out += css.slice(i);
      break;
    }
    out += css.slice(i, at);
    const open = css.indexOf("{", at);
    if (open === -1) break;
    let depth = 0;
    let j = open;
    while (j < css.length) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") {
        depth--;
        if (depth === 0) break;
      }
      j++;
    }
    i = j + 1;
  }
  return out;
}

const CSS = stripMedia(RAW);

export type Vars = Record<string, string>;

/** Collect `--name: value;` pairs from every rule whose selector matches. */
export function varsFor(selectorTest: (selector: string) => boolean): Vars {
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

export type Rgba = [number, number, number, number];

export function parseColor(value: string): Rgba {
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
export function over(fg: string, bg: string): Rgba {
  const [r, g, b, a] = parseColor(fg);
  const [br, bgG, bb] = parseColor(bg);
  return [
    r * a + br * (1 - a),
    g * a + bgG * (1 - a),
    b * a + bb * (1 - a),
    1,
  ];
}

export function luminance([r, g, b]: Rgba): number {
  const lin = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
}

export function ratio(a: Rgba, b: Rgba): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Contrast of `fg` drawn on `bg` (bg itself composited over `backdrop`). */
export function contrast(fg: string, bg: string, backdrop = bg): number {
  const bgSolid = over(bg, backdrop);
  const fgSolid = over(fg, `rgb(${bgSolid.slice(0, 3).join(",")})`);
  return +ratio(fgSolid, bgSolid).toFixed(2);
}

export const HEAT_KEYS = [
  "--heat-band-1-bg",
  "--heat-band-2-bg",
  "--heat-band-3-bg",
  "--heat-over-bg",
] as const;

/** Cascade: :root → theme block → legacy accent block → theme×accent block. */
export function resolveTokens(theme: ThemeMode, accent: AccentColor): Vars {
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
