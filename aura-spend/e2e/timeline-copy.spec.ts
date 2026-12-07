import { expect, test, type Page } from "@playwright/test";
import {
  dismissOnboardingIfPresent,
  openQuickLogDrawer,
  waitForTaxonomySeed,
} from "./helpers";

/** Header copy and row tap-through edit/delete (#22). */
test.use({
  viewport: { width: 390, height: 844 },
  contextOptions: {
    permissions: ["clipboard-read", "clipboard-write"],
  },
});

async function logExpense(page: Page, keys: readonly string[]) {
  await openQuickLogDrawer(page);
  for (const key of keys) {
    await page.getByTestId(`key-${key}`).click();
  }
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
}

async function seedAndOpenWeek(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  await waitForTaxonomySeed(page);
  await logExpense(page, ["4", "2", ".", "5"]);
  await logExpense(page, ["1", "8", ".", "2", "5"]);

  await page.getByTestId("mode-week").click();
  await expect(page.getByTestId("week-strip")).toBeVisible();
  await expect(page.getByTestId("timeline-row").first()).toBeVisible({
    timeout: 10000,
  });
}

test.describe("week timeline copy and row actions (#22)", () => {
  test("390px: single header icon copies summary and rows have no trailing action columns", async ({
    page,
  }) => {
    await seedAndOpenWeek(page);

    const rows = page.getByTestId("timeline-row");
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId("timeline-delete")).toHaveCount(0);
    await expect(page.getByTestId("timeline-copy")).toHaveCount(0);

    const timeline = page.locator('section[aria-label^="Transactions on "]');
    await expect(timeline.locator("header button")).toHaveCount(1);

    for (let index = 0; index < 2; index++) {
      await expect(rows.nth(index).locator("..").locator("button")).toHaveCount(1);
      const box = await rows.nth(index).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);

    await page.getByTestId("timeline-copy-day").click();
    const pasted = await page.evaluate(() =>
      navigator.clipboard.readText()
    );
    expect(pasted).toMatch(/Groceries · .*60\.75/);
    expect(pasted).toMatch(/Total spent · .*60\.75/);
  });

  test("keyboard row activation routes to TransactionEditSheet for 2-tap delete and Undo", async ({
    page,
  }) => {
    await seedAndOpenWeek(page);
    const rows = page.getByTestId("timeline-row");
    await expect(rows).toHaveCount(2);

    await rows.first().focus();
    await expect(rows.first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("edit-save")).toBeVisible({ timeout: 10000 });

    await page.getByTestId("delete-start").click();
    await page.getByRole("button", { name: "Keep it", exact: true }).click();
    await expect(page.getByTestId("edit-save")).toBeVisible();

    await page.getByTestId("delete-start").click();
    await page.getByTestId("delete-confirm-yes").click();
    await expect(page.getByTestId("sheet-content")).toBeHidden({
      timeout: 5000,
    });
    await expect(rows).toHaveCount(1);

    await page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "Expense deleted" })
      .getByRole("button", { name: "Undo", exact: true })
      .click();
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId("timeline-copy-day")).toBeVisible();
  });
});
