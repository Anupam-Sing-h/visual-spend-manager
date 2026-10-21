import { expect, test, type Page } from "@playwright/test";
import { confirmCurrencyIfPresent, dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

/** Cap Food & Dining at ₹1 through the real edit drawer. */
async function capFoodAtOne(page: Page): Promise<void> {
  await page.goto("/categories");
  await expect(page.getByTestId("manager-root")).toBeVisible({ timeout: 15000 });
  await page.getByTestId("edit-Food & Dining").click();
  await expect(page.getByTestId("category-edit-drawer")).toBeVisible({ timeout: 10000 });
  await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
  await page.getByTestId("drawer-cap").fill("1");
  await page.getByTestId("drawer-save").click();
  await expect(page.getByTestId("category-edit-drawer")).toBeHidden({ timeout: 8000 });
}

/** Log ₹42.50 into Groceries. FAB lives on / only — hop there and back. */
async function logGroceriesExpense(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  await openQuickLogDrawer(page);
  await expect(page.getByTestId("sheet-content")).toBeVisible({ timeout: 10000 });
  for (const key of ["4", "2", ".", "5"]) {
    await page.getByTestId(`key-${key}`).click();
  }
  const toggle = page.getByTestId("browse-toggle");
  if ((await toggle.getAttribute("aria-pressed")) === "false") {
    await toggle.click();
  }
  await page.getByTestId("browse-parent").first().click();
  await page.getByTestId("browse-leaf").first().click();
  // Leaf select auto-saves — never touch quick-log-save-button (detaches mid-click).
  await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 8000 });
}

/** Over-budget month: Food capped at ₹1 with ₹42.50 of Groceries spend. */
async function seedOverspend(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  // ₹40 sits below the ₹42.50 seed spend, so the KPI chip reads "over".
  await page.getByTestId("kpi-budget-edit").click();
  await confirmCurrencyIfPresent(page, page.getByTestId("monthly-budget-edit"));
  await page.getByTestId("monthly-budget-edit").click();
  await page.getByTestId("monthly-budget-input").fill("40");
  await page.getByTestId("monthly-budget-save").click();
  await expect(page.getByTestId("monthly-budget-input")).toBeHidden();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByTestId("overspend-sheet")).toBeHidden();
  await capFoodAtOne(page);
  await logGroceriesExpense(page);
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible({ timeout: 15000 });
}

test.describe("overspend quick-adjust", () => {
  test("over chip opens the sheet with the driving category", async ({ page }) => {
    await seedOverspend(page);
    const chip = page.getByTestId("kpi-chip");
    await expect(chip).toContainText("over", { timeout: 15000 });
    await chip.click();
    const sheet = page.getByTestId("overspend-sheet");
    await expect(sheet).toBeVisible({ timeout: 10000 });
    await expect(sheet).toContainText("Food & Dining");
    await expect(page.getByTestId(/overspend-row-/).first()).toBeVisible();
  });

  test("raising the cap clears the sheet drivers live", async ({ page }) => {
    await seedOverspend(page);
    await expect(page.getByTestId("kpi-chip")).toContainText("over", { timeout: 15000 });
    await page.getByTestId("kpi-chip").click();
    await expect(page.getByTestId("overspend-sheet")).toBeVisible({ timeout: 10000 });
    await page.getByTestId(/overspend-edit-/).first().click();
    await page.getByTestId(/overspend-cap-/).first().fill("100");
    await page.getByTestId(/overspend-save-/).first().click();
    // The ₹1 Food cap rises to ₹100, so no parent is over-band anymore and
    // the live forest repaints the sheet empty — while the ₹40 month budget
    // still binds at KPI level (two-level semantics, by design).
    await expect(page.getByTestId("overspend-sheet")).toContainText("The month is over budget even though no root category target is exceeded", {
      timeout: 15000,
    });
    await expect(page.getByTestId("month-allocation")).toContainText("Root category targets exceed the month budget by");
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByTestId("overspend-sheet")).toBeHidden({ timeout: 10000 });
    // Dexie live propagation repaints the banner behind the closed sheet.
    await expect(page.getByTestId("kpi-chip")).toContainText("over", { timeout: 15000 });
  });

  test("uncapped spending is visible and editing the monthly budget clears its warning live", async ({ page }) => {
    await seedOverspend(page);
    await page.goto("/categories");
    await expect(page.getByTestId("manager-root")).toBeVisible({ timeout: 15000 });
    await page.getByTestId("edit-Food & Dining").click();
    await page.getByTestId("drawer-cap").fill("");
    await page.getByTestId("drawer-save").click();
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden({ timeout: 10000 });
    await page.goto("/");
    await expect(page.getByTestId("kpi-chip")).toContainText("over", { timeout: 15000 });
    await page.getByTestId("kpi-chip").click();
    await expect(page.getByTestId("uncapped-contributors")).toContainText("Food & Dining", { timeout: 15000 });
    await expect(page.getByTestId("monthly-budget-balance")).toContainText("over monthly budget");
    await page.getByTestId("monthly-budget-edit").click();
    await expect(page.getByTestId("monthly-budget-input")).toHaveValue("40");
    await page.getByTestId("monthly-budget-input").fill("100");
    await page.getByTestId("monthly-budget-save").click();
    await expect(page.getByTestId("monthly-budget-balance")).toContainText("left in monthly budget", { timeout: 15000 });
    await expect(page.getByTestId("uncapped-contributors")).toHaveCount(0);
    await expect(page.getByTestId("overspend-sheet")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByTestId("kpi-chip")).toContainText("left", { timeout: 15000 });
  });

  test("child-over-parent-under is visible and budget edits survive reload", async ({ page }) => {
    await seedOverspend(page);
    await page.goto("/categories");
    await page.getByTestId("edit-Food & Dining").click();
    await page.getByTestId("drawer-cap").fill("100");
    await page.getByTestId("drawer-save").click();
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden();
    await page.getByTestId("toggle-Food & Dining").click();
    await page.getByTestId("sub-row-Groceries").click();
    await page.getByTestId("drawer-cap").fill("1");
    await page.getByTestId("drawer-save").click();
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden();
    await expect(page.getByTestId("parent-card-Food & Dining")).toContainText("A sub-category is over its target.");
    await page.reload();
    await expect(page.getByTestId("attention-section")).toContainText("Food & Dining", { timeout: 15000 });
    await expect(page.getByTestId("parent-card-Food & Dining")).toContainText("A sub-category is over its target.");
    await page.goto("/");
    await page.getByRole("button", { name: "Manage month budget" }).click();
    await page.getByTestId("monthly-budget-edit").click();
    await expect(page.getByTestId("monthly-budget-input")).toHaveValue("40");
  });

  test("chip is keyboard-operable", async ({ page }) => {
    await seedOverspend(page);
    await expect(page.getByTestId("kpi-chip")).toContainText("over", { timeout: 15000 });
    await page.getByTestId("kpi-chip").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("overspend-sheet")).toBeVisible({ timeout: 10000 });
  });

  test("sheet lists drivers under reduced motion", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await seedOverspend(page);
    await expect(page.getByTestId("kpi-chip")).toContainText("over", { timeout: 15000 });
    await page.getByTestId("kpi-chip").click();
    await expect(page.getByTestId("overspend-sheet")).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId(/overspend-row-/).first()).toBeVisible();
    await context.close();
  });
});
