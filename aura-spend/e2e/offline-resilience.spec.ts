import { expect, test, type Page } from "@playwright/test";
import { confirmCurrencyIfPresent, dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

// Offline emulation can fire a spurious `online` event while a navigation is
// in flight. Serwist's reloadOnOnline handler answers it with location.reload(),
// which races the navigation and can leave the previous route loaded. The init
// script registers this listener before app scripts, so stopImmediatePropagation
// runs first. Use only in tests that navigate while offline; the flappy-network
// test waits for the reload itself.
async function blockSpuriousOnlineEvents(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.addEventListener("online", (event) => event.stopImmediatePropagation(), true);
  });
}

test.describe("PRD Audit #4 — Offline Resilience (S07-T05)", () => {
  test("saved expense survives offline hard navigation and reload on cached routes", async ({ context, page }) => {
    await blockSpuriousOnlineEvents(page);
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);
    await page.getByTestId("fab").click();
    await expect(page.getByTestId("currency-confirmation")).toBeVisible();
    await page.getByTestId("currency-change").click();
    await page.getByTestId("currency-option-USD").click();
    await expect(page.getByTestId("currency-confirm")).toHaveText("Use USD");
    await page.getByTestId("currency-confirm").click();
    await expect(page.getByTestId("numpad")).toBeVisible();
    for (const key of ["1", "7", ".", "8", "3"]) {
      await page.getByTestId(`key-${key}`).click();
    }
    await page.getByTestId("quick-log-save-button").click();
    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 15000 });

    await page.goto("/ledger");
    const row = page.getByTestId("ledger-row-button");
    await expect(row).toHaveCount(1, { timeout: 15000 });
    await expect(row.getByTestId("ledger-row-amount")).toContainText("17.83");
    await page.reload();
    await expect(row).toHaveCount(1, { timeout: 15000 });
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");

    const routes = [
      ["/categories", "manager-root"],
      ["/reports", "reports-header"],
      ["/ledger", "ledger-view"],
    ] as const;
    for (const [route, ready] of routes) {
      await page.goto(route);
      await expect(page.getByTestId(ready)).toBeVisible();
    }

    await context.setOffline(true);
    try {
      // The pinned Chromium can reset its emulated navigator state during navigation.
      await page.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, "onLine", {
          configurable: true,
          get: () => false,
        });
      });
      for (const [route, ready] of routes) {
        await page.goto(route);
        expect(await page.evaluate(() => navigator.onLine)).toBe(false);
        await expect(page).toHaveURL(new RegExp(`${route}$`));
        await expect(page.getByTestId("offline-pill")).toBeVisible();
        await expect(page.getByTestId(ready)).toBeVisible();
        await page.reload();
        expect(await page.evaluate(() => navigator.onLine)).toBe(false);
        await expect(page).toHaveURL(new RegExp(`${route}$`));
        await expect(page.getByTestId("offline-pill")).toBeVisible();
        await expect(page.getByTestId(ready)).toBeVisible();
      }
      await expect(row).toHaveCount(1);
      await expect(row.getByTestId("ledger-row-amount")).toContainText("17.83");
      expect(pageErrors).toEqual([]);
    } finally {
      await context.setOffline(false);
    }
  });

  test("complete airplane-mode offline journey with hard reload persistence", async ({ context, page }) => {
    await blockSpuriousOnlineEvents(page);
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);
    await page.waitForLoadState("networkidle");
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
        });
      }
    });
    await context.setOffline(true);

    await page.getByTestId("tab-categories").click();
    await expect(page.getByTestId("manager-root")).toBeVisible();
    await page.getByTestId("categories-create-fab").click();
    await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
    await page.getByTestId("drawer-name").fill("Offline Coffee");
    const parent = page.getByTestId("drawer-parent");
    await parent.selectOption({ index: 1 });
    const parentId = await parent.inputValue();
    await page.getByTestId("drawer-save").click();
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden({ timeout: 15000 });

    await page.getByTestId("tab-calendar").click();
    await openQuickLogDrawer(page);
    for (const key of ["4", "2", ".", "5", "0"]) {
      await page.getByTestId(`key-${key}`).click();
    }
    await page.getByTestId("browse-toggle").click();
    await page.getByTestId("browse-parent").and(page.locator(`[data-category-id="${parentId}"]`)).click();
    await page.getByTestId("browse-leaf").filter({ hasText: "Offline Coffee" }).click();
    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 15000 });

    await page.getByTestId("tab-reports").click();
    await expect(page.getByTestId("reports-header")).toBeVisible();
    for (const section of ["categories", "trends"]) {
      const tab = page.locator(`#reports-tab-${section}`);
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
    }
    await page.getByTestId("tab-settings").click();
    await expect(page.getByTestId("settings-vault-card")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("settings-vault-card")).toBeVisible();

    await page.goto("/ledger");
    const row = page.getByTestId("ledger-row-button");
    await expect(row).toHaveCount(1, { timeout: 15000 });
    await expect(row).toContainText("Offline Coffee");
    await expect(row.getByTestId("ledger-row-amount")).toContainText("42.50");
    await page.reload();
    await expect(row).toHaveCount(1, { timeout: 15000 });
    await expect(row).toContainText("Offline Coffee");
    await expect(row.getByTestId("ledger-row-amount")).toContainText("42.50");
    await context.setOffline(false);
  });

  test("flappy-network chaos variant: toggling connectivity does not duplicate an expense", async ({ context, page }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);
    await openQuickLogDrawer(page);
    for (const key of ["7", ".", "5", "0"]) {
      await page.getByTestId(`key-${key}`).click();
    }
    await page.getByTestId("quick-log-save-button").click();
    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 15000 });
    await page.waitForLoadState("networkidle");
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
        });
      }
    });

    await context.setOffline(true);
    await page.getByTestId("tab-reports").click();
    await expect(page.getByTestId("reports-header")).toBeVisible();
    await Promise.all([
      page.waitForEvent("load"),
      context.setOffline(false),
    ]);
    await page.getByTestId("tab-categories").click();
    await expect(page.getByTestId("manager-root")).toBeVisible();
    await context.setOffline(true);
    await page.getByTestId("tab-calendar").click();
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await Promise.all([
      page.waitForEvent("load"),
      context.setOffline(false),
    ]);

    await page.goto("/ledger");
    const row = page.getByTestId("ledger-row-button");
    await expect(row).toHaveCount(1, { timeout: 15000 });
    await expect(row.getByTestId("ledger-row-amount")).toContainText("7.50");
    await page.reload();
    await expect(row).toHaveCount(1, { timeout: 15000 });
    await expect(row.getByTestId("ledger-row-amount")).toContainText("7.50");
  });
});
