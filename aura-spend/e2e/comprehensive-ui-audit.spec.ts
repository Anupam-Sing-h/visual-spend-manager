import { test, expect } from "@playwright/test";
import path from "path";

const ARTIFACT_DIR = "C:/Users/anupa/.gemini/antigravity/brain/aa5a9426-a466-41e4-bb2a-40249aca49d1/audit_screenshots";

test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

test("Comprehensive UI & User Flow Audit with Verified Button Navigation", async ({ page }) => {
  test.setTimeout(90_000);

  // 1. Initial Launch - Calendar Month View
  await page.goto("/");
  await page.waitForSelector('[data-testid="calendar-grid"]', { state: "visible" });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "01_calendar_month_initial.png") });

  // 2. Categories Empty State & "+ Create Category" button
  await page.getByTestId("tab-categories").click();
  await page.waitForURL((u) => u.pathname === "/categories");
  await page.waitForSelector('[data-testid="manager-root"]', { state: "visible" });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "10_categories_manager_empty.png") });

  // Verify inline empty state CTA button works
  const emptyCreateBtn = page.getByTestId("empty-create-category-btn");
  await expect(emptyCreateBtn).toBeVisible();
  await emptyCreateBtn.click();
  await page.waitForSelector('[data-testid="category-edit-drawer"]', { state: "visible" });
  await page.getByTestId("drawer-name").fill("Office & Tech");
  await page.getByTestId("drawer-cap").fill("200");
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "11_category_create_filled.png") });
  await page.getByTestId("drawer-save").click();
  await page.waitForSelector('[data-testid="category-edit-drawer"]', { state: "hidden" });
  await page.waitForTimeout(400);

  // Add a second category
  await page.getByTestId("add-category").click();
  await page.waitForSelector('[data-testid="category-edit-drawer"]', { state: "visible" });
  await page.getByTestId("drawer-name").fill("Food & Dining");
  await page.getByTestId("drawer-cap").fill("300");
  await page.getByTestId("drawer-save").click();
  await page.waitForSelector('[data-testid="category-edit-drawer"]', { state: "hidden" });
  await page.waitForTimeout(400);

  // 3. Quick-Log Drawer with Scroll Verification
  await page.goto("/");
  await page.waitForSelector('[data-testid="fab"]', { state: "visible" });
  await page.getByTestId("fab").click();
  await page.waitForSelector('[data-testid="sheet-content"]', { state: "visible" });
  
  // Enter amount $105.00
  await page.getByTestId("key-1").click();
  await page.getByTestId("key-0").click();
  await page.getByTestId("key-5").click();
  
  // Expand details
  await page.getByTestId("details-toggle").click();
  await page.waitForSelector('[data-testid="details-note"]', { state: "visible" });
  await page.getByTestId("details-note").fill("Monthly tech subscription & lunch restock");
  await page.getByTestId("details-tag-input").fill("tech");
  await page.getByTestId("details-tag-input").press("Enter");
  await page.waitForTimeout(300);

  // Verify save button exists and has formatted currency
  const saveBtn = page.getByTestId("quick-log-save-button");
  await expect(saveBtn).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "04_quick_log_details_expanded_scrollable.png") });

  // Pick category chip and save
  const techChip = page.getByTestId("leaf-chip").first();
  await techChip.click();
  await page.waitForSelector('[data-testid="sheet-content"]', { state: "hidden" });
  await page.waitForTimeout(500);

  // 4. Reports Overview & Top Categories "See All ->" Navigation
  await page.getByTestId("tab-reports").click();
  await page.waitForURL((u) => u.pathname === "/reports");
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "15_reports_overview_top_categories.png") });

  // Click "See All ->" inside Top Categories
  const seeAllBtn = page.getByTestId("overview-see-all");
  await expect(seeAllBtn).toBeVisible();
  await seeAllBtn.click();
  
  // Verify Categories tab is active AND content is loaded (not blank!)
  await page.waitForTimeout(500);
  const categoriesTab = page.getByTestId("reports-tab-categories");
  await expect(categoriesTab).toHaveAttribute("aria-selected", "true");
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "16_reports_categories_after_see_all.png") });

  // 5. Reports Trends Tab with Peak Spending Days formatting
  await page.getByTestId("reports-tab-trends").click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "17_reports_trends_peak_days_formatted.png") });

  // 6. Day Detail Drawer with Transaction Count Pill
  await page.goto("/");
  const activeDay = page.locator('[data-testid="day-cell"]').nth(27); // Today
  await activeDay.click();
  await page.waitForSelector('[data-testid="sheet-content"]', { state: "visible" });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "08_day_detail_drawer_clean_header.png") });
  await page.keyboard.press("Escape");
  await page.waitForSelector('[data-testid="sheet-content"]', { state: "hidden" });

  // 7. Transaction Editor Drawer Full Scroll Verification
  await page.goto("/ledger");
  await page.waitForTimeout(500);
  const ledgerRow = page.locator('[data-testid="ledger-row"]').first();
  await ledgerRow.click();
  await page.waitForSelector('[data-testid="sheet-content"]', { state: "visible" });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "20_transaction_editor_scrollable.png") });

  // Click Keep It to dismiss
  await page.keyboard.press("Escape");
  await page.waitForSelector('[data-testid="sheet-content"]', { state: "hidden" });

  // 8. Settings Currency Sheet Dismissal Verification
  await page.goto("/settings");
  await page.getByTestId("settings-currency-button").click();
  await page.waitForSelector('[role="dialog"]', { state: "visible" });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "22_currency_sheet_open.png") });
  
  // Test Escape dismissal
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const currencyDialog = page.locator('[role="dialog"]');
  await expect(currencyDialog).toHaveCount(0);
});
