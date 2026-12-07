import { expect, test, type Page } from "@playwright/test";
import {
  dismissOnboardingIfPresent,
  openQuickLogDrawer,
  waitForTaxonomySeed,
} from "./helpers";

async function readTodayExpenseCount(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("AuraSpendDB");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    try {
      return await new Promise<number>((resolve, reject) => {
        const tx = db.transaction("transactions", "readonly");
        const request = tx.objectStore("transactions").getAll();
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const rows = request.result as Array<{ isDeleted?: boolean; type?: string }>;
          resolve(rows.filter((row) => !row.isDeleted && row.type === "expense").length);
        };
      });
    } finally {
      db.close();
    }
  });
}

async function enterKeys(page: Page, keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    await page.getByTestId(`key-${key}`).click();
  }
}

test.describe("#20 threshold-gated large-amount confirmation", () => {
  test("below-threshold saves in one tap while at-threshold gates, cancels via Escape/Back, and persists on Confirm", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible({ timeout: 20000 });
    await dismissOnboardingIfPresent(page);
    await waitForTaxonomySeed(page);

    // Below INR default (₹10,000): saves immediately without confirmation.
    await openQuickLogDrawer(page);
    await enterKeys(page, ["4", "2", ".", "5", "0"]);
    await page.getByTestId("leaf-chip").first().click();
    await expect(page.getByTestId("large-amount-confirm")).toHaveCount(0);
    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 15000 });
    expect(await readTodayExpenseCount(page)).toBe(1);

    // At INR default (₹10,000): opens inline confirm; Escape returns to edit without saving.
    await openQuickLogDrawer(page);
    await enterKeys(page, ["1", "0", "0", "0", "0"]);
    await page.getByTestId("leaf-chip").first().click();

    await expect(page.getByTestId("large-amount-confirm")).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId("large-amount-confirm-amount")).toContainText("10,000.00");
    await expect(page.getByTestId("large-amount-confirm-cancel")).toBeFocused();
    expect(await readTodayExpenseCount(page)).toBe(1);

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("large-amount-confirm")).toHaveCount(0);
    await expect(page.getByTestId("sheet-content")).toBeVisible();
    await expect(page.getByTestId("amount-display")).toContainText("10000");

    // Re-trigger via explicit Save Expense -> Back to edit -> Confirm & Save.
    await page.getByTestId("quick-log-save-button").click();
    await expect(page.getByTestId("large-amount-confirm-category")).toHaveText("Uncategorized");
    await page.getByTestId("large-amount-confirm-cancel").click();
    await expect(page.getByTestId("large-amount-confirm")).toHaveCount(0);

    await page.getByTestId("leaf-chip").first().click();
    await expect(page.getByTestId("large-amount-confirm")).toBeVisible();
    await page.getByTestId("large-amount-confirm-save").click();

    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 15000 });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10000 });
    expect(await readTodayExpenseCount(page)).toBe(2);
  });

  test("Settings edits threshold, disables at 0, resets to default, and tracks currency switches", async ({
    page,
  }) => {
    await page.goto("/settings");
    await expect(page.getByTestId("settings-large-amount-value")).toContainText(
      /10,000\.00\s*\(Default\)/,
      { timeout: 15000 }
    );

    // Edit threshold to 250.
    await page.getByTestId("settings-large-amount-button").click();
    await page.getByTestId("settings-large-amount-input").fill("250");
    await page.getByTestId("settings-large-amount-save").click();
    await expect(page.getByTestId("settings-large-amount-value")).toContainText("250.00");

    // On Calendar: 249 saves directly, 250 requires confirmation.
    await page.getByTestId("tab-calendar").click();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({ timeout: 15000 });
    await dismissOnboardingIfPresent(page);
    await waitForTaxonomySeed(page);

    await openQuickLogDrawer(page);
    await enterKeys(page, ["2", "4", "9"]);
    await page.getByTestId("quick-log-save-button").click();
    await expect(page.getByTestId("large-amount-confirm")).toHaveCount(0);
    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 15000 });

    await openQuickLogDrawer(page);
    await enterKeys(page, ["2", "5", "0"]);
    await page.getByTestId("quick-log-save-button").click();
    await expect(page.getByTestId("large-amount-confirm")).toBeVisible();
    await page.getByTestId("large-amount-confirm-cancel").click();
    await expect(page.getByTestId("large-amount-confirm")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 10000 });

    // Disable with 0 -> 50000 saves without confirmation.
    await page.getByTestId("tab-settings").click();
    await expect(page.getByTestId("settings-large-amount-button")).toBeVisible({ timeout: 15000 });
    await page.getByTestId("settings-large-amount-button").click();
    await page.getByTestId("settings-large-amount-disable").click();
    await expect(page.getByTestId("settings-large-amount-value")).toHaveText("Off (0)");

    await page.getByTestId("tab-calendar").click();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({ timeout: 15000 });
    await openQuickLogDrawer(page);
    await enterKeys(page, ["5", "0", "0", "0", "0"]);
    await page.getByTestId("quick-log-save-button").click();
    await expect(page.getByTestId("large-amount-confirm")).toHaveCount(0);
    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 15000 });
    expect(await readTodayExpenseCount(page)).toBe(2);

    // Reset to default, then save custom 1000 and verify convertVaultCurrency scales it.
    await page.getByTestId("tab-settings").click();
    await expect(page.getByTestId("settings-large-amount-button")).toBeVisible({ timeout: 15000 });
    await page.getByTestId("settings-large-amount-button").click();
    await page.getByTestId("settings-large-amount-reset").click();
    await expect(page.getByTestId("settings-large-amount-value")).toContainText(
      /10,000\.00\s*\(Default\)/
    );

    await page.getByTestId("settings-large-amount-button").click();
    await page.getByTestId("settings-large-amount-input").fill("1000");
    await page.getByTestId("settings-large-amount-save").click();
    await expect(page.getByTestId("settings-large-amount-value")).toContainText("1,000.00");

    await page.getByTestId("settings-currency-button").click();
    await page.getByTestId("currency-option-USD").click();
    await expect(page.getByTestId("currency-rate-input")).toBeVisible({ timeout: 10000 });
    await page.getByTestId("currency-rate-input").fill("0.012");
    await expect(page.getByTestId("currency-convert-confirm")).toBeEnabled({ timeout: 10000 });
    await page.getByTestId("currency-convert-confirm").click();
    await expect(page.getByTestId("settings-current-currency")).toContainText("USD ($)", {
      timeout: 15000,
    });
    await expect(page.getByTestId("settings-large-amount-value")).toContainText("$12.00");
  });
});
