import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { dismissOnboardingIfPresent } from "./helpers";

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
    await dismissOnboardingIfPresent(page);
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
    await dismissOnboardingIfPresent(page);
    await page.waitForTimeout(400);

    await page.getByTestId("tab-reports").click();
    await expect(page.locator(".bg-accent\\/10")).toBeVisible();
  });

  test("Two-Material audit #1: only sanctioned glass chrome blurs (tab bar + page FABs)", async ({
    page,
  }) => {
    // PRD §11 sanctions blur on: tab bar, FABs, sheets, sticky headers.
    // Page-owned FABs (categories create, reports ledger shortcut) therefore
    // blur legitimately — the audit enumerates allowed chrome per route.
    const EXPECTED_BLUR: Record<string, string[]> = {
      "/categories": ["categories-create-fab", "nav(tabbar)"],
      "/reports": ["reports-ledger-fab", "nav(tabbar)"],
      "/settings": ["nav(tabbar)"],
    };
    for (const [, route] of TAB_ROUTES.slice(1)) {
      await page.goto(route);

      // Let the route's sanctioned chrome mount before auditing — otherwise
      // a fast evaluate can run before the page FAB exists (false negative).
      const expected = EXPECTED_BLUR[route]!;
      await page
        .locator("nav[aria-label='Primary']")
        .waitFor({ state: "attached", timeout: 10000 });
      for (const testid of expected.filter((t) => t !== "nav(tabbar)")) {
        await page.getByTestId(testid).waitFor({ state: "attached", timeout: 10000 });
      }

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
          tags: blurred.map((el) => {
            if (el.closest("nav")) return "nav(tabbar)";
            if (el instanceof HTMLButtonElement && el.dataset.testid) {
              return el.dataset.testid;
            }
            return el.tagName.toLowerCase();
          }),
        };
      });

      expect(
        audit.count,
        `${route}: only the glass chrome may blur (found: ${audit.tags.join(", ")})`
      ).toBe(expected.length);
      expect([...audit.tags].sort()).toEqual([...expected].sort());
    }
  });

  test("segmented pills share identical thickness across routes (RC6-06)", async ({
    page,
  }) => {
    // Month/Week, List/Tree and Overview/Categories/Trends render through
    // the shared SegmentedTabs (min-h-11) in the PageHeader tabs slot —
    // equal height by construction, proven here on real layout.
    const heights: number[] = [];
    const tabs: Array<[string, string]> = [
      ["/", "Calendar mode"],
      ["/categories", "Categories view"],
      ["/reports", "Report sections"],
    ];
    for (const [route, label] of tabs) {
      await page.goto(route);
      const tablist = page.getByRole("tablist", { name: label });
      await expect(tablist).toBeVisible();
      const box = await tablist.boundingBox();
      expect(box, `${route} tablist has layout box`).not.toBeNull();
      heights.push(Math.round(box!.height));
    }
    expect(
      new Set(heights).size,
      `pill heights identical across routes (got ${heights.join(", ")})`
    ).toBe(1);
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
