import { test, expect } from "@playwright/test";
import path from "path";
import fs from "fs";
import { openCategoryDrawer, dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

const ARTIFACT_DIR = "C:/Users/anupa/.gemini/antigravity/brain/2ffdbd9f-5dc0-4f9f-a90f-85a5de64e4c6/scratch/audit_screenshots";
if (!fs.existsSync(ARTIFACT_DIR)) {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
}

test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

test("Comprehensive UI & User Flow Audit with Full Reports Visual Validation", async ({ page }) => {
  test.setTimeout(120_000);

  // 1. Initial Launch
  await page.goto("/categories");
  await page.waitForSelector('[data-testid="manager-root"]', { state: "visible" });
  await page.waitForTimeout(400);

  // Helper to add category - handles duplicates and retries for flaky drawer
  const addCategory = async (name: string, cap: string, attempt = 0): Promise<void> => {
    if (attempt > 1) throw new Error(`Failed to add category "${name}" after retry`);
    if (!page.url().includes("/categories")) {
      await page.goto("/categories");
      await expect(page.getByTestId("manager-root")).toBeVisible({ timeout: 15000 });
      await page.waitForTimeout(600);
    }
    try {
      await openCategoryDrawer(page);
    } catch {
      // Drawer didn't open, retry once
      await page.waitForTimeout(1000);
      return addCategory(name, cap, attempt + 1);
    }
    const nameField = page.getByTestId("drawer-name");
    await expect(nameField).toBeVisible({ timeout: 15000 });
    await nameField.fill(name);
    await page.waitForTimeout(300);
    const capField = page.getByTestId("drawer-cap");
    await expect(capField).toBeVisible({ timeout: 15000 });
    await capField.fill(cap);
    await page.waitForTimeout(600);
    const saveBtn = page.getByTestId("drawer-save");
    try {
      await saveBtn.waitFor({ state: "visible", timeout: 15000 });
      await expect(saveBtn).toBeVisible({ timeout: 15000 });
    } catch {
      // Save button not visible, retry
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("category-edit-drawer")).toBeHidden({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(500);
      return addCategory(name, cap, attempt + 1);
    }
    // If save is disabled (duplicate name), close drawer and treat as already exists
    if (!(await saveBtn.isEnabled())) {
      const cancelBtn = page.getByTestId("drawer-cancel");
      if (await cancelBtn.isVisible().catch(() => false)) {
        await cancelBtn.click({ force: true });
      } else {
        await page.keyboard.press("Escape");
      }
      await expect(page.getByTestId("category-edit-drawer")).toBeHidden({ timeout: 5000 });
      await page.waitForTimeout(400);
      return;
    }
    await saveBtn.click({ force: true });
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden({ timeout: 10000 });
    await page.waitForTimeout(600);
  };

  await addCategory("Housing & Utilities", "1500");
  await addCategory("Food & Dining", "800");
  await addCategory("Shopping & Tech", "300");
  await addCategory("Health & Wellness", "250");
  await addCategory("Transportation", "200");
  await addCategory("Entertainment & Leisure", "150");

  // Helper to log expense - uses robust helper
  const logExpense = async (keys: string[], catIndex: number) => {
    await openQuickLogDrawer(page);
    for (const k of keys) {
      const keyBtn = page.getByTestId(`key-${k}`);
      await expect(keyBtn).toBeVisible({ timeout: 5000 });
      await keyBtn.click({ force: true });
    }
    const chips = page.getByTestId("leaf-chip");
    await chips.first().waitFor({ state: "visible" });
    const count = await chips.count();
    if (count > catIndex) {
      await chips.nth(catIndex).click({ force: true });
    } else if (count > 0) {
      await chips.first().click({ force: true });
    }
    await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 5000 });
    await page.waitForTimeout(300);
  };

  // Navigate to Calendar for logging expenses
  await page.goto("/");
  await page.waitForSelector('[data-testid="fab"]', { state: "visible" });
  await dismissOnboardingIfPresent(page);

  // Log expenses
  await logExpense(["1", "3", "7", "5", ".", "2", "0"], 0); // $1375.20
  await logExpense(["7", "3", "5", ".", "4", "5"], 1);       // $735.45
  await logExpense(["1", "9", "6", ".", "9", "9"], 2);       // $196.99
  await logExpense(["1", "6", "2", ".", "8", "0"], 3);       // $162.80
  await logExpense(["1", "3", "7", ".", "9", "0"], 4);       // $137.90
  await logExpense(["6", "8", ".", "9", "9"], 5);            // $68.99

  // 2. Navigate to Reports
  await page.getByTestId("tab-reports").click();
  await page.waitForURL((u) => u.pathname === "/reports");
  await page.waitForSelector('[data-testid="overview-section"]', { state: "visible" });
  await page.waitForTimeout(600);

  // Capture Overview top & bottom
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "report_01_overview_top.png") });
  await page.evaluate(() => window.scrollTo({ top: 380, behavior: "instant" }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "report_01_overview_bottom.png") });

  // 3. Navigate to Categories via "See All ->"
  const seeAllBtn = page.getByTestId("overview-see-all");
  await expect(seeAllBtn).toBeVisible();
  await seeAllBtn.click();
  await page.waitForSelector('[data-testid="categories-section"]', { state: "visible" });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "report_02_categories_donut.png") });

  // Scroll down to view Ranked List in Categories
  await page.evaluate(() => window.scrollTo({ top: 340, behavior: "instant" }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "report_02_categories_ranked_list.png") });

  // 4. Navigate to Trends
  await page.getByTestId("reports-tab-trends").click();
  await page.waitForSelector('[data-testid="trends-section"]', { state: "visible" });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "report_03_trends_pace_and_velocity.png") });

  // Scroll down to view Peak Days in Trends
  await page.evaluate(() => window.scrollTo({ top: 380, behavior: "instant" }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "report_03_trends_peak_days.png") });
});
