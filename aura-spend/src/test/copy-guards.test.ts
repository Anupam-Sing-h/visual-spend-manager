import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Copy guards (Premium UX P0-06/07):
 *   - UI_DESIGN_SPEC §4.2: no emoji in production UI (lucide icons instead).
 *   - No absolute privacy claims the code can't back ("Fully Encrypted":
 *     only backup snapshots are AES-GCM encrypted; IndexedDB is not).
 * Scans shipped UI source only — tests and dev fixtures are exempt.
 */
const SRC = resolve(__dirname, "..");
const SCANNED = ["app", "components"];

function uiFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "dev" ? [] : uiFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const files = SCANNED.flatMap((d) => uiFiles(join(SRC, d)));

describe("UI copy guards", () => {
  it("scans a meaningful set of files", () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it("no emoji in production UI source", () => {
    // Emoji_Presentation = characters that render as colour emoji (💡, 🌿);
    // typographic symbols such as ↔ ✓ → stay allowed.
    const offenders = files.filter((f) =>
      /\p{Emoji_Presentation}/u.test(readFileSync(f, "utf8"))
    );
    expect(offenders.map((f) => f.slice(SRC.length))).toEqual([]);
  });

  it("no 'Fully Encrypted' claim", () => {
    const offenders = files.filter((f) => /fully encrypted/i.test(readFileSync(f, "utf8")));
    expect(offenders.map((f) => f.slice(SRC.length))).toEqual([]);
  });
});
