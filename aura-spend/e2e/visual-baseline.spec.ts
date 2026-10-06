import { expect, test, type Browser } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

/**
 * P0-13 visual baseline (F13-era evidence, @visual).
 *
 * Captures the route chrome in every theme as a review artifact — NOT a
 * pixel gate (fonts differ by OS, so exact bytes are not asserted).
 * Run at the end of every phase:
 *   npx playwright test --grep @visual            # only baselines
 *   npx playwright test --grep-invert @visual      # everything else
 *
 * Determinism: a FIXED month coordinate (2026-08) is seeded via
 * localStorage before first paint, so month labels/KPI/projections never
 * depend on the run date. Fresh vault per theme (empty states render
 * deterministically). Verification: the full artifact set exists.
 */
const ARTIFACT_DIR = path.join("qa-evidence", "visual-baseline");

// 4 legacy themes (must stay identical) + 4 v2 themes (P0-01/02).
const THEMES = [
  "aurora-sage",
  "twilight-slate",
  "frost-light",
  "oled-black",
  "porcelain",
  "sandstone",
  "evergreen",
  "midnight",
] as const;

const ROUTES = [
  { route: "/", name: "calendar", ready: '[data-testid="calendar-header"]' },
  { route: "/categories", name: "categories", ready: '[data-testid="manager-root"]' },
  { route: "/reports", name: "reports", ready: '[data-testid="reports-header"]' },
  { route: "/ledger", name: "ledger", ready: '[data-testid="ledger-view"]' },
  { route: "/settings", name: "settings", ready: '[data-testid="settings-vault-card"]' },
] as const;

test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

test.describe("P0-13 visual baseline @visual", () => {
  test("artifact set: fixed month × all themes", async ({ browser }) => {
    test.setTimeout(300_000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

    const produced: string[] = [];
    for (const theme of THEMES) {
      const context = await seedBaselineContext(browser, theme);
      const page = await context.newPage();
      for (const { route, name, ready } of ROUTES) {
        await page.goto(route, { waitUntil: "networkidle" });
        await expect(page.locator(ready)).toBeVisible({ timeout: 15000 });
        // Let live queries + theme tokens settle before the shot.
        await page.waitForTimeout(500);
        const file = path.join(ARTIFACT_DIR, `baseline-${theme}-${name}.png`);
        await page.screenshot({ path: file });
        produced.push(file);
      }
      await context.close();
    }

    // The gate: the FULL set exists and is non-empty.
    expect(produced).toHaveLength(THEMES.length * ROUTES.length);
    for (const file of produced) {
      expect(fs.existsSync(file), file).toBe(true);
      expect(fs.statSync(file).size, file).toBeGreaterThan(0);
    }
  });
});

/** Fresh vault + fixed month (2026-08) + pinned theme, applied pre-paint. */
async function seedBaselineContext(browser: Browser, theme: string) {
  const context = await browser.newContext();
  await context.addInitScript(
    ({ themeInner }: { themeInner: string }) => {
      window.localStorage.setItem(
        "auraspend-view-prefs",
        JSON.stringify({
          activeMonth: "2026-08",
          activeDate: "2026-08-14",
          viewMode: "month",
        })
      );
      window.localStorage.setItem("auraspend-theme", themeInner);
    },
    { themeInner: theme }
  );
  return context;
}
