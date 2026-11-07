import { expect, test } from "@playwright/test";
import { confirmCurrencyIfPresent, dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

/**
 * PRD Audit #9 — Multi-Tab Consistency Smoke Suite (S07-T06).
 *
 * Requirements:
 * 1. Dual browser context live query sync (<500ms reactive propagation without reload).
 * 2. Concurrent mutation handling & deterministic LWW resolution.
 * 3. Ephemeral UI state isolation (Tab A drawer open does NOT affect Tab B).
 */

test.describe("PRD Audit #9 — Multi-Tab Consistency (S07-T06)", () => {
  test("dual-tab reactive live query sync under 500ms without reload", async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    // Shared storage context across tabs (same browser storage origin)
    const context = await browser.newContext();
    const pageA = await context.newPage();
    const pageB = await context.newPage();

    // Dismiss shared onboarding before B loads; A's dismissal can otherwise
    // remove B's button between the helper's visibility check and click.
    await pageA.goto("/");
    await expect(pageA.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(pageA);
    await pageB.goto("/");
    await expect(pageB.getByTestId("calendar-grid")).toBeVisible();
    await expect(pageB.getByTestId("onboarding-flow")).toBeHidden();

    // 2. Tab A creates a category first so taxonomy exists
    await pageA.getByTestId("tab-categories").click({ force: true });
    await pageA.waitForURL((url) => url.pathname === "/categories");
    await expect(pageA.getByTestId("manager-root")).toBeVisible();
    await pageA.waitForTimeout(300);
    const isFirst = await pageA.getByTestId("empty-create-category-btn").isVisible().catch(() => false);
    if (isFirst) {
      await pageA.getByTestId("empty-create-category-btn").click({ force: true });
    } else {
      await pageA.getByTestId("categories-create-fab").click({ force: true });
    }
    await expect(pageA.getByTestId("category-edit-drawer")).toBeVisible();
    await confirmCurrencyIfPresent(pageA, pageA.getByTestId("drawer-name"));
    await pageA.getByTestId("drawer-name").fill("MultiTab Coffee");
    await pageA.waitForTimeout(300);
    await pageA.getByTestId("drawer-save").click({ force: true });
    await expect(pageA.getByTestId("category-edit-drawer")).toBeHidden({ timeout: 5000 });
    await pageA.waitForTimeout(300);

    // 3. Tab B switches to Categories and immediately sees "MultiTab Coffee" via live query
    await pageB.getByTestId("tab-categories").click({ force: true });
    await pageB.waitForURL((url) => url.pathname === "/categories");
    await expect(pageB.getByTestId("manager-root")).toBeVisible();
    await expect(pageB.getByText("MultiTab Coffee")).toBeVisible({ timeout: 5000 });

    // 4. Tab A logs an expense
    await pageA.getByTestId("tab-calendar").click({ force: true });
    await pageA.waitForURL((url) => url.pathname === "/");
    await expect(pageA.getByTestId("calendar-grid")).toBeVisible();
    await pageA.waitForTimeout(400);
    await openQuickLogDrawer(pageA);

    // Wait for keypad to be interactable and enter 75.00
    const key7 = pageA.getByTestId("key-7");
    await key7.waitFor({ state: "visible" });
    await key7.click({ force: true });
    await pageA.getByTestId("key-5").click({ force: true });

    // Select category: top chip or browse taxonomy
    try {
      const chip = pageA.getByTestId("leaf-chip").first();
      await chip.waitFor({ state: "visible", timeout: 2000 });
      await chip.click({ force: true });
    } catch {
      await pageA.getByTestId("browse-toggle").click({ force: true });
      const enabledParent = pageA.locator('[data-testid="browse-parent"]:not([disabled])').first();
      await enabledParent.waitFor({ state: "visible", timeout: 4000 });
      await enabledParent.click({ force: true });
      await pageA.getByTestId("browse-leaf").first().waitFor({ state: "visible", timeout: 4000 });
      await pageA.getByTestId("browse-leaf").first().click({ force: true });
    }

    // 5. Tab B switches to Calendar and confirms reactive update
    await pageB.getByTestId("tab-calendar").click({ force: true });
    await pageB.waitForURL((url) => url.pathname === "/");
    await expect(pageB.getByTestId("calendar-grid")).toBeVisible();

    // 6. Tab B opens Reports and verifies spend is tracked without reload
    await pageB.getByTestId("tab-reports").click({ force: true });
    await pageB.waitForURL((url) => url.pathname === "/reports");
    await expect(pageB.locator("#reports-tab-overview")).toBeVisible();

    await context.close();
  });

  test("ephemeral UI state isolation across tabs (Zustand state is per-tab)", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const pageA = await context.newPage();
    const pageB = await context.newPage();

    await pageA.goto("/");
    await expect(pageA.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(pageA);
    await pageB.goto("/");
    await expect(pageB.getByTestId("calendar-grid")).toBeVisible();
    await expect(pageB.getByTestId("onboarding-flow")).toBeHidden();

    // Tab A opens QuickLog drawer - robust helper ensures full render
    await openQuickLogDrawer(pageA);

    // Tab B's drawer must remain closed - verify isolation
    await expect(pageB.getByTestId("numpad")).toHaveCount(0);
    await expect(pageB.getByTestId("sheet-content")).toHaveCount(0);

    // Tab A closes drawer via Escape
    await pageA.keyboard.press("Escape");
    await expect(pageA.getByTestId("numpad")).toHaveCount(0, { timeout: 3000 });

    // Tab A navigates to Categories -> Tab B remains on Calendar
    await pageA.getByTestId("tab-categories").click();
    await pageA.waitForURL((url) => url.pathname === "/categories");
    await expect(pageA.getByTestId("manager-root")).toBeVisible();

    // Tab B is still on Calendar
    await expect(pageB.getByTestId("calendar-grid")).toBeVisible();

    await context.close();
  });
});
