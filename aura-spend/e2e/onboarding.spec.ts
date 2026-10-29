import { expect, test, type Page } from "@playwright/test";
import { confirmCurrencyIfPresent, openQuickLogDrawer } from "./helpers";

async function openInvitation(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await expect(page.getByTestId("onboarding-flow")).toBeVisible({ timeout: 15000 });
}

async function saveFirstExpense(page: Page) {
  await page.getByTestId("onboarding-log-first").click();
  await expect(page.getByTestId("currency-confirmation")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("numpad")).toHaveCount(0);
  await expect(page.getByTestId("currency-confirm")).toHaveText("Use INR");
  await confirmCurrencyIfPresent(page, page.getByTestId("numpad"));
  await page.getByTestId("key-4").click();
  await page.getByTestId("key-2").click();
  await page.getByTestId("quick-log-save-button").click();
  await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 10000 });
}

/** Simulate an existing vault created before the two completion fields existed. */
async function removeFirstRunFlags(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open("AuraSpendDB");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("appSettings", "readwrite");
      const store = tx.objectStore("appSettings");
      const get = store.get("app-settings");
      get.onsuccess = () => {
        const row = get.result;
        delete row.onboardingCompletedAt;
        delete row.currencyConfirmedAt;
        store.put(row);
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }));
}

test.describe("#13 expense-first onboarding", () => {
  test("dismissal persists after reload without opening setup", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openInvitation(page);
    await expect(page.getByTestId("onboarding-flow")).toHaveJSProperty("tagName", "SECTION");
    await expect(page.getByRole("heading", { name: "Your spending, day by day." })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("welcome-mobile.png") });
    await page.getByTestId("onboarding-skip").click();
    await expect(page.getByTestId("onboarding-flow")).toBeHidden();
    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await expect(page.getByTestId("onboarding-flow")).toHaveCount(0);
    await expect(page.getByTestId("budget-ghost")).toHaveCount(0);
  });

  test("cancelling first expense keeps the invitation eligible after reload", async ({ page }) => {
    await openInvitation(page);
    await page.getByTestId("onboarding-log-first").click();
    await expect(page.getByTestId("currency-confirmation")).toBeVisible({ timeout: 15000 });
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("sheet-content")).toBeHidden();
    await page.reload();
    await expect(page.getByTestId("onboarding-flow")).toBeVisible({ timeout: 15000 });
  });

  test("first expense saves without a budget and survives reload on a neutral calendar", async ({ page }) => {
    await openInvitation(page);
    await saveFirstExpense(page);
    await expect(page.getByTestId("onboarding-flow")).toHaveCount(0);
    const today = page.locator('[data-testid="day-cell"][data-today="true"]');
    await expect(today).toHaveAccessibleName(/spent .*42/);
    await expect(today).toHaveClass(/heat-neutral/);
    await expect(page.getByTestId("kpi-chip")).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await expect(today).toHaveAccessibleName(/spent .*42/);
    await expect(today).toHaveClass(/heat-neutral/);
    await expect(page.getByTestId("onboarding-flow")).toHaveCount(0);
    await openQuickLogDrawer(page);
    await expect(page.getByTestId("currency-confirmation")).toHaveCount(0);
  });

  test("legacy financial history suppresses invitation and auto-confirms its currency", async ({ page }) => {
    await openInvitation(page);
    await saveFirstExpense(page);
    await removeFirstRunFlags(page);
    await page.reload();
    await expect(page.locator('[data-testid="day-cell"][data-today="true"]')).toHaveAccessibleName(/spent .*42/);
    await expect(page.getByTestId("onboarding-flow")).toHaveCount(0);
    await page.getByTestId("fab").click();
    await expect(page.getByTestId("numpad")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("currency-confirmation")).toHaveCount(0);
  });

  test("currency can be changed before entering the first amount", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openInvitation(page);
    await page.getByTestId("onboarding-log-first").click();
    await expect(page.getByTestId("currency-confirmation")).toBeVisible({ timeout: 15000 });
    await page.getByTestId("currency-change").click();
    await expect(page.getByTestId("currency-picker-embedded")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("currency-picker-mobile.png") });
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("currency-confirm")).toHaveText("Use INR");
    await expect(page.getByRole("dialog", { name: "Add expense" })).toBeVisible();
    await page.getByTestId("currency-change").click();
    await page.getByTestId("currency-option-USD").click();
    await expect(page.getByTestId("currency-confirm")).toHaveText("Use USD");
    await confirmCurrencyIfPresent(page, page.getByTestId("numpad"));
    await page.getByTestId("key-5").click();
    await page.getByTestId("quick-log-save-button").click();
    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 10000 });
    await expect(page.locator('[data-testid="day-cell"][data-today="true"]')).toHaveAccessibleName(/spent \$5/);
    await page.screenshot({ path: testInfo.outputPath("first-expense-mobile.png") });
    await page.reload();
    await expect(page.locator('[data-testid="day-cell"][data-today="true"]')).toHaveAccessibleName(/spent \$5/);
  });

  test("undoing the first expense does not restart onboarding after reload", async ({ page }) => {
    await openInvitation(page);
    await saveFirstExpense(page);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    const today = page.locator('[data-testid="day-cell"][data-today="true"]');
    await expect(today).toHaveAccessibleName(/no spending/);
    await page.reload();
    await expect(today).toHaveAccessibleName(/no spending/);
    await expect(page.getByTestId("onboarding-flow")).toHaveCount(0);
    await openQuickLogDrawer(page);
    await expect(page.getByTestId("currency-confirmation")).toHaveCount(0);
  });

  test("optional budget management saves only the viewed month", async ({ page }) => {
    await openInvitation(page);
    await page.getByTestId("onboarding-skip").click();
    const heading = page.getByTestId("month-header").getByRole("heading");
    const initialMonth = await heading.textContent();
    expect(initialMonth).toBeTruthy();
    await page.getByTestId("month-prev").click();
    await expect(heading).not.toHaveText(initialMonth!);
    const monthLabel = await heading.textContent();
    await page.getByTestId("kpi-budget-edit").click();
    await confirmCurrencyIfPresent(page, page.getByTestId("monthly-budget-edit"));
    await page.getByTestId("monthly-budget-edit").click();
    await expect(page.getByTestId("monthly-budget-input")).toHaveValue("");
    await page.getByTestId("monthly-budget-input").fill("125");
    await page.getByTestId("monthly-budget-save").click();
    await expect(page.getByTestId("monthly-budget-input")).toBeHidden();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.getByTestId("kpi-chip")).toContainText("left");
    await page.reload();
    await expect(heading).toHaveText(monthLabel!);
    await page.getByTestId("kpi-budget-edit").click();
    await page.getByTestId("monthly-budget-edit").click();
    await expect(page.getByTestId("monthly-budget-input")).toHaveValue("125");
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await page.getByTestId("month-next").click();
    await expect(heading).toHaveText(initialMonth!);
    await expect(page.getByTestId("kpi-chip")).toHaveCount(0);
    await page.getByTestId("kpi-budget-edit").click();
    await page.getByTestId("monthly-budget-edit").click();
    await expect(page.getByTestId("monthly-budget-input")).toHaveValue("");
  });
});
