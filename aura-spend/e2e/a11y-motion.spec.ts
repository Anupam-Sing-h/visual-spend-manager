import { expect, test, type Page } from "@playwright/test";
import { REPORT_ONLY, seedExpense, writeA11yReport } from "./a11y-helpers";
import { confirmCurrencyIfPresent, openQuickLogDrawer } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

const THRESHOLD_MS = 10;

interface MotionSample {
  rootSelector: string;
  found: boolean;
  running: Array<{ duration: number; target: string }>;
  slow: Array<{
    tag: string;
    testid: string | null;
    transition: string;
    animation: string;
  }>;
}

async function sampleSurface(
  page: Page,
  rootSelector: string,
): Promise<MotionSample> {
  return page.evaluate(
    ({ rootSelector, threshold }) => {
      const root = document.querySelector<HTMLElement>(rootSelector);
      if (!root) {
        return { rootSelector, found: false, running: [], slow: [] };
      }

      const parse = (value: string): number =>
        value
          .split(",")
          .map((part) => {
            const trimmed = part.trim();
            if (trimmed.endsWith("ms")) return Number.parseFloat(trimmed);
            if (trimmed.endsWith("s")) return Number.parseFloat(trimmed) * 1000;
            return 0;
          })
          .reduce((max, ms) => Math.max(max, ms), 0);

      const running = document
        .getAnimations()
        .filter((animation) => animation.playState === "running")
        .filter((animation) => {
          const target =
            (animation.effect as KeyframeEffect | null)?.target ?? null;
          return target !== null && root.contains(target);
        })
        .map((animation) => {
          const timing = animation.effect?.getTiming();
          return {
            duration:
              typeof timing?.duration === "number" ? timing.duration : 0,
            target:
              (
                (animation.effect as KeyframeEffect | null)?.target as
                  | Element
                  | null
              )?.tagName ?? "unknown",
          };
        })
        .filter((animation) => animation.duration > threshold);

      const nodes = [
        root,
        ...Array.from(root.querySelectorAll<HTMLElement>("*")),
      ].slice(0, 500);
      const slow = nodes
        .flatMap((element) => {
          const style = getComputedStyle(element);
          const transition = parse(style.transitionDuration);
          const animation = parse(style.animationDuration);
          if (transition <= threshold && animation <= threshold) return [];
          return [
            {
              tag: element.tagName.toLowerCase(),
              testid: element.getAttribute("data-testid"),
              transition: style.transitionDuration,
              animation: style.animationDuration,
            },
          ];
        })
        .slice(0, 50);

      return { rootSelector, found: true, running, slow };
    },
    { rootSelector, threshold: THRESHOLD_MS },
  );
}

async function record(
  page: Page,
  surface: string,
  rootSelector: string,
): Promise<void> {
  const result = await sampleSurface(page, rootSelector);
  writeA11yReport(`motion-${surface}.json`, {
    surface,
    generatedAt: new Date().toISOString(),
    thresholdMs: THRESHOLD_MS,
    ...result,
  });

  if (REPORT_ONLY) {
    test.info().annotations.push({
      type: "a11y",
      description: `${surface}: ${result.running.length} running, ${result.slow.length} slow`,
    });
    expect(result.found).toBe(true);
    return;
  }

  expect(result.found, `${surface}: surface not found`).toBe(true);
  expect(
    result.running,
    `${surface}: reduced-motion animations still running`,
  ).toEqual([]);
  expect(
    result.slow,
    `${surface}: computed motion durations above ${THRESHOLD_MS}ms`,
  ).toEqual([]);
}

test.describe("Issue #24 reduced-motion surface audit", () => {
  test("quick-log drawer", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await openQuickLogDrawer(page);
    await record(page, "quick-log-drawer", '[data-testid="sheet-content"]');
  });

  test("save notice", async ({ page }) => {
    await seedExpense(page);
    await expect(page.locator("[data-notice]").first()).toBeVisible({
      timeout: 10000,
    });
    await record(page, "save-notice", '[data-testid="notice-host"]');
  });

  test("reports chart mount", async ({ page }) => {
    await seedExpense(page);
    await page.goto("/reports");
    await expect(page.getByTestId("reports-header")).toBeVisible({
      timeout: 20000,
    });
    await page.locator("#reports-tab-categories").click();
    await expect(page.getByTestId("donut-legend")).toBeVisible({
      timeout: 15000,
    });
    await record(page, "reports-chart", '[data-testid="categories-donut-card"]');
  });

  test("period navigation", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await page.getByLabel("Previous month").click();
    await page.waitForTimeout(50);
    await record(page, "period-nav", "body");
  });

  test("tab press", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await page.getByTestId("tab-reports").click();
    await expect(page.getByTestId("reports-header")).toBeVisible({
      timeout: 20000,
    });
    await record(page, "tab-press", "body");
  });

  test("tree cascade", async ({ page }) => {
    await seedExpense(page);
    await page.goto("/categories");
    await expect(page.getByTestId("manager-root")).toBeVisible({
      timeout: 20000,
    });
    await page.getByRole("tab", { name: "Tree" }).click();
    const toggle = page.getByTestId("tree-toggle-Food & Dining");
    await expect(toggle).toBeVisible({ timeout: 10000 });
    await toggle.click();
    await record(page, "tree-cascade", '[data-testid="tree-canvas"]');
  });

  test("category edit drawer", async ({ page }) => {
    await seedExpense(page);
    await page.goto("/categories");
    await expect(page.getByTestId("manager-root")).toBeVisible({
      timeout: 20000,
    });
    await page.getByTestId("categories-create-fab").click();
    await expect(page.getByTestId("category-edit-drawer")).toBeVisible({
      timeout: 15000,
    });
    await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
    await record(
      page,
      "category-edit-drawer",
      '[data-testid="category-edit-drawer"]',
    );
  });
});
