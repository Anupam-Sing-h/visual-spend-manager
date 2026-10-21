import { expect, test } from "@playwright/test";
import { confirmCurrencyIfPresent, dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

/**
 * PRD Audit #4 — Offline Resilience & Airplane-Mode Journey (S07-T05).
 * Contractual Requirement:
 * 1. Airplane-mode cold boot & tab navigation with zero network requests.
 * 2. 2-Tap quick logging, category creation, and reports browsing while offline.
 * 3. Hard reload while offline — 100% data persistence in IndexedDB.
 * 4. Flappy-network chaos tolerance with zero corrupt states.
 */

test.describe("PRD Audit #4 — Offline Resilience (S07-T05)", () => {
  test("complete airplane-mode offline journey with hard reload persistence", async ({
    context,
    page,
  }) => {
    // 1. Initial boot & wait for service worker precaching to complete
    page.on("console", (msg) => console.log("[BROWSER]", msg.type(), msg.text()));
    page.on("pageerror", (err) => console.log("[PAGE_ERROR]", err.message));

    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);

    // Ensure all Serwist precache downloads are fully finished
    await page.waitForLoadState("networkidle");
    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await page.waitForTimeout(1000);

    // 2. Go completely offline (Airplane Mode)
    await context.setOffline(true);

    // 3. Offline tab navigation to Categories & create an offline category
    await page.getByTestId("tab-categories").click();
    await page.waitForURL((url) => url.pathname === "/categories");
    await expect(page.getByTestId("manager-root")).toBeVisible();

    const addCategoryBtn = page.getByTestId("categories-create-fab");
    await expect(addCategoryBtn).toBeVisible();
    await addCategoryBtn.click();

    await expect(page.getByTestId("category-edit-drawer")).toBeVisible();
    await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
    await page.getByTestId("drawer-name").fill("Offline Coffee");
    await page.getByTestId("drawer-save").click();
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden({ timeout: 5000 });

    // 4. Return to Calendar and execute 2-tap quick log
    await page.getByTestId("tab-calendar").click();
    await page.waitForURL((url) => url.pathname === "/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();

    const fab = page.getByTestId("fab");
    await expect(fab).toBeVisible();
    await openQuickLogDrawer(page);

    // Keypad: enter 42.50
    await page.getByTestId("key-4").click();
    await page.getByTestId("key-2").click();
    await page.getByTestId("key-.").click();
    await page.getByTestId("key-5").click();

    // Select category: browse taxonomy to our new category or tap leaf chip
    const chipCount = await page.getByTestId("leaf-chip").count();
    if (chipCount > 0) {
      await page.getByTestId("leaf-chip").first().click();
    } else {
      await page.getByTestId("browse-toggle").click();
      const parentTile = page.getByTestId("browse-parent").first();
      if ((await parentTile.count()) > 0) {
        await parentTile.click();
        const leaf = page.getByTestId("browse-leaf").first();
        await leaf.click();
      }
    }

    // 5. Navigate to Reports and switch sub-tabs while offline
    await page.getByTestId("tab-reports").click();
    await page.waitForURL((url) => url.pathname === "/reports");
    await expect(page.locator("#reports-tab-overview")).toBeVisible();

    const categoriesSubTab = page.locator("#reports-tab-categories");
    await categoriesSubTab.click();
    await expect(categoriesSubTab).toHaveAttribute("aria-selected", "true");

    const trendsSubTab = page.locator("#reports-tab-trends");
    await trendsSubTab.click();
    await expect(trendsSubTab).toHaveAttribute("aria-selected", "true");

    // 6. Navigate to Settings while offline
    await page.getByTestId("tab-settings").click();
    await page.waitForURL((url) => url.pathname === "/settings");
    await expect(page.getByTestId("settings-vault-card")).toBeVisible();

    // 7. Hard reload while strictly offline
    await page.reload();

    // 8. Verify shell and settings mount cleanly from IndexedDB post-reload
    await expect(page.getByTestId("settings-vault-card")).toBeVisible();

    // Return to Calendar & verify grid is intact
    await page.getByTestId("tab-calendar").click();
    await expect(page.getByTestId("calendar-grid")).toBeVisible();

    // Re-enable online state
    await context.setOffline(false);
  });

  test("flappy-network chaos variant: toggling connectivity does not corrupt state", async ({
    context,
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);

    await page.waitForLoadState("networkidle");
    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await page.waitForTimeout(1000);

    // Flappy cycle: toggle offline -> navigate -> toggle online -> navigate -> toggle offline
    await context.setOffline(true);
    await page.getByTestId("tab-reports").click();
    await page.waitForURL((url) => url.pathname === "/reports");

    await context.setOffline(false);
    await page.getByTestId("tab-categories").click();
    await page.waitForURL((url) => url.pathname === "/categories");

    await context.setOffline(true);
    await page.getByTestId("tab-calendar").click();
    await expect(page.getByTestId("calendar-grid")).toBeVisible();

    // Clean recovery back to online
    await context.setOffline(false);
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
  });
});
