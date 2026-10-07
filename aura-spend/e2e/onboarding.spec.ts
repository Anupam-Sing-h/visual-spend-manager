import { expect, test, type Page } from "@playwright/test";

/**
 * P1-08 first-run onboarding (F9 · D7).
 *
 * Happy path: budget (keypad) → theme (live preview) → log-first opens
 * Quick-Log → saved expense lands on a heat-tinted cell, all within 30 s.
 * Skip path dismisses forever; returning vaults never see the flow.
 *
 * Fresh installs seed no categories, so the happy path reseeds the gate
 * (skip → create category via the manager → drop the settings row through
 * raw IndexedDB → reload) before walking the full flow.
 */

async function clearOnboardingFlag(page: Page) {
  await page.evaluate(() => {
    return new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("AuraSpendDB");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains("appSettings")) {
          resolve();
          return;
        }
        const tx = db.transaction("appSettings", "readwrite");
        tx.objectStore("appSettings").delete("app-settings");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    });
  });
  await page.reload({ waitUntil: "networkidle" });
  // Reload keeps the current route (/categories) — go back to the calendar.
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible({
    timeout: 15000,
  });
}

test.describe("P1-08 onboarding", () => {
  test("skip dismisses forever (returning user never sees it)", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await expect(page.getByTestId("onboarding-flow")).toBeVisible({
      timeout: 15000,
    });

    await page.getByTestId("onboarding-skip").click();
    await expect(page.getByTestId("onboarding-flow")).toBeHidden({
      timeout: 5000,
    });

    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await expect(page.getByTestId("onboarding-flow")).toHaveCount(0);
  });

  test("full path reaches a heat-tinted cell in under 30 s", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const started = Date.now();
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await expect(page.getByTestId("onboarding-flow")).toBeVisible({
      timeout: 15000,
    });

    // Setup: skip once, create a category, reopen the gate.
    await page.getByTestId("onboarding-skip").click();
    await expect(page.getByTestId("onboarding-flow")).toBeHidden({
      timeout: 5000,
    });
    await page.getByTestId("tab-categories").click();
    await page.waitForURL((url) => url.pathname === "/categories");
    await page.getByTestId("categories-create-fab").click();
    await page.getByTestId("drawer-name").fill("Onboard Coffee");
    await page.getByTestId("drawer-save").click();
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden({
      timeout: 5000,
    });
    await clearOnboardingFlag(page);
    await expect(page.getByTestId("onboarding-flow")).toBeVisible({
      timeout: 15000,
    });

    // Step 1 — monthly budget on the keypad.
    await page.getByTestId("key-5").click();
    await page.getByTestId("key-0").click();
    await page.getByTestId("key-0").click();
    await page.getByTestId("onboarding-budget-save").click();
    await expect(page.getByTestId("onboarding-step-theme")).toBeVisible({
      timeout: 5000,
    });

    // Step 2 — theme + accent with live preview.
    await page.getByTestId("onboarding-theme-midnight").click();
    await page.getByTestId("onboarding-accent-violet").click();
    await page.getByTestId("onboarding-theme-next").click();
    await expect(page.getByTestId("onboarding-step-expense")).toBeVisible({
      timeout: 5000,
    });

    // Step 3 — log the first expense (defaults to today).
    await page.getByTestId("onboarding-log-first").click();
    await expect(page.getByTestId("sheet-content")).toBeVisible({
      timeout: 10000,
    });
    await page.getByTestId("key-4").click();
    await page.getByTestId("key-2").click();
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

    // The budget calibrates the heatmap: today's cell is tinted, not neutral.
    const tinted = page.locator(
      '[data-testid="day-cell"].heat-band-1, [data-testid="day-cell"].heat-band-2, [data-testid="day-cell"].heat-band-3, [data-testid="day-cell"].heat-over'
    );
    await expect(tinted.first()).toBeVisible({ timeout: 10000 });
    expect(Date.now() - started).toBeLessThan(30_000);
  });
});
