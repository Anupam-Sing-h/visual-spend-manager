import { expect, test, type Locator, type Page } from "@playwright/test";
import { dismissOnboardingIfPresent } from "./helpers";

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
    // Editor-specific handle: SheetShell reuses `sheet-content` for every
    // drawer, and the editor mounts twice on /ledger (shell AppDrawers host
    // + LedgerView's local instance) — so assert the first editor save
    // button instead of a strict-single match.
    await expect(page.getByTestId("edit-save").first()).toBeVisible({
      timeout: 10000,
    });
  });
});
