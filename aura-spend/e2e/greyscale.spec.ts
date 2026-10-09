import { expect, test, type Browser } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

/**
 * P1-03 greyscale check (§5.4 · @visual).
 *
 * The heat ramp must read in luminance, not hue: with `grayscale(1)` forced
 * on, the v2 themes' chrome (cells, rings, pills, chart tracks) has to stay
 * fully legible. Captures are review artifacts, NOT a pixel gate — the
 * automated proof lives in unit tests (monotonic luminance, steps ≥ 1.1:1,
 * totals ≥ 4.5:1 on every band, viz hues ≥ 3:1 vs card).
 *
 * Fresh vaults render empty states, so these shots cover chrome legibility;
 * data-seeded greyscale captures (lit heat bands, populated donut) unlock
 * with P1-08, which adds the first UI path that sets a monthly budget.
 *
 *   npx playwright test --grep @visual            # only baselines
 *   npx playwright test --grep-invert @visual      # everything else
 */
const ARTIFACT_DIR = path.join("qa-evidence", "greyscale");

const THEMES = ["porcelain", "sandstone", "evergreen", "midnight"] as const;

const ROUTES = [
  { route: "/", name: "calendar", ready: '[data-testid="calendar-header"]' },
  { route: "/reports", name: "reports", ready: '[data-testid="reports-header"]' },
] as const;

test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

test.describe("P1-03 greyscale check @visual", () => {
  test("v2 chrome stays legible with hue removed", async ({ browser }) => {
    test.setTimeout(180_000);
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }

    const produced: string[] = [];
    for (const theme of THEMES) {
      const context = await seedGreyscaleContext(browser, theme);
      const page = await context.newPage();
      for (const { route, name, ready } of ROUTES) {
        await page.goto(route, { waitUntil: "networkidle" });
        await expect(page.locator(ready)).toBeVisible({ timeout: 15000 });
        await page.waitForTimeout(500);
        // Strip hue the way a greyscale display (or colour-blind
        // simulation) would: luminance only.
        await page.addStyleTag({
          content: "html { filter: grayscale(1) !important; }",
        });
        await page.waitForTimeout(200);
        const file = path.join(ARTIFACT_DIR, `greyscale-${theme}-${name}.png`);
        await page.screenshot({ path: file });
        produced.push(file);
      }
      await context.close();
    }

    expect(produced).toHaveLength(THEMES.length * ROUTES.length);
    for (const file of produced) {
      expect(fs.existsSync(file), file).toBe(true);
      expect(fs.statSync(file).size, file).toBeGreaterThan(0);
    }
  });
});

/** Fresh vault + fixed month (2026-08) + pinned v2 theme, applied pre-paint. */
async function seedGreyscaleContext(browser: Browser, theme: string) {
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
