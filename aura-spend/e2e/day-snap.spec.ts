import { expect, test, type Page } from "@playwright/test";
import { dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

/**
 * Day Detail snap points (P2-03 fix verification).
 *
 * Regression spec for the half-snap bug: Vaul fractions are relative to
 * the DRAWER height, so a blind half cut short content in two and flashed
 * full→half on open. Sheets now engage snaps only when measured content
 * exceeds half the viewport and always open at full.
 *
 * Mobile viewport (390x844, half = 422): an empty day (~340px) stays
 * uncontrolled; a 4-expense day (~550px+) snaps.
 */
test.use({ viewport: { width: 390, height: 844 } });

const HALF_VIEWPORT = 422;

async function logOnce(page: Page) {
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
}

async function openTodayDetail(page: Page) {
  await page.locator('[data-testid="day-cell"][data-today="true"]').click();
  await expect(page.getByTestId("sheet-content")).toBeVisible({
    timeout: 10000,
  });
}

test.describe("day-detail snap points", () => {
  test("long day opens at full (nothing cut) and toggle collapses to half", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);

    for (let i = 0; i < 4; i++) {
      await logOnce(page);
    }
    await openTodayDetail(page);

    const sheet = page.getByTestId("sheet-content");
    // Opens at full: taller than half the viewport (the old bug snapped
    // straight to half-content and hid rows behind the fold).
    const openBox = await sheet.boundingBox();
    expect(openBox!.height).toBeGreaterThan(HALF_VIEWPORT);
    // Nothing cut: first row and both bottom CTAs are in the sheet.
    await expect(page.getByTestId("day-detail-row").first()).toBeVisible();
    await expect(page.getByTestId("log-on-this-day")).toBeVisible();

    // Toggle collapses toward half the viewport; content stays mounted.
    await page.getByTestId("day-snap-toggle").click();
    await expect
      .poll(async () => (await sheet.boundingBox())!.height, { timeout: 5000 })
      .toBeLessThanOrEqual(HALF_VIEWPORT + 100);
    expect(await page.getByTestId("day-detail-row").count()).toBe(4);

    // Toggle back restores full.
    await page.getByTestId("day-snap-toggle").click();
    await expect
      .poll(async () => (await sheet.boundingBox())!.height, { timeout: 5000 })
      .toBeGreaterThan(HALF_VIEWPORT);
  });

  test("short day stays uncontrolled: no toggle, everything visible", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);

    await openTodayDetail(page);

    await expect(
      page.getByText("Nothing logged on this day yet.")
    ).toBeVisible();
    await expect(page.getByTestId("day-snap-toggle")).toHaveCount(0);
    await expect(page.getByTestId("log-on-this-day")).toBeVisible();
  });
});
