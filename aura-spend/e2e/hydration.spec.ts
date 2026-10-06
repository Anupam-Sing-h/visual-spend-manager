import { expect, test, type Browser } from "@playwright/test";

/**
 * P0-11 first-boot hydration (F15): the static export must hydrate with
 * zero React #418 mismatches and zero console/page errors on a true
 * first run (fresh storage, no seeded state) for every tab route.
 *
 * Baseline (Sep 29) captured two #418 errors; the SSR path since then is
 * ClientOnly-guarded on all data routes and renders no locale/date output
 * during prerender. This spec locks that in — any new mismatch fails it.
 */
const ROUTES = [
  "/",
  "/categories",
  "/reports",
  "/ledger",
  "/settings",
  "/settings/theme",
  "/settings/backup",
];

async function firstRunErrors(
  browser: Browser,
  route: string
): Promise<string[]> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text().slice(0, 300));
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${String(err).slice(0, 300)}`));
  await page.goto(route, { waitUntil: "domcontentloaded" });
  // Let hydration + live queries settle (Dexie, theme bootstrap, PWA).
  await page.waitForTimeout(2500);
  await context.close();
  return errors;
}

test.describe("P0-11 first-boot hydration", () => {
  test("zero console/page errors on first run for every route", async ({
    browser,
  }) => {
    for (const route of ROUTES) {
      const errors = await firstRunErrors(browser, route);
      expect(errors, `${route} first-run errors: ${errors.join(" | ")}`).toEqual([]);
    }
  });
});
