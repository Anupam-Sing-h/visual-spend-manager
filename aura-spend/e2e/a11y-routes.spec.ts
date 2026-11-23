import { expect, test, type Page } from "@playwright/test";
import {
  PUBLIC_ROUTES,
  REPORT_ONLY,
  applyExceptions,
  expectClean,
  gotoRoute,
  loadExceptions,
  runAxe,
  seedExpense,
  writeA11yReport,
  type RouteSpec,
} from "./a11y-helpers";
import { confirmCurrencyIfPresent, openQuickLogDrawer } from "./helpers";

test.describe("Issue #24 axe route audit", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`${route.name}: no unexcepted violations`, async ({ page }) => {
      await gotoRoute(page, route);
      const violations = await runAxe(page, route);
      const { unexcepted, stale } = applyExceptions(
        violations,
        loadExceptions(),
      );
      writeA11yReport(`axe-${route.name}.json`, {
        route: route.name,
        path: route.path,
        generatedAt: new Date().toISOString(),
        violations,
        unexcepted,
        stale,
      });
      if (REPORT_ONLY) {
        test.info().annotations.push({
          type: "a11y",
          description: `${route.name}: ${violations.length} total, ${unexcepted.length} unexcepted`,
        });
      }
      expectClean(route.name, unexcepted, stale);
    });
  }

  test("reports-categories: no unexcepted violations", async ({ page }) => {
    await seedExpense(page);
    await page.goto("/reports");
    await expect(page.getByTestId("reports-header")).toBeVisible({
      timeout: 20000,
    });
    await page.locator("#reports-tab-categories").click();
    await expect(page.getByTestId("donut-legend")).toBeVisible({
      timeout: 15000,
    });
    await auditSurface(page, {
      name: "reports-categories",
      path: "/reports",
      ready: "reports-header",
    });
  });

  test("reports-trends: no unexcepted violations", async ({ page }) => {
    await seedExpense(page);
    await page.goto("/reports");
    await expect(page.getByTestId("reports-header")).toBeVisible({
      timeout: 20000,
    });
    await page.locator("#reports-tab-trends").click();
    await expect(page.getByTestId("trends-section")).toBeVisible({
      timeout: 15000,
    });
    await auditSurface(page, {
      name: "reports-trends",
      path: "/reports",
      ready: "reports-header",
    });
  });

  test("drawer-quicklog: no unexcepted violations", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await openQuickLogDrawer(page);
    await auditSurface(page, {
      name: "drawer-quicklog",
      path: "/",
      ready: "calendar-grid",
    });
  });

  test("drawer-category: no unexcepted violations", async ({ page }) => {
    await page.goto("/categories");
    await expect(page.getByTestId("manager-root")).toBeVisible({
      timeout: 20000,
    });
    await page.getByTestId("categories-create-fab").click();
    await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
    await expect(page.getByTestId("category-edit-drawer")).toBeVisible({
      timeout: 15000,
    });
    await auditSurface(page, {
      name: "drawer-category",
      path: "/categories",
      ready: "manager-root",
    });
  });
});

async function auditSurface(page: Page, route: RouteSpec): Promise<void> {
  const violations = await runAxe(page, route);
  const { unexcepted, stale } = applyExceptions(violations, loadExceptions());
  writeA11yReport(`axe-${route.name}.json`, {
    route: route.name,
    path: route.path,
    generatedAt: new Date().toISOString(),
    violations,
    unexcepted,
    stale,
  });
  if (REPORT_ONLY) {
    test.info().annotations.push({
      type: "a11y",
      description: `${route.name}: ${violations.length} total, ${unexcepted.length} unexcepted`,
    });
  }
  expectClean(route.name, unexcepted, stale);
}
