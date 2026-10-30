import { expect, test, type Locator, type Page } from "@playwright/test";
import { dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

/**
 * Ledger swipe rows (P2-02).
 *
 * SwipeRow is pointer-events based: swipe left reveals the trailing Delete,
 * swipe right reveals the leading Edit. Reveal-then-tap only — delete reuses
 * deleteWithUndo, and tap → editor stays the keyboard/AT route. Day lists
 * are excluded (week rows sit inside the P1-06 period-swipe container).
 *
 * A mouse drag is the desktop proxy for a touch swipe: it flows through the
 * same pointer guards (primary + left button, horizontal lock, 10px slop,
 * 40px commit).
 */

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

async function seedOneExpense(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  await logOnce(page);
}

async function openLedgerFirstRow(page: Page): Promise<Locator> {
  // No ledger tab exists — the ledger is reached via deep links.
  await page.goto("/ledger");
  await expect(page.getByTestId("ledger-view")).toBeVisible({
    timeout: 15000,
  });
  const row = page.getByTestId("swipe-row").first();
  await expect(row).toBeAttached({ timeout: 10000 });
  await row.scrollIntoViewIfNeeded();
  return row;
}

async function dragBy(page: Page, target: Locator, deltaX: number) {
  const box = await target.boundingBox();
  expect(box, "swipe row has a layout box").not.toBeNull();
  const cx = box!.x + box!.width / 2;
  const cy = box!.y + box!.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(cx + (deltaX * i) / steps, cy);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

test.describe("ledger swipe rows", () => {
  test("swipe left reveals Delete; tapping it deletes with Undo", async ({
    page,
  }) => {
    await seedOneExpense(page);
    const row = await openLedgerFirstRow(page);

    await dragBy(page, row, -120);
    await expect(row).toHaveAttribute("data-side", "-1", { timeout: 5000 });
    await expect(page.getByTestId("swipe-action-delete")).toBeVisible();

    await page.getByTestId("swipe-action-delete").click();
    await expect(page.getByText("Expense deleted")).toBeVisible({
      timeout: 10000,
    });
  });

  test("swipe right reveals Edit and opens the editor", async ({ page }) => {
    await seedOneExpense(page);
    const row = await openLedgerFirstRow(page);

    await dragBy(page, row, 120);
    await expect(row).toHaveAttribute("data-side", "1", { timeout: 5000 });
    await expect(page.getByTestId("swipe-action-edit")).toBeVisible();

    await page.getByTestId("swipe-action-edit").click();
    // Single-mount regression (2026-10-13 double-keypad fix): the shell
    // AppDrawers host owns the editor — exactly one edit sheet on /ledger.
    await expect(page.getByTestId("edit-save")).toHaveCount(1, {
      timeout: 10000,
    });
    await expect(page.getByTestId("edit-save").first()).toBeVisible({
      timeout: 10000,
    });
  });

  test("edit sheet keeps amount, category and save visible and collapses optional details", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedOneExpense(page);
    const row = await openLedgerFirstRow(page);

    await dragBy(page, row, 120);
    await page.getByTestId("swipe-action-edit").click();

    // Single-mount regression: the shell host owns the only editor.
    const save = page.getByTestId("edit-save");
    await expect(save).toHaveCount(1, { timeout: 10000 });
    await expect(save.first()).toBeVisible({ timeout: 10000 });
    // Vaul's open spring is ~500 ms; measure geometry after it settles.
    await page.waitForTimeout(600);
    await expect(page.getByTestId("edit-amount-display")).toBeVisible();
    await expect(page.getByTestId("edit-category")).toBeVisible();
    await expect(page.getByTestId("details-date")).toBeVisible();

    const toggle = page.getByTestId("edit-details-toggle").first();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("edit-details-panel")).toBeHidden();
    await expect(page.getByTestId("details-note")).toBeHidden();

    // Collapsed quick path fits without scrolling at 390x844.
    const viewportHeight = page.viewportSize()!.height;
    for (const id of [
      "edit-amount-display",
      "edit-category",
      "details-date",
      "edit-save",
      "delete-start",
    ]) {
      const box = await page.getByTestId(id).first().boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewportHeight);
    }
    const toggleBox = await toggle.boundingBox();
    expect(toggleBox).not.toBeNull();
    expect(toggleBox!.height).toBeGreaterThanOrEqual(44);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("details-note")).toBeVisible();
    await page.getByTestId("details-note").fill("Edited from e2e");
    await save.first().click();
    await expect(page.getByText("Changes saved")).toBeVisible({
      timeout: 10000,
    });
    await expect(save).toHaveCount(0, { timeout: 10000 });
  });
});
