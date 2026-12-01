import { expect, test, type Page } from "@playwright/test";
import { dismissOnboardingIfPresent, waitForTaxonomySeed } from "./helpers";

/**
 * Tree polish (P2-06).
 *
 * Folded parents stretch wide with a child-count pill and badge ring
 * (the ring owns budget health — no bars);
 * expand/collapse runs a closing exit (never synchronous); zoom steps span
 * the D11 bounds with button parity; spotlight rests disabled when nothing
 * is over budget. Fresh vaults boot-seed "Food & Dining" (Groceries +
 * Restaurants), so no manual category setup is needed. Ring-positive
 * coverage lives in unit tests (rings need a budget cap); here the uncapped
 * folded card proves the inert-track wiring.
 */

async function openTree(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await dismissOnboardingIfPresent(page);
  // Issue #56: wait for the atomic starter install before the full reload.
  await waitForTaxonomySeed(page);
  await page.goto("/categories");
  await expect(page.getByTestId("manager-root")).toBeVisible({
    timeout: 15000,
  });
  await page.getByTestId("segment-tree").click();
  await expect(page.getByTestId("tree-canvas")).toBeVisible({
    timeout: 10000,
  });
}

test.describe("tree polish", () => {
  test("folded parent shows count pill and no bar", async ({
    page,
  }) => {
    await openTree(page);

    await expect(page.getByTestId("tree-node-Food & Dining")).toBeVisible();
    await expect(page.getByTestId("tree-count-Food & Dining")).toHaveText(
      "2 sub"
    );
    // No budget cap fresh: uncapped nodes carry no health ring, and folded
    // cards render no bar — the ring owns budget health.
    await expect(
      page.getByTestId("budget-bar-Food & Dining-folded")
    ).toHaveCount(0);
    await expect(
      page.getByTestId("tree-ring-Food & Dining")
    ).toHaveCount(0);
  });

  test("expand reveals children; collapse exits before pruning", async ({
    page,
  }) => {
    await openTree(page);

    await page.getByTestId("tree-toggle-Food & Dining").click();
    await expect(page.getByTestId("tree-node-Groceries")).toBeVisible({
      timeout: 10000,
    });

    await page.getByTestId("tree-toggle-Food & Dining").click();
    // Exit runs before prune (the closing data-state itself is
    // unit-proven; e2e asserts the settled contract, never synchronously).
    await expect(page.getByTestId("tree-node-Groceries")).toBeHidden({
      timeout: 5000,
    });
  });

  test("zoom steps span the D11 bounds with button parity", async ({
    page,
  }) => {
    await openTree(page);

    const out = page.getByTestId("zoom-out");
    const into = page.getByTestId("zoom-in");
    // Default entry is 0.75×: one click out to the 0.5 floor…
    await out.click();
    await expect(out).toBeDisabled();
    // …four clicks in to the 1.5 ceiling, then reset restores entry.
    await into.click();
    await into.click();
    await into.click();
    await into.click();
    await expect(into).toBeDisabled();
    await page.getByTestId("zoom-reset").click();
    await expect(out).toBeEnabled();
    await expect(into).toBeEnabled();
  });

  test("spotlight rests disabled with nothing over budget", async ({
    page,
  }) => {
    await openTree(page);

    const spot = page.getByTestId("tree-spotlight");
    await expect(spot).toBeDisabled();
    await expect(spot).toHaveAttribute("aria-pressed", "false");
  });

  test("canvas starts minimized and expands to full", async ({ page }) => {
    await openTree(page);

    const canvas = page.getByTestId("tree-canvas");
    const toggle = page.getByTestId("tree-canvas-toggle");
    // Minimized by default (covers the screen zone) with a fade hint…
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("tree-canvas-fade")).toBeVisible();
    const minimizedBox = await canvas.boundingBox();
    // …Expand reveals the full forest, collapse restores the window.
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("tree-canvas-fade")).toBeHidden();
    const openBox = await canvas.boundingBox();
    expect(openBox!.height).toBeGreaterThanOrEqual(minimizedBox!.height);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    const backBox = await canvas.boundingBox();
    expect(backBox!.height).toBeLessThanOrEqual(openBox!.height);
  });

  test("expand/collapse works under reduced motion", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await openTree(page);

    await page.getByTestId("tree-toggle-Food & Dining").click();
    await expect(page.getByTestId("tree-node-Groceries")).toBeVisible({
      timeout: 10000,
    });
    await page.getByTestId("tree-toggle-Food & Dining").click();
    await expect(page.getByTestId("tree-node-Groceries")).toBeHidden({
      timeout: 5000,
    });
    await context.close();
  });
});
