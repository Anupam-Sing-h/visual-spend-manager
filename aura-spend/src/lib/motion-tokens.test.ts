import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PRESS_SCALE, dur, spring, tween } from "./motion";

/**
 * Motion token guard (Premium UX P1-01, roadmap §7.1): spring/tween
 * literals may live ONLY in `lib/motion.ts`. Scans shipped source;
 * tests and dev fixtures are exempt.
 */
const SRC = resolve(__dirname, "..");
const SCANNED = ["app", "components", "hooks", "lib", "stores", "utils"];

function srcFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "dev" ? [] : srcFiles(path);
    if (!/\.tsx?$/.test(name) || /\.test\.tsx?$/.test(name)) return [];
    // The token module itself is the single allowed home for literals.
    if (path.endsWith(`${join("lib", "motion.ts")}`)) return [];
    return [path];
  });
}

const files = SCANNED.flatMap((d) => srcFiles(join(SRC, d)));

describe("motion token guard", () => {
  it("scans a meaningful set of files", () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it("no spring literals outside lib/motion.ts", () => {
    const offenders = files.filter((f) => {
      const text = readFileSync(f, "utf8");
      return /stiffness|damping|type:\s*["']spring["']/.test(text);
    });
    expect(offenders.map((f) => f.slice(SRC.length))).toEqual([]);
  });

  it("locks the §7.1 token values", () => {
    expect(spring.press).toMatchObject({ type: "spring", stiffness: 500, damping: 30 });
    expect(spring.pill).toMatchObject({ type: "spring", stiffness: 400, damping: 34 });
    expect(tween.tree).toMatchObject({ duration: 0.18, ease: "easeOut" });
    expect(dur).toEqual({ press: 0.09, quick: 0.16, base: 0.24, roll: 0.32, slow: 0.36 });
    expect(PRESS_SCALE).toBe(0.97);
  });
});
