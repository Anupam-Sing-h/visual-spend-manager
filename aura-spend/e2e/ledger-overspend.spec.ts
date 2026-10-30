import { expect, test } from "@playwright/test";
import { confirmCurrencyIfPresent, dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

test("ledger saves a 5-to-20 edit once, reports the budget crossing, and persists after reload (#21)", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  await page.getByTestId("kpi-budget-edit").click();
  await confirmCurrencyIfPresent(page, page.getByTestId("monthly-budget-edit"));
  await page.getByTestId("monthly-budget-edit").click();
  await page.getByTestId("monthly-budget-input").fill("10");
  await page.getByTestId("monthly-budget-save").click();
  await expect(page.getByTestId("monthly-budget-input")).toBeHidden();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByTestId("overspend-sheet")).toBeHidden();
  await expect(page.getByTestId("sheet-content")).toBeHidden();

  await openQuickLogDrawer(page);
  await page.getByTestId("key-5").click();
  await page.getByTestId("quick-log-save-button").click();
  await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 15000 });
  await page.goto("/ledger");
  const row = page.getByTestId("ledger-row-button");
  await expect(row).toHaveCount(1, { timeout: 15000 });
  await expect(row.getByTestId("ledger-row-amount")).toContainText("₹5.00");
  await row.click();
  const amount = page.getByTestId("edit-amount-display");
  await expect(amount).toHaveText("₹5");
  await amount.click();
  const keypad = page.getByTestId("edit-keypad");
  await keypad.getByTestId("key-backspace").click();
  await expect(amount).toHaveText("₹0");
  await keypad.getByTestId("key-2").click();
  await keypad.getByTestId("key-0").click();
  await expect(amount).toHaveText("₹20");
  await page.getByTestId("edit-save").click();
  await expect(page.getByTestId("edit-save")).toHaveCount(0, { timeout: 15000 });
  await expect(page.getByTestId("overspend-confirm")).toHaveCount(0);
  const notice = page.locator("[data-sonner-toast]").filter({ hasText: "over budget" });
  await expect(notice).toHaveCount(1, { timeout: 15000 });
  await expect(notice).toContainText("₹10.00");
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId("ledger-row-amount")).toContainText("₹20.00");

  await page.reload();
  await expect(row).toHaveCount(1, { timeout: 15000 });
  await expect(row.getByTestId("ledger-row-amount")).toContainText("₹20.00");
  await page.goto("/");
  await expect(page.getByTestId("kpi-chip")).toContainText("over", { timeout: 15000 });
  await expect(page.locator('[data-testid="day-cell"][data-today="true"]'))
    .toHaveAccessibleName(/spent .*20/);
});
