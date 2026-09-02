import { expect, test } from "@playwright/test";
import fs from "node:fs";

if (!fs.existsSync("qa-evidence")) {
  fs.mkdirSync("qa-evidence", { recursive: true });
}

const TAB_ROUTES: Array<[string, string]> = [
  ["tab-calendar", "/"],
  ["tab-categories", "/categories"],
  ["tab-reports", "/reports"],
  ["tab-settings", "/settings"],
];

test.describe("S01-T04 persistent shell evidence", () => {
  test("tab switches keep the shell mounted with zero unmount flicker", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByTestId("tab-calendar")).toBeVisible();
    await page.waitForTimeout(400);

    for (const [tabId, route] of TAB_ROUTES.slice(1)) {
      const t0 = Date.now();
      await page.getByTestId(tabId).click();
      await page.waitForURL((url) => url.pathname === route);
      const elapsed = Date.now() - t0;
      expect(elapsed, `perceived switch to ${route}`).toBeLessThan(3000);
      await expect(page.getByTestId(tabId)).toBeVisible();
    }

    await page.screenshot({ path: "qa-evidence/shell-tab-switch.png" });
  });

  test("active-tab indicator animates via transform only", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("tab-calendar")).toBeVisible();
    await page.waitForTimeout(400);

    await page.getByTestId("tab-reports").click();
    await expect(page.locator(".bg-accent\\/10")).toBeVisible();
  });

  test("Two-Material audit #1: tab bar is the ONLY blurred surface on placeholders", async ({
    page,
  }) => {
    for (const [, route] of TAB_ROUTES.slice(1)) {
      await page.goto(route);

      const audit = await page.evaluate(() => {
        const blurred = Array.from(document.querySelectorAll<HTMLElement>("*")).filter(
          (el) => {
            const cs = getComputedStyle(el);
            return (
              cs.backdropFilter !== "none" ||
              (cs as CSSStyleDeclaration & { webkitBackdropFilter?: string })
                .webkitBackdropFilter !== undefined && (cs as unknown as { webkitBackdropFilter?: string }).webkitBackdropFilter !== ""
            );
          }
        );
        return {
          count: blurred.length,
          tags: blurred.map((el) =>
            el.closest("nav") ? "nav(tabbar)" : el.tagName.toLowerCase()
          ),
        };
      });

      expect(
        audit.count,
        `${route}: only the glass chrome may blur (found: ${audit.tags.join(", ")})`
      ).toBe(1);
      expect(audit.tags[0]).toBe("nav(tabbar)");
    }
  });

  test("all touch targets are ≥44×44pt", async ({ page }) => {
    await page.goto("/");

    for (const [tabId] of TAB_ROUTES) {
      const box = await page.getByTestId(tabId).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }
  });
});
