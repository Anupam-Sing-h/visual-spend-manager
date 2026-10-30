import { expect, test, type Page } from "@playwright/test";
import { dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

/** Header copy and confirmed row deletion (#9). */
test.use({
  contextOptions: {
    permissions: ["clipboard-read", "clipboard-write"],
  },
});

async function logOnce(page: Page) {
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
}

async function seedAndOpenWeek(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  await logOnce(page);

  await page.getByTestId("mode-week").click();
  await expect(page.getByTestId("week-strip")).toBeVisible();
  await expect(page.getByTestId("timeline-row").first()).toBeVisible({
    timeout: 10000,
  });
}

test.describe("week timeline copy", () => {
  test("header icon copies the day summary with total", async ({ page }) => {
    await seedAndOpenWeek(page);

    await page.getByTestId("timeline-copy-day").click();
    const pasted = await page.evaluate(() =>
      navigator.clipboard.readText()
    );
    // The 2-tap flow logs to the boot-seeded first leaf (Groceries).
    expect(pasted).toMatch(/Groceries · .*42\.50/);
    expect(pasted).toMatch(/Total spent · .*42\.50/);
  });

  test("row deletion requires confirmation and Undo restores the row", async ({ page }) => {
    await seedAndOpenWeek(page);
    const rows = page.getByTestId("timeline-row");
    await expect(rows).toHaveCount(1);
    await page.getByTestId("timeline-delete").click();
    await expect(rows).toHaveCount(1);
    await page.getByRole("button", { name: "Keep it", exact: true }).click();
    await expect(rows).toHaveCount(1);
    await page.getByTestId("timeline-delete").click();
    await page.getByRole("button", { name: "Confirm delete", exact: true }).click();
    await expect(rows).toHaveCount(0);
    await page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "Expense deleted" })
      .getByRole("button", { name: "Undo", exact: true })
      .click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("42.50");
    await expect(page.getByTestId("timeline-copy-day")).toBeVisible();
  });
});
