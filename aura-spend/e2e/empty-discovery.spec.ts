import { expect, test, type Page } from "@playwright/test";

/**
 * P1-09 fix: the drawer host lives in the shell layout, so the empty-state
 * "Log expense" CTAs open Quick-Log on EVERY route — not just `/`.
 * Regression: the host used to mount only on the calendar route, leaving
 * these CTAs flipping store state that nothing rendered.
 *
 * Fresh vaults show onboarding on `/` only; each test skips it once, then
 * exercises its route's empty state (boot seeding provides categories).
 */

async function skipOnboardingOnce(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await expect(page.getByTestId("onboarding-flow")).toBeVisible({
    timeout: 15000,
  });
  await page.getByTestId("onboarding-skip").click();
  await expect(page.getByTestId("onboarding-flow")).toBeHidden({
    timeout: 5000,
  });
}

test.describe("P1-09 empty-state discovery CTAs", () => {
  test("ledger true-empty CTA opens Quick-Log", async ({ page }) => {
    await skipOnboardingOnce(page);
    // No ledger tab exists — the ledger is reached via deep links.
    await page.goto("/ledger");
    await expect(page.getByTestId("ledger-view")).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId("ledger-empty-fresh")).toBeVisible({
      timeout: 15000,
    });
    await page.getByTestId("ledger-empty-first").click();
    await expect(page.getByTestId("sheet-content")).toBeVisible({
      timeout: 10000,
    });
  });

  test("reports locked-insights CTA opens Quick-Log", async ({ page }) => {
    await skipOnboardingOnce(page);
    await page.getByTestId("tab-reports").click();
    await page.waitForURL((url) => url.pathname === "/reports");
    await page.locator("#reports-tab-trends").click();
    await expect(page.getByTestId("trends-locked")).toBeVisible({
      timeout: 15000,
    });
    await page.getByTestId("trends-locked-log").click();
    await expect(page.getByTestId("sheet-content")).toBeVisible({
      timeout: 10000,
    });
  });

  test("categories zero-spend CTA opens Quick-Log", async ({ page }) => {
    await skipOnboardingOnce(page);
    await page.getByTestId("tab-categories").click();
    await page.waitForURL((url) => url.pathname === "/categories");
    await expect(page.getByTestId("categories-zero-spend")).toBeVisible({
      timeout: 15000,
    });
    await page.getByTestId("categories-zero-spend-log").click();
    await expect(page.getByTestId("sheet-content")).toBeVisible({
      timeout: 10000,
    });
  });
});
