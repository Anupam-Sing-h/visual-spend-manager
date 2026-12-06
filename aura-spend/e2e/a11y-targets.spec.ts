import { expect, test, type Page } from "@playwright/test";
import {
  PUBLIC_ROUTES,
  REPORT_ONLY,
  seedExpense,
  waitForFiniteAnimations,
  waitForRoute,
  writeA11yReport,
} from "./a11y-helpers";
import { confirmCurrencyIfPresent, openQuickLogDrawer } from "./helpers";

/** Wait for finite mount/drawer animations before sampling hit targets. */
async function measureTargets(
  page: Page,
  rootSelector?: string,
): Promise<Target[]> {
  await waitForFiniteAnimations(page, {
    timeout: 2500,
    throwOnTimeout: true,
    settledSelector: rootSelector,
  });
  return page.evaluate(collectTargets, rootSelector);
}

const VIEWPORTS = [320, 360, 390, 414, 768] as const;
const HEIGHT = 844;

interface Target {
  tag: string;
  selector: string;
  testid: string | null;
  name: string;
  box: { width: number; height: number };
  sizePass: boolean;
  probe: number;
  probePass: boolean;
  namePass: boolean;
  pass: boolean;
}

for (const width of VIEWPORTS) {
  test(`${width}px: interactive targets are 44pt and named`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await seedExpense(page);

    const routes: Array<{ route: string; path: string; targets: Target[] }> =
      [];
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route.path);
      await waitForRoute(page, route);
      const targets = await measureTargets(page);
      routes.push({ route: route.name, path: route.path, targets });
    }

    const reportsRoute = PUBLIC_ROUTES.find(
      (route) => route.name === "reports",
    );
    if (!reportsRoute) throw new Error("reports route missing");
    await page.goto("/reports");
    await waitForRoute(page, reportsRoute);
    await page.locator("#reports-tab-categories").click();
    await expect(page.getByTestId("donut-legend")).toBeVisible({
      timeout: 15000,
    });
    const categoriesTargets = await measureTargets(page);
    expect(
      categoriesTargets.some((target) =>
        target.testid?.startsWith("donut-legend-"),
      ),
    ).toBe(true);
    routes.push({
      route: "reports-categories",
      path: "/reports#categories",
      targets: categoriesTargets,
    });
    await page.locator("#reports-tab-trends").click();
    await expect(page.getByTestId("trends-section")).toBeVisible({
      timeout: 15000,
    });
    const trendsTargets = await measureTargets(page);
    expect(
      trendsTargets.some((target) => target.testid?.startsWith("pace-")),
    ).toBe(true);
    routes.push({
      route: "reports-trends",
      path: "/reports#trends",
      targets: trendsTargets,
    });

    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await openQuickLogDrawer(page);
    const quickLogTargets = await measureTargets(
      page,
      '[data-testid="sheet-content"]',
    );
    expect(
      quickLogTargets.some((target) => target.testid === "browse-toggle"),
    ).toBe(true);
    routes.push({
      route: "drawer-quicklog",
      path: "/",
      targets: quickLogTargets,
    });

    await page.goto("/categories");
    await expect(page.getByTestId("manager-root")).toBeVisible({
      timeout: 20000,
    });
    await page.getByTestId("categories-create-fab").click();
    await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
    await expect(page.getByTestId("category-edit-drawer")).toBeVisible({
      timeout: 15000,
    });
    const categoryTargets = await measureTargets(
      page,
      '[data-testid="category-edit-drawer"]',
    );
    expect(
      categoryTargets.some((target) => target.testid === "drawer-cap"),
    ).toBe(true);
    routes.push({
      route: "drawer-category",
      path: "/categories",
      targets: categoryTargets,
    });

    await page.goto("/ledger");
    await expect(page.getByTestId("ledger-view")).toBeVisible({
      timeout: 20000,
    });
    await page.getByTestId("ledger-search").fill("4");
    await page.getByTestId("ledger-type-trigger").click();
    await page.getByTestId("ledger-type-expense").click();
    await page.getByTestId("ledger-category-trigger").click();
    await page.locator('[data-testid^="ledger-cat-"]').nth(1).click();
    await page.getByTestId("preset-this-month").click();
    await expect(page.getByTestId("ledger-active-filters")).toBeVisible({
      timeout: 5000,
    });
    await expect(page.getByTestId("ledger-clear-all")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Clear search" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Clear type filter" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Clear category filter" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Clear date filter" }),
    ).toBeVisible();
    const ledgerTargets = await measureTargets(page);
    expect(
      ledgerTargets.some((target) => target.testid === "ledger-clear-all"),
    ).toBe(true);
    routes.push({
      route: "ledger-filtered",
      path: "/ledger (search, type, category, date)",
      targets: ledgerTargets,
    });

    writeA11yReport(`targets-${width}.json`, {
      width,
      height: HEIGHT,
      generatedAt: new Date().toISOString(),
      routes,
    });

    const failures = routes.flatMap((route) =>
      route.targets
        .filter((target) => !target.pass)
        .map((target) => ({ route: route.route, ...target })),
    );

    if (REPORT_ONLY) {
      test.info().annotations.push({
        type: "a11y",
        description: `${width}px: ${failures.length} under-44 or unnamed targets`,
      });
      expect(failures.length).toBeGreaterThanOrEqual(0);
      return;
    }

    expect(
      failures.map(
        (failure) =>
          `${failure.route} ${failure.selector} ${failure.box.width}x${failure.box.height} probe=${failure.probe} name="${failure.name}"`,
      ),
      `${width}px: under-44 or unnamed targets`,
    ).toEqual([]);
  });
}

function collectTargets(rootSelector?: string): Target[] {
  const SELECTOR = [
    "a[href]",
    "button",
    'input:not([type="hidden"])',
    "select",
    "textarea",
    '[role="button"]',
    '[role="link"]',
    '[role="tab"]',
    '[role="switch"]',
    '[role="checkbox"]',
    '[role="radio"]',
    '[tabindex]:not([tabindex="-1"])',
  ].join(", ");

  const selectorFor = (element: HTMLElement): string => {
    const testid = element.getAttribute("data-testid");
    if (testid) return `[data-testid="${testid}"]`;
    const aria = element.getAttribute("aria-label");
    if (aria) return `${element.tagName.toLowerCase()}[aria-label="${aria}"]`;
    if (element.id) return `#${element.id}`;
    const parts: string[] = [];
    let node: HTMLElement | null = element;
    while (node && node !== document.body && parts.length < 4) {
      const parent: HTMLElement | null = node.parentElement;
      if (!parent) break;
      const index = Array.from(parent.children).indexOf(node) + 1;
      parts.unshift(`${node.tagName.toLowerCase()}:nth-child(${index})`);
      node = parent;
    }
    return parts.join(" > ");
  };

  const accessibleName = (element: HTMLElement): string => {
    const labelledby = element.getAttribute("aria-labelledby");
    const labelledText = labelledby
      ? labelledby
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? "")
          .join(" ")
      : "";
    const labels =
      "labels" in element && (element as HTMLInputElement).labels
        ? Array.from((element as HTMLInputElement).labels!)
            .map((label) => label.textContent ?? "")
            .join(" ")
        : "";
    const text = Array.from(element.childNodes)
      .filter(
        (node) =>
          !(node instanceof Element && node.closest('[aria-hidden="true"]')),
      )
      .map((node) => node.textContent ?? "")
      .join("")
      .trim();
    return [
      element.getAttribute("aria-label") ?? "",
      labelledText,
      labels,
      element.getAttribute("alt") ?? "",
      element.getAttribute("title") ?? "",
      text,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
  };

  const visible = (element: HTMLElement): boolean => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.visibility !== "hidden" &&
      style.display !== "none" &&
      style.opacity !== "0" &&
      !element.closest('[aria-hidden="true"]') &&
      !element.closest("[inert]")
    );
  };

  const root = rootSelector
    ? document.querySelector<HTMLElement>(rootSelector)
    : document;
  if (!root) return [];

  return Array.from(root.querySelectorAll<HTMLElement>(SELECTOR))
    .filter(visible)
    .filter(
      (element) =>
        !(element as HTMLButtonElement).disabled &&
        element.getAttribute("aria-disabled") !== "true",
    )
    .map((element) => {
      const rect = element.getBoundingClientRect();
      const labels =
        "labels" in element && (element as HTMLInputElement).labels
          ? (element as HTMLInputElement).labels!
          : null;
      const label = labels && labels.length > 0 ? labels[0] : null;
      const labelRect = label?.getBoundingClientRect() ?? null;
      const useLabel =
        labelRect !== null &&
        labelRect.width >= 44 &&
        labelRect.height >= 44;
      const target = useLabel ? label! : element;
      const targetRect = useLabel ? labelRect! : rect;
      const box = {
        width: Math.round(targetRect.width * 100) / 100,
        height: Math.round(targetRect.height * 100) / 100,
      };
      const name = accessibleName(element);
      const sizePass = targetRect.width >= 44 && targetRect.height >= 44;

      let probe = 0;
      if (!sizePass && targetRect.width > 0 && targetRect.height > 0) {
        const cx = targetRect.left + targetRect.width / 2;
        const cy = targetRect.top + targetRect.height / 2;
        const xs = [cx - 22, cx, cx + 22];
        const ys = [cy - 22, cy, cy + 22];
        for (const x of xs) {
          for (const y of ys) {
            if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) {
              continue;
            }
            const hit = document.elementFromPoint(x, y);
            if (hit !== null && target.contains(hit)) probe += 1;
          }
        }
      }

      const probePass = probe >= 9;
      const namePass = name.length > 0;
      return {
        tag: element.tagName.toLowerCase(),
        selector: selectorFor(element),
        testid: element.getAttribute("data-testid"),
        name,
        box,
        sizePass,
        probe,
        probePass,
        namePass,
        pass: (sizePass || probePass) && namePass,
      };
    });
}
