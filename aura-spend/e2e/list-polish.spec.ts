import { expect, test, type Page } from "@playwright/test";
import {
  confirmCurrencyIfPresent,
  dismissOnboardingIfPresent,
  openQuickLogDrawer,
  waitForTaxonomySeed,
} from "./helpers";

/**
 * List polish batch (D12).
 *
 * List segment defaults to spend-desc with a cycling sort control on the
 * sticky summary line; integer amounts with the ring-over-avatar owning
 * parent health (bars removed); "Needs attention" pins over-budget parents
 * on top; count pills show direct children; collapse rides a CSS-only exit
 * (never synchronous); the parent-only drill icon deep-links to the ledger
 * reusing the reports→ledger subtree contract. Fresh vaults boot-seed the
 * starter taxonomy (Food & Dining with Groceries + Restaurants, no caps),
 * so count/sort defaults need no setup — attention + rings are driven
 * through the real UI (cap edit + Quick-Log). All asserts are behavioral
 * (no drag gestures, keyboard/AT parity via real buttons).
 */

async function openList(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  // Issue #56: the starter taxonomy installs in one transaction right after
  // the calendar mounts. Wait for it to be durable — the full reload below
  // would otherwise cancel it before it ever commits.
  await waitForTaxonomySeed(page);
  await page.goto("/categories");
  await expect(page.getByTestId("manager-root")).toBeVisible({
    timeout: 15000,
  });
  await expect(page.getByTestId("list-summary")).toBeVisible({
    timeout: 10000,
  });
  await expect(page.getByTestId(/parent-card-/)).toHaveCount(6, {
    timeout: 30000,
  });
}

/**
 * Log a ₹42.50 expense deterministically into Groceries (browse mode).
 * The Quick-Log FAB lives on the calendar route only — hop there and back.
 */
async function logGroceriesExpense(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  await openQuickLogDrawer(page);
  await expect(page.getByTestId("sheet-content")).toBeVisible({
    timeout: 10000,
  });
  for (const key of ["4", "2", ".", "5"]) {
    await page.getByTestId(`key-${key}`).click();
  }
  const toggle = page.getByTestId("browse-toggle");
  if ((await toggle.getAttribute("aria-pressed")) === "false") {
    await toggle.click();
  }
  await page.getByTestId("browse-parent").first().click();
  await page.getByTestId("browse-leaf").first().click();
  // Leaf select auto-saves (logOnce parity) — never touch the transient
  // save button; it detaches mid-click when auto-save wins the race.
  await expect(page.getByTestId("sheet-content")).toBeHidden({
    timeout: 8000,
  });
  await page.goto("/categories");
  await expect(page.getByTestId("manager-root")).toBeVisible({
    timeout: 15000,
  });
}

/** Cap Food & Dining at ₹1 through the real edit drawer. */
async function capFoodAtOne(page: Page): Promise<void> {
  await page.getByTestId("edit-Food & Dining").click();
  await expect(page.getByTestId("category-edit-drawer")).toBeVisible({
    timeout: 10000,
  });
  await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
  await page.getByTestId("drawer-cap").fill("1");
  await page.getByTestId("drawer-save").click();
  await expect(page.getByTestId("category-edit-drawer")).toBeHidden({
    timeout: 8000,
  });
}

test.describe("list polish", () => {
  test("fresh defaults: spend sort, counts, no attention, no rings", async ({
    page,
  }) => {
    await openList(page);

    await expect(page.getByTestId("list-sort")).toContainText("Spend");
    await expect(page.getByTestId("counts-badge")).toContainText("parents");
    await expect(page.getByTestId("counts-badge")).toContainText("subs");
    // Direct-children semantics (matches the inspector): Food & Dining
    // parents Groceries + Restaurants.
    await expect(page.getByTestId("list-count-Food & Dining")).toHaveText(
      "2 sub"
    );
    // No caps fresh: no attention group, no health rings (bars removed —
    // the ring owns health, so nothing owns it yet).
    await expect(page.getByTestId("attention-section")).toHaveCount(0);
    await expect(page.getByTestId("list-ring-Food & Dining")).toHaveCount(0);
  });

  test("sort cycles Spend, % Budget, A–Z and reorders", async ({ page }) => {
    await openList(page);

    const cards = page.getByTestId(/parent-card-/);
    // Self-consistent order (no seed-order assumption): record the Spend
    // leader, cycle away and back, expect the same leader restored.
    const spendLeader = await cards.first().textContent();
    expect(spendLeader).toBeTruthy();

    await page.getByTestId("list-sort").click();
    await expect(page.getByTestId("list-sort")).toContainText("% Budget");
    await page.getByTestId("list-sort").click();
    await expect(page.getByTestId("list-sort")).toContainText("A–Z");
    // Alphabetical: Bills & Utilities leads.
    await expect(cards.first()).toContainText("Bills & Utilities", {
      timeout: 15000,
    });

    await page.getByTestId("list-sort").click();
    await expect(page.getByTestId("list-sort")).toContainText("Spend");
    await expect
      .poll(() => cards.first().textContent(), { timeout: 15000 })
      .toBe(spendLeader);
  });

  test("expand reveals subs; collapse exits before pruning", async ({
    page,
  }) => {
    await openList(page);

    await page.getByTestId("toggle-Food & Dining").click();
    await expect(page.getByTestId("sub-row-Groceries")).toBeVisible({
      timeout: 10000,
    });

    await page.getByTestId("toggle-Food & Dining").click();
    // Exit runs before prune (unit-proven closing data-state; e2e asserts
    // the settled contract, never synchronously).
    await expect(page.getByTestId("sub-row-Groceries")).toBeHidden({
      timeout: 5000,
    });
  });

  test("cap plus spend pins attention with an over ring", async ({ page }) => {
    await openList(page);
    await capFoodAtOne(page);
    await logGroceriesExpense(page);
    // Back on the list: Dexie live propagation needs room (≥10s).
    await expect(page.getByTestId("manager-root")).toBeVisible({
      timeout: 15000,
    });

    await expect(page.getByTestId("attention-section")).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId("attention-section")).toContainText(
      "Needs attention"
    );
    const ring = page.getByTestId("list-ring-Food & Dining");
    await expect(ring).toBeVisible({ timeout: 10000 });
    await expect(ring).toHaveAttribute("data-band", "over");
    // Sticky shows over-BY money, not just a count.
    await expect(page.getByTestId("list-summary")).toContainText("over", {
      timeout: 10000,
    });
  });

  test("parent drill opens the filtered ledger", async ({ page }) => {
    await openList(page);
    await logGroceriesExpense(page);
    await expect(page.getByTestId("manager-root")).toBeVisible({
      timeout: 15000,
    });

    await page.getByTestId("ledger-Food & Dining").click();
    await expect(page).toHaveURL(/\/ledger/, { timeout: 10000 });
    await expect(page.getByTestId("ledger-view")).toBeVisible({
      timeout: 15000,
    });
    // Reports→ledger subtree contract reused verbatim: the chip names the
    // subtree root and the rows are its transactions.
    await expect(page.getByTestId("ledger-chip-category")).toContainText(
      "Food & Dining",
      { timeout: 10000 }
    );
    await expect(page.getByTestId("ledger-row").first()).toBeVisible({
      timeout: 10000,
    });
  });

  test("summary stays stuck while the list scrolls", async ({ page }) => {
    await openList(page);

    const summary = page.getByTestId("list-summary");
    await expect(summary).toBeVisible();
    await page.getByTestId(/parent-card-/).last().scrollIntoViewIfNeeded();
    await expect(summary).toBeVisible();
    const box = await summary.boundingBox();
    expect(box, "sticky summary has a layout box").not.toBeNull();
    expect(box!.y).toBeLessThan(80);
  });

  test("expand/collapse works under reduced motion", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await openList(page);

    await page.getByTestId("toggle-Food & Dining").click();
    await expect(page.getByTestId("sub-row-Groceries")).toBeVisible({
      timeout: 10000,
    });
    await page.getByTestId("toggle-Food & Dining").click();
    await expect(page.getByTestId("sub-row-Groceries")).toBeHidden({
      timeout: 5000,
    });
    await context.close();
  });
});
