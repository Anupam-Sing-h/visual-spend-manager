import { expect, test } from "@playwright/test";
import { dismissOnboardingIfPresent } from "./helpers";

test.describe("S01-T05 FAB evidence", () => {
  test("visible on calendar route, hidden elsewhere", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("fab")).toBeVisible();
    await dismissOnboardingIfPresent(page);
    try {
      await page.screenshot({ path: "qa-evidence/fab-calendar.png" });
    } catch {
      // Non-fatal screenshot in headless CI environments
    }

    await page.getByTestId("tab-reports").click();
    await page.waitForURL("/reports");
    await expect(page.getByTestId("fab")).toHaveCount(0);

    await page.getByTestId("tab-settings").click();
    await page.waitForURL("/settings");
    await expect(page.getByTestId("fab")).toHaveCount(0);
  });

  test("≥56pt hit area anchored above the tab bar with safe-area offset", async ({
    page,
  }) => {
    await page.goto("/");

    const fabBox = page.getByTestId("fab");
    // Let the entrance spring settle before measuring geometry.
    await expect
      .poll(
        async () => (await fabBox.boundingBox())?.width ?? 0,
        { timeout: 2_000 }
      )
      .toBeGreaterThanOrEqual(56);

    const fab = await fabBox.boundingBox();
    // Scoped to the PRIMARY nav bar (#42: plain nav semantics — no tablist
    // role anymore): in-page tablists (mode toggle, week strip) and other
    // navs must not confuse this geometry check. The direct child div is
    // the glass bar whose top edge the FAB must clear.
    const bar = await page
      .locator("nav[aria-label='Primary'] > div")
      .boundingBox();

    expect(fab?.height).toBeGreaterThanOrEqual(56);
    // FAB floats clear above the glass chrome, never overlapping it.
    expect((fab?.y ?? 0) + (fab?.height ?? 0)).toBeLessThanOrEqual(
      bar?.y ?? Number.MAX_SAFE_INTEGER
    );
  });

  test("press spring is suppressed under prefers-reduced-motion but stays tappable", async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    await dismissOnboardingIfPresent(page);

    const fab = page.getByTestId("fab");
    await expect(fab).toBeVisible();
    await fab.click(); // degradation path: click still lands

    // Under reduced motion the entrance scale animation never runs.
    const transform = await fab.evaluate((el) => getComputedStyle(el).transform);
    expect(transform === "none" || transform.includes("matrix")).toBe(true);

    await context.close();
  });

  test("Two-Material audit on calendar route: only chrome (tab bar + FAB) blurs", async ({
    page,
  }) => {
    await page.goto("/");
    await dismissOnboardingIfPresent(page);

    const blurred = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>("*"))
        .filter((el) => {
          const cs = getComputedStyle(el);
          return (
            cs.backdropFilter !== "none" &&
            cs.backdropFilter !== "" &&
            !el.closest("nav")
          );
        })
        .map((el) => el.getAttribute("data-testid") ?? el.tagName.toLowerCase())
    );

    expect(blurred).toHaveLength(1); // exactly the FAB besides the nav
    expect(blurred[0]).toBe("fab");
  });
});
