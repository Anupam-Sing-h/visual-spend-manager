import { expect, test, type Page } from "@playwright/test";
import { dismissOnboardingIfPresent } from "./helpers";

/**
 * FAB tuck on scroll + hide behind drawers (P2-04).
 *
 * Every FAB instance tucks on scroll-down past 64px (8px hysteresis) and
 * returns on scroll-up; all instances hide behind any open drawer. No tuck
 * at all under reduced motion. The ticket's +→× rotation was deliberately
 * dropped — the open sheet paints above the FAB, so hiding is the honest
 * affordance.
 */

async function addScrollSpacer(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.getElementById("tuck-spacer") !== null) return;
    const spacer = document.createElement("div");
    spacer.id = "tuck-spacer";
    spacer.style.height = "2000px";
    document.getElementById("shell-content")?.appendChild(spacer);
  });
}

test.describe("fab tuck on scroll", () => {
  test("tucks on scroll-down past the top zone, returns on scroll-up", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);

    const wrap = page.getByTestId("fab-wrap");
    await expect(wrap).toHaveAttribute("aria-hidden", "false");

    await addScrollSpacer(page);
    await page.evaluate(() => window.scrollTo(0, 500));
    await expect(wrap).toHaveAttribute("aria-hidden", "true", {
      timeout: 5000,
    });
    // Tucked chrome leaves the tab order (assert by testid, not role).
    await expect(page.getByTestId("fab")).toHaveAttribute("tabindex", "-1");

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(wrap).toHaveAttribute("aria-hidden", "false", {
      timeout: 5000,
    });
  });

  test("hides behind an open drawer and returns on close", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);

    const wrap = page.getByTestId("fab-wrap");
    await page.getByTestId("fab").click();
    await expect(page.getByTestId("sheet-content")).toBeVisible({
      timeout: 10000,
    });
    await expect(wrap).toHaveAttribute("aria-hidden", "true", {
      timeout: 5000,
    });

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("sheet-content")).toBeHidden({
      timeout: 5000,
    });
    await expect(wrap).toHaveAttribute("aria-hidden", "false", {
      timeout: 5000,
    });
  });

  test("no tuck under reduced motion", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);

    const wrap = page.getByTestId("fab-wrap");
    await addScrollSpacer(page);
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForTimeout(600);
    await expect(wrap).toHaveAttribute("aria-hidden", "false");

    await context.close();
  });
});
