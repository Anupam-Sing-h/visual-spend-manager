import { expect, test } from "@playwright/test";
import { confirmCurrencyIfPresent, dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

/**
 * P1-05 log → land (§7.2).
 *
 * After a Quick-Log save, the target cell carries `data-just-logged` and
 * plays the one-shot receive pulse while its tint crossfades underneath
 * (transform + opacity only — no layout shift; instant under
 * prefers-reduced-motion, covered by unit tests + the existing
 * reduced-motion FAB spec).
 */
test.describe("P1-05 log-land", () => {
  test("saving an expense marks the target cell just-logged", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);

    // Fresh vault needs a category: create one via the manager.
    await page.getByTestId("tab-categories").click();
    await page.waitForURL((url) => url.pathname === "/categories");
    await expect(page.getByTestId("manager-root")).toBeVisible();
    await page.getByTestId("categories-create-fab").click();
    await expect(page.getByTestId("category-edit-drawer")).toBeVisible();
    await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
    await page.getByTestId("drawer-name").fill("Land Coffee");
    await page.getByTestId("drawer-save").click();
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden({
      timeout: 5000,
    });

    // Back to calendar, log ₹42.50 via the 2-tap flow (defaults to today).
    await page.getByTestId("tab-calendar").click();
    await page.waitForURL((url) => url.pathname === "/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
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

    // The landing cell is marked exactly once — on today's date.
    const landed = page.locator(
      '[data-testid="day-cell"][data-just-logged="true"]'
    );
    await expect(landed).toHaveCount(1, { timeout: 10000 });
    await expect(landed).toHaveAttribute("data-today", "true");
  });
});
