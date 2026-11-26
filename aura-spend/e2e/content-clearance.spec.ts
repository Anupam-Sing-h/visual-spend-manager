import { expect, test } from "@playwright/test";

/**
 * P0-09 content clearance (F13): one shared bottom inset
 * (tab bar + FAB + safe-area) on every scroll container.
 *
 * Every route root uses .pb-content-clearance (8rem + safe-area) on top of
 * the shell's base pb-28, so when scrolled to the end the last real content
 * ends above the fixed FAB / tab bar — never hidden behind it.
 */
const ROUTES = ["/", "/categories", "/reports", "/ledger", "/settings"];

test.describe("P0-09 content clearance", () => {
  test("every route root uses the shared clearance token", async ({ page }) => {
    for (const route of ROUTES) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page.locator("nav[aria-label='Primary']")).toBeVisible();

      // The clearance lives on the route scroll container — the page
      // wrapper or, for /categories, the inner manager view.
      const root = page.locator("#shell-content .pb-content-clearance").first();
      await expect(root).toBeAttached();

      // 8rem = 128px at the default 16px root font size.
      const pb = await root.evaluate((el) =>
        parseFloat(getComputedStyle(el).paddingBottom)
      );
      expect(pb, `${route} shared clearance >= 8rem`).toBeGreaterThanOrEqual(127);
    }
  });

  test("last content ends above the FAB / tab bar when scrolled to the end", async ({
    page,
  }) => {
    for (const route of ROUTES) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page.locator("nav[aria-label='Primary']")).toBeVisible();
      await page.waitForTimeout(400);

      await page.evaluate(() =>
        window.scrollTo(0, document.body.scrollHeight)
      );
      await page.waitForTimeout(300);

      const audit = await page.evaluate(() => {
        const shell = document.getElementById("shell-content")!;
        const nav = shell.parentElement!.querySelector("nav")!;
        const navTop = nav.getBoundingClientRect().top;

        const fabTops = ["fab", "categories-create-fab", "reports-ledger-fab"]
          .map((id) => document.querySelector(`[data-testid="${id}"]`))
          .filter(
            (el): el is HTMLElement =>
              el instanceof HTMLElement && el.offsetParent !== null
          )
          .map((el) => el.getBoundingClientRect().top);
        const chromeTop = Math.min(navTop, ...fabTops);

        // Leaf content only (no element children) so container padding
        // boxes (which carry the clearance) never inflate the measurement.
        // Fixed chrome (the page-owned FABs render INSIDE the route tree)
        // and SVG icon geometry are not content — exclude them.
        const leaves = Array.from(shell.querySelectorAll("*")).filter((el) => {
          if (el.children.length !== 0) return false;
          if (el instanceof SVGElement) return false;
          const cs = getComputedStyle(el);
          if (cs.position === "fixed") return false;
          if (el.closest('[data-testid="fab"], [data-testid="categories-create-fab"], [data-testid="reports-ledger-fab"]'))
            return false;
          const r = el.getBoundingClientRect();
          if (r.height <= 0 || r.width <= 0 || r.bottom <= 0) return false;
          return ((el.textContent ?? "").trim().length > 0);
        });
        const lastBottom = Math.max(
          ...leaves.map((el) => el.getBoundingClientRect().bottom),
          0
        );
        return { lastBottom, chromeTop, navTop, leafCount: leaves.length };
      });

      expect(audit.leafCount, `${route} has measurable content`).toBeGreaterThan(0);
      expect(
        audit.lastBottom,
        `${route}: last content (${Math.round(audit.lastBottom)}px) ends above fixed chrome (${Math.round(audit.chromeTop)}px)`
      ).toBeLessThanOrEqual(audit.chromeTop + 1);
    }
  });
});
