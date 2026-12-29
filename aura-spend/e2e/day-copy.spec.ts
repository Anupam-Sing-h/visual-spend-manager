import { expect, test, type Page } from "@playwright/test";
import { confirmCurrencyIfPresent, dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

/** Header copy and confirmed row deletion (#9). */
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
  await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
  await page.getByTestId("drawer-name").fill("Copy Coffee");
  await page.getByTestId("drawer-save").click();
  await expect(page.getByTestId("category-edit-drawer")).toBeHidden({
    timeout: 5000,
  });

  // Back to calendar, log $42.50 via the 2-tap flow (defaults to today).
  await page.getByTestId("tab-calendar").click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await openQuickLogDrawer(page);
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

  test("row deletion requires confirmation and Undo restores the row", async ({ page }) => {
    await seedDayWithOneLog(page);
    const rows = page.getByTestId("day-detail-row");
    await expect(rows).toHaveCount(1);
    await page.getByTestId("day-detail-delete").click();
    await expect(rows).toHaveCount(1);
    await page.getByRole("button", { name: "Keep it", exact: true }).click();
    await expect(rows).toHaveCount(1);
    await page.getByTestId("day-detail-delete").click();
    await page.getByRole("button", { name: "Confirm delete", exact: true }).click();
    await expect(rows).toHaveCount(0);
    await page
      .getByTestId("sheet-content")
      .getByRole("status")
      .getByRole("button", { name: "Undo", exact: true })
      .click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("42.50");
    await expect(page.getByTestId("copy-day-summary")).toBeVisible();
  });
});
