import { expect, test, type Page } from "@playwright/test";
import { dismissOnboardingIfPresent } from "./helpers";

/**
 * Week timeline copy (P2-01 redirect, timeline half).
 *
 * Tap → Day Detail already covers Log-here / View-day, so only Copy ships
 * on the week timeline too: a header icon copies the day summary and every
 * row carries a pointer-only copy button (the header is the keyboard/AT
 * route). Unit tests cover the builders; this proves the wiring on real
 * layout. Clipboard access needs explicit grants.
 */
test.use({
  contextOptions: {
    permissions: ["clipboard-read", "clipboard-write"],
  },
});

async function logOnce(page: Page) {
  await page.getByTestId("fab").click();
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
}

async function seedAndOpenWeek(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  await logOnce(page);

  await page.getByTestId("mode-week").click();
  await expect(page.getByTestId("week-strip")).toBeVisible();
  await expect(page.getByTestId("timeline-row").first()).toBeVisible({
    timeout: 10000,
  });
}

test.describe("week timeline copy", () => {
  test("header icon copies the day summary with total", async ({ page }) => {
    await seedAndOpenWeek(page);

    await page.getByTestId("timeline-copy-day").click();
    const pasted = await page.evaluate(() =>
      navigator.clipboard.readText()
    );
    // The 2-tap flow logs to the boot-seeded first leaf (Groceries).
    expect(pasted).toMatch(/Groceries · .*42\.50/);
    expect(pasted).toMatch(/Total spent · .*42\.50/);
  });

  test("row icon copies the single transaction", async ({ page }) => {
    await seedAndOpenWeek(page);

    await page.getByTestId("timeline-copy").first().click();
    const pasted = await page.evaluate(() =>
      navigator.clipboard.readText()
    );
    // 2-tap logs carry no note: category · amount.
    expect(pasted).toMatch(/^Groceries · .*42\.50$/);
  });
});
