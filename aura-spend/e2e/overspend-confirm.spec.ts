import { expect, test, type Page } from "@playwright/test";
import {
  confirmCurrencyIfPresent,
  dismissOnboardingIfPresent,
  openQuickLogDrawer,
} from "./helpers";

async function setMonthBudget(page: Page, amount: string): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  await page.getByTestId("kpi-budget-edit").click();
  await confirmCurrencyIfPresent(page, page.getByTestId("monthly-budget-edit"));
  await page.getByTestId("monthly-budget-edit").click();
  await page.getByTestId("monthly-budget-input").fill(amount);
  await page.getByTestId("monthly-budget-save").click();
  await expect(page.getByTestId("monthly-budget-input")).toBeHidden();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByTestId("overspend-sheet")).toBeHidden();
}

test.describe("saved overspend notice (#21)", () => {
  test("saves on the first tap, informs in one toast, and survives reload", async ({ page }) => {
    await setMonthBudget(page, "10");
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);
    await openQuickLogDrawer(page);
    await expect(page.getByTestId("sheet-content")).toBeVisible({ timeout: 10000 });

    for (const key of ["2", "0", "0"]) {
      await page.getByTestId(`key-${key}`).click();
    }
    await page.getByTestId("quick-log-save-button").click();
    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 10000 });
    await expect(page.getByTestId("overspend-confirm")).toHaveCount(0);
    const notice = page.locator("[data-sonner-toast]").filter({ hasText: "over budget" });
    await expect(notice).toHaveCount(1, { timeout: 10000 });
    await expect(notice).toContainText("200.00");
    await expect(notice.getByRole("button", { name: "Undo", exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("kpi-chip")).toContainText("over", { timeout: 15000 });
    const todayCell = page.locator('[data-testid="day-cell"][data-today="true"]');
    await expect(todayCell).toHaveAccessibleName(/spent .*200/);
    await expect(todayCell).not.toHaveAccessibleName(/400/);
  });
});
