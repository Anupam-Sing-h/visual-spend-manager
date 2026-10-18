import { expect, test, type Page } from "@playwright/test";
import { dismissOnboardingIfPresent } from "./helpers";

/**
 * Day-Detail copy (P2-01 redirect).
 *
 * Tap already covers Log-here / View-day, so the only long-press capability
 * worth keeping — Copy total — ships as Day-Detail affordances instead: a
 * right-aligned header icon copies the day summary, and every row carries
 * an icon-only copy button. Clipboard access needs explicit grants.
 */
test.use({
  contextOptions: {
    permissions: ["clipboard-read", "clipboard-write"],
  },
});

async function seedDayWithOneLog(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);

  // Fresh vault needs a category: create one via the manager.
  await page.getByTestId("tab-categories").click();
  await page.waitForURL((url) => url.pathname === "/categories");
  await expect(page.getByTestId("manager-root")).toBeVisible();
  await page.getByTestId("categories-create-fab").click();
  await expect(page.getByTestId("category-edit-drawer")).toBeVisible();
  await page.getByTestId("drawer-name").fill("Copy Coffee");
  await page.getByTestId("drawer-save").click();
  await expect(page.getByTestId("category-edit-drawer")).toBeHidden({
    timeout: 5000,
  });

  // Back to calendar, log $42.50 via the 2-tap flow (defaults to today).
  await page.getByTestId("tab-calendar").click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await page.getByTestId("fab").click();
  await page.getByTestId("key-4").click();
  await page.getByTestId("key-2").click();
  await page.getByTestId("key-.").click();
  await page.getByTestId("key-5").click();
  const chipCount = await page.getByTestId("leaf-chip").count();
  if (chipCount > 0) {
    await page.getByTestId("leaf-chip").first().click();
  } else {
    await page.getByTestId("browse-toggle").click();
    await page.getByTestId("browse-parent").first().click();
    await page.getByTestId("browse-leaf").first().click();
  }
  await expect(page.getByTestId("sheet-content")).toBeHidden({
    timeout: 5000,
  });

  // Open today's Day Detail by tapping its cell.
  await page
    .locator('[data-testid="day-cell"][data-today="true"]')
    .click();
  await expect(page.getByTestId("sheet-content")).toBeVisible({
    timeout: 10000,
  });
}

test.describe("day-detail copy", () => {
  test("header icon copies the day summary with total", async ({ page }) => {
    await seedDayWithOneLog(page);

    await page.getByTestId("copy-day-summary").click();
    const pasted = await page.evaluate(() =>
      navigator.clipboard.readText()
    );
    // The 2-tap flow logs to the boot-seeded first leaf (Groceries) in the
    // vault default currency — match loosely across currency defaults.
    expect(pasted).toMatch(/Groceries · .*42\.50/);
    expect(pasted).toMatch(/Total spent · .*42\.50/);
  });

  test("row icon copies the single transaction", async ({ page }) => {
    await seedDayWithOneLog(page);

    await page.getByTestId("day-detail-copy").first().click();
    const pasted = await page.evaluate(() =>
      navigator.clipboard.readText()
    );
    // 2-tap logs carry no note: category · amount.
    expect(pasted).toMatch(/^Groceries · .*42\.50$/);
  });
});
