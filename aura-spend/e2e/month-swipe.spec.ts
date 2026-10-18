import { expect, test, type Locator, type Page } from "@playwright/test";
import { dismissOnboardingIfPresent } from "./helpers";

/**
 * P1-06 one swipe model (D5).
 *
 * A horizontal swipe moves to the previous/next PERIOD — month in month
 * view, week in week view — in both directions. Mode switches happen only
 * through the Month/Week toggle (the old swipe-to-switch-mode is gone:
 * swiping never changes the view mode).
 */

async function swipeLeft(page: Page, target: Locator) {
  await swipe(page, target, 300, 100);
}

async function swipeRight(page: Page, target: Locator) {
  await swipe(page, target, 100, 300);
}

async function swipe(page: Page, target: Locator, fromX: number, toX: number) {
  const box = await target.boundingBox();
  expect(box, "swipe target has a layout box").not.toBeNull();
  const y = box!.y + box!.height / 2;
  await target.evaluate(
    (node, { fromX: toX0, toX: toX1, yy }) => {
      const touch = (x: number) =>
        new Touch({ identifier: 1, target: node, clientX: x, clientY: yy });
      node.dispatchEvent(
        new TouchEvent("touchstart", {
          touches: [touch(toX0)],
          bubbles: true,
          cancelable: true,
        })
      );
      node.dispatchEvent(
        new TouchEvent("touchend", {
          changedTouches: [touch(toX1)],
          bubbles: true,
          cancelable: true,
        })
      );
    },
    { fromX, toX, yy: y }
  );
}

test.describe("P1-06 month transitions and one swipe model", () => {
  test("month view: swipe left/right moves ±1 month, mode never changes", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);
    const title = page.locator('[data-testid="month-header"] h1');
    await expect(title).toContainText("2026");

    const grid = page.getByTestId("calendar-grid");
    const before = await title.textContent();

    await swipeLeft(page, grid);
    await expect(title).not.toHaveText(before ?? "", { timeout: 5000 });

    await swipeRight(page, grid);
    await expect(title).toHaveText(before ?? "", { timeout: 5000 });

    // The view mode toggle is untouched by swiping.
    await expect(page.getByTestId("mode-month")).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  test("week view: swipe left/right moves ±7 days, mode never changes", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);
    await page.getByTestId("mode-week").click();
    const strip = page.getByTestId("week-strip");
    await expect(strip).toBeVisible();

    // Week view replaces the grid with strip + timeline; swipe on the strip.
    const surface = strip;
    await expect(surface).toBeVisible();

    const rangeText = async () =>
      (await strip.textContent()) ?? "";
    const before = await rangeText();
    expect(before.length).toBeGreaterThan(0);

    await swipeLeft(page, surface);
    await expect
      .poll(rangeText, { timeout: 5000 })
      .not.toBe(before);

    await swipeRight(page, surface);
    await expect.poll(rangeText, { timeout: 5000 }).toBe(before);

    await expect(page.getByTestId("mode-week")).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });
});
