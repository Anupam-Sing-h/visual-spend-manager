import { expect, test } from "@playwright/test";
import {
  dismissOnboardingIfPresent,
  openQuickLogDrawer,
  waitForTaxonomySeed,
} from "./helpers";

test.describe("Reports chart tooltips (issue #17)", () => {
  test("daily bar and cumulative tooltips avoid raw ISO dates and unify zero-day copy", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await dismissOnboardingIfPresent(page);
    await waitForTaxonomySeed(page);

    // Seed one expense of 25 on today's date so the current week has a spend bar.
    await openQuickLogDrawer(page);
    await page.getByTestId("key-2").click();
    await page.getByTestId("key-5").click();
    await page.getByTestId("quick-log-save-button").click();
    await expect(page.getByTestId("sheet-content")).toBeHidden({
      timeout: 10000,
    });

    await page.getByTestId("tab-reports").click();
    await page.waitForURL((url) => url.pathname === "/reports");
    await page.locator("#reports-tab-trends").click();
    await expect(page.getByTestId("daily-bar-chart")).toBeVisible({
      timeout: 15000,
    });

    const paceCard = page.getByTestId("trends-cumulative-card");
    const currentWeekRange = await paceCard.locator("span.select-none").textContent();

    // Previous week guarantees zero-spend bars regardless of today's weekday.
    await page.getByTestId("pace-prev-week").click();
    await expect(paceCard.locator("span.select-none")).not.toHaveText(
      currentWeekRange ?? "",
      { timeout: 10000 }
    );
    await page.getByTestId("daily-bar-chart-bar-0").click();
    const barZeroTooltip = page.getByTestId("daily-bar-chart-bar-tooltip");
    await expect(barZeroTooltip).toBeVisible({ timeout: 5000 });
    const barZeroText = (await barZeroTooltip.textContent()) ?? "";
    expect(barZeroText).toContain("No spend");
    expect(barZeroText).not.toMatch(/\d{4}-\d{2}-\d{2}/);

    // Return to current week and inspect today's bar (Monday-start: Mon=0..Sun=6).
    await page.getByTestId("pace-next-week").click();
    await expect(paceCard.locator("span.select-none")).toHaveText(
      currentWeekRange ?? "",
      { timeout: 10000 }
    );
    await expect(barZeroTooltip).toBeHidden();
    const todayBarIndex = (new Date().getDay() + 6) % 7;
    await page.getByTestId(`daily-bar-chart-bar-${todayBarIndex}`).click();
    const barSpendTooltip = page.getByTestId("daily-bar-chart-bar-tooltip");
    await expect(barSpendTooltip).toBeVisible({ timeout: 5000 });
    const barSpendText = (await barSpendTooltip.textContent()) ?? "";
    expect(barSpendText).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(barSpendText).toContain("25.00");

    // Month cumulative view: scrub current month's final day (25.00), then previous empty month ("No spend").
    await page.getByTestId("pace-mode-month").click();
    const cumulativeSvg = page.getByTestId("cumulative-line");
    await expect(cumulativeSvg).toBeVisible({ timeout: 10000 });
    const currentMonthHeading = await paceCard.locator("span.select-none").textContent();
    await cumulativeSvg.focus();
    const daysInCurrentMonth = new Date(
      new Date().getFullYear(),
      new Date().getMonth() + 1,
      0
    ).getDate();
    for (let i = 0; i < daysInCurrentMonth; i++) {
      await page.keyboard.press("ArrowRight");
    }
    const lineTooltip = page.getByTestId("cumulative-line-scrub-tooltip");
    await expect(lineTooltip).toBeVisible({ timeout: 5000 });
    const lineSpendText = (await lineTooltip.textContent()) ?? "";
    expect(lineSpendText).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(lineSpendText).toContain("25.00");

    await page.getByTestId("pace-prev-month").click();
    await expect(paceCard.locator("span.select-none")).not.toHaveText(
      currentMonthHeading ?? "",
      { timeout: 10000 }
    );
    const prevMonthSvg = page.getByTestId("cumulative-line");
    await expect(prevMonthSvg).toBeVisible({ timeout: 15000 });
    await prevMonthSvg.focus();
    await page.keyboard.press("ArrowRight");
    await expect(lineTooltip).toBeVisible({ timeout: 5000 });
    const lineZeroText = (await lineTooltip.textContent()) ?? "";
    expect(lineZeroText).toContain("No spend");
    expect(lineZeroText).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});
