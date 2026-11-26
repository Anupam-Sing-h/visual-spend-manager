import { expect, test, type Page } from "@playwright/test";
import {
  CONTRAST_ONLY,
  PUBLIC_ROUTES,
  V2_THEMES,
  auditSurface,
  bootTheme,
  gotoRoute,
  seedExpense,
  type RouteSpec,
} from "./a11y-helpers";
import { confirmCurrencyIfPresent, openQuickLogDrawer } from "./helpers";

/**
 * Issue #42 follow-up 1: per-theme contrast gate for the four v2 palettes
 * (porcelain, sandstone, evergreen, midnight).
 *
 * The `legacy-frost-light-contrast` waiver is scoped to the frost-light
 * default boot, so no accepted exception can match a v2-theme run: any
 * color-contrast finding on a v2 surface fails this suite. The sweep boots
 * each theme through the app's own persistence path (the inline bootstrap
 * in layout.tsx), renders the same 13 surfaces as the default audit with
 * the same seed data, and scans color-contrast only. Non-contrast rules and
 * 44pt targets are theme-independent and stay in the default audit.
 *
 * Accent roles are not swept here: every v2 theme × accent pair is AA-gated
 * at unit level in src/test/theme-contrast.test.ts against the real
 * globals.css tokens. This sweep boots the app default accent and never
 * touches accent storage.
 */

interface OverlaySurface extends RouteSpec {
  open: (page: Page) => Promise<void>;
}

const OVERLAY_SURFACES: OverlaySurface[] = [
  {
    name: "reports-categories",
    path: "/reports",
    ready: "reports-header",
    open: async (page: Page) => {
      await seedExpense(page);
      await page.goto("/reports");
      await expect(page.getByTestId("reports-header")).toBeVisible({
        timeout: 20000,
      });
      await page.locator("#reports-tab-categories").click();
      await expect(page.getByTestId("donut-legend")).toBeVisible({
        timeout: 15000,
      });
    },
  },
  {
    name: "reports-trends",
    path: "/reports",
    ready: "reports-header",
    open: async (page: Page) => {
      await seedExpense(page);
      await page.goto("/reports");
      await expect(page.getByTestId("reports-header")).toBeVisible({
        timeout: 20000,
      });
      await page.locator("#reports-tab-trends").click();
      await expect(page.getByTestId("trends-section")).toBeVisible({
        timeout: 15000,
      });
    },
  },
  {
    name: "drawer-quicklog",
    path: "/",
    ready: "calendar-grid",
    open: async (page: Page) => {
      await page.goto("/");
      await expect(page.getByTestId("calendar-grid")).toBeVisible({
        timeout: 20000,
      });
      await openQuickLogDrawer(page);
    },
  },
  {
    name: "drawer-category",
    path: "/categories",
    ready: "manager-root",
    open: async (page: Page) => {
      await page.goto("/categories");
      await expect(page.getByTestId("manager-root")).toBeVisible({
        timeout: 20000,
      });
      await page.getByTestId("categories-create-fab").click();
      await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
      await expect(page.getByTestId("category-edit-drawer")).toBeVisible({
        timeout: 15000,
      });
    },
  },
];

test.describe("Issue #42 v2 theme contrast audit", () => {
  for (const theme of V2_THEMES) {
    for (const route of PUBLIC_ROUTES) {
      test(`${theme}/${route.name}: contrast`, async ({ page }) => {
        await bootTheme(page, theme);
        await gotoRoute(page, route);
        await auditSurface(page, route, {
          expectedTheme: theme,
          rules: CONTRAST_ONLY,
        });
      });
    }

    for (const surface of OVERLAY_SURFACES) {
      test(`${theme}/${surface.name}: contrast`, async ({ page }) => {
        await bootTheme(page, theme);
        await surface.open(page);
        await auditSurface(page, surface, {
          expectedTheme: theme,
          rules: CONTRAST_ONLY,
        });
      });
    }
  }
});
