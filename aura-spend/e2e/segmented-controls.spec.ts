import { expect, test, type Locator, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

const WIDTHS = [360, 390] as const;
const HEIGHT = 844;
const THEMES = [
  "aurora-sage",
  "twilight-slate",
  "frost-light",
  "oled-black",
  "porcelain",
  "sandstone",
  "evergreen",
  "midnight",
] as const;
const ARTIFACT_DIR = path.join("qa-evidence", "issue-15-segmented-controls");

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface OptionGeometry {
  name: string;
  box: Box;
  lineCount: number;
  labelInside: boolean;
  scrollWidth: number;
  clientWidth: number;
}

interface ControlGeometry {
  box: Box;
  scrollWidth: number;
  clientWidth: number;
  options: OptionGeometry[];
}

function boxOf(box: Box | null): Box {
  if (box === null) throw new Error("Expected a layout box");
  return box;
}

function expectSameBox(before: Box, after: Box) {
  expect(Math.abs(before.x - after.x)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(before.y - after.y)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(before.width - after.width)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(before.height - after.height)).toBeLessThanOrEqual(0.5);
}

async function seedTheme(page: Page, theme: (typeof THEMES)[number]) {
  await page.addInitScript(
    ({ themeInner }) => {
      window.localStorage.setItem(
        "auraspend-view-prefs",
        JSON.stringify({
          activeMonth: "2026-08",
          activeDate: "2026-08-14",
          viewMode: "month",
        }),
      );
      window.localStorage.setItem("auraspend-theme", themeInner);
      window.localStorage.setItem("auraspend-accent", "emerald");
    },
    { themeInner: theme },
  );
}

async function openRoute(
  page: Page,
  route: string,
  ready: string,
  theme: (typeof THEMES)[number],
) {
  await page.goto(route);
  await dismissOnboardingIfPresent(page);
  await expect(page.locator(ready)).toBeVisible({ timeout: 20000 });
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

async function controlGeometry(control: Locator): Promise<ControlGeometry> {
  return control.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const options = Array.from(
      element.querySelectorAll<HTMLButtonElement>("button"),
    ).map((button) => {
      const label =
        button.querySelector<HTMLElement>("[data-segment-label]") ?? button;
      const range = document.createRange();
      range.selectNodeContents(label);
      const lineCount = new Set(
        Array.from(range.getClientRects()).map((line) =>
          Math.round(line.top * 10),
        ),
      ).size;
      const buttonRect = button.getBoundingClientRect();
      const labelRect = label.getBoundingClientRect();
      return {
        name:
          button.getAttribute("data-testid") ??
          button.textContent?.trim() ??
          "unnamed",
        box: {
          x: buttonRect.x,
          y: buttonRect.y,
          width: buttonRect.width,
          height: buttonRect.height,
        },
        lineCount,
        labelInside:
          labelRect.left >= buttonRect.left - 1 &&
          labelRect.right <= buttonRect.right + 1 &&
          labelRect.top >= buttonRect.top - 1 &&
          labelRect.bottom <= buttonRect.bottom + 1,
        scrollWidth: button.scrollWidth,
        clientWidth: button.clientWidth,
      };
    });
    return {
      box: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      options,
    };
  });
}

function expectValidGeometry(geometry: ControlGeometry) {
  expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth + 1);
  for (const option of geometry.options) {
    expect(option.box.width, `${option.name} width`).toBeGreaterThanOrEqual(44);
    expect(option.box.height, `${option.name} height`).toBeGreaterThanOrEqual(44);
    expect(option.lineCount, `${option.name} line count`).toBe(1);
    expect(option.labelInside, `${option.name} label bounds`).toBe(true);
    expect(option.scrollWidth, `${option.name} scroll width`).toBeLessThanOrEqual(
      option.clientWidth + 1,
    );
  }
}

function expectStableGeometry(
  before: ControlGeometry,
  after: ControlGeometry,
) {
  expectSameBox(before.box, after.box);
  expect(after.options).toHaveLength(before.options.length);
  for (const option of after.options) {
    const previous = before.options.find((item) => item.name === option.name);
    expect(previous, `${option.name} existed before selection`).toBeDefined();
    expectSameBox(previous!.box, option.box);
  }
}

async function expectThumb(active: Locator, role: "tab" | "radio") {
  await expect(active).toHaveAttribute(
    role === "tab" ? "aria-selected" : "aria-checked",
    "true",
  );
  if (role === "radio") return;
  const thumb = active.locator("[data-segment-thumb]");
  await expect(thumb).toHaveCount(1);
  await expect
    .poll(async () => {
      const thumbBox = boxOf(await thumb.boundingBox());
      const buttonBox = boxOf(await active.boundingBox());
      return Math.max(
        Math.abs(thumbBox.x - buttonBox.x),
        Math.abs(thumbBox.y - buttonBox.y),
        Math.abs(thumbBox.width - buttonBox.width),
        Math.abs(thumbBox.height - buttonBox.height),
      );
    })
    .toBeLessThanOrEqual(1);
}

async function exerciseControl({
  control,
  names,
  role,
  filePrefix,
  width,
  theme,
  stable,
  capture,
  produced,
}: {
  control: Locator;
  names: readonly string[];
  role: "tab" | "radio";
  filePrefix: string;
  width: number;
  theme: string;
  stable?: Locator;
  capture?: (name: string, file: string) => Promise<void>;
  produced: string[];
}) {
  for (const name of names) {
    const option = control.getByRole(role, { name, exact: true });
    await option.scrollIntoViewIfNeeded();
    const before = await controlGeometry(control);
    const stableBefore =
      stable === undefined ? null : boxOf(await stable.boundingBox());
    const selected = await option.getAttribute(
      role === "tab" ? "aria-selected" : "aria-checked",
    );
    if (selected !== "true") {
      await option.click();
    }

    await expectThumb(option, role);
    const after = await controlGeometry(control);
    expectValidGeometry(after);
    expectStableGeometry(before, after);
    if (stable !== undefined) {
      expectSameBox(stableBefore!, boxOf(await stable.boundingBox()));
    }

    const file = path.join(
      ARTIFACT_DIR,
      `${width}-${theme}-${filePrefix}-${name.toLowerCase().replaceAll(" ", "-")}.png`,
    );
    if (capture === undefined) {
      await control.screenshot({ path: file });
    } else {
      await capture(name, file);
    }
    expect(fs.statSync(file).size).toBeGreaterThan(0);
    produced.push(file);
  }
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

async function expectReducedMotionToggle(
  page: Page,
  control: Locator,
  names: readonly string[],
  stable: Locator,
) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const name of names) {
    const option = control.getByRole("tab", { name, exact: true });
    await option.scrollIntoViewIfNeeded();
    const before = await controlGeometry(control);
    const stableBefore = boxOf(await stable.boundingBox());
    if ((await option.getAttribute("aria-selected")) !== "true") {
      await option.click();
    }
    await expectThumb(option, "tab");
    const after = await controlGeometry(control);
    expectValidGeometry(after);
    expectStableGeometry(before, after);
    expectSameBox(stableBefore, boxOf(await stable.boundingBox()));
  }
}

for (const width of WIDTHS) {
  test.describe(`${width}px segmented controls`, () => {
    test.use({
      viewport: { width, height: HEIGHT },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });

    for (const theme of THEMES) {
      test(`${theme}: labels, thumbs, targets and geometry stay stable`, async ({
        page,
      }) => {
        test.setTimeout(180_000);
        fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
        const produced: string[] = [];
        await seedTheme(page, theme);

        await openRoute(page, "/", '[data-testid="calendar-header"]', theme);
        const calendar = page.getByTestId("mode-toggle");
        await exerciseControl({
          control: calendar,
          names: ["Month", "Week"],
          role: "tab",
          filePrefix: "calendar",
          width,
          theme,
          produced,
          capture: async (name, file) => {
            if (name === "Month") {
              await calendar.screenshot({ path: file });
              return;
            }
            await expect(page.getByTestId("week-strip")).toBeVisible();
            const controlBox = boxOf(await calendar.boundingBox());
            const weekBox = boxOf(await page.getByTestId("week-strip").boundingBox());
            const cells = await page.getByTestId("week-day").evaluateAll((items) =>
              items.map((item) => {
                const rect = item.getBoundingClientRect();
                return { width: rect.width, height: rect.height };
              }),
            );
            expect(cells).toHaveLength(7);
            for (const cell of cells) {
              expect(cell.width).toBeGreaterThanOrEqual(44);
              expect(cell.height).toBeGreaterThanOrEqual(44);
            }
            await page.screenshot({
              path: file,
              clip: {
                x: 0,
                y: Math.max(0, controlBox.y - 8),
                width,
                height: weekBox.y + weekBox.height - controlBox.y + 16,
              },
            });
          },
        });
        await expectNoHorizontalOverflow(page);

        await openRoute(page, "/categories", '[data-testid="manager-root"]', theme);
        await exerciseControl({
          control: page.getByRole("tablist", { name: "Categories view" }),
          names: ["List", "Tree"],
          role: "tab",
          filePrefix: "categories",
          width,
          theme,
          produced,
        });
        await expectNoHorizontalOverflow(page);

        await openRoute(page, "/reports", '[data-testid="reports-header"]', theme);
        const reports = page.getByRole("tablist", { name: "Report sections" });
        await exerciseControl({
          control: reports,
          names: ["Overview", "Categories", "Trends"],
          role: "tab",
          filePrefix: "reports",
          width,
          theme,
          produced,
        });
        await expect(page.getByTestId("trends-section")).toBeVisible({
          timeout: 20000,
        });
        await exerciseControl({
          control: page.getByTestId("pace-mode-toggle"),
          names: ["7 Days", "Month"],
          role: "tab",
          filePrefix: "daily-pace",
          width,
          theme,
          produced,
          stable: page.getByTestId("pace-chart-stage"),
          capture: async (name, file) => {
            void name;
            await page.getByTestId("trends-cumulative-card").screenshot({ path: file });
          },
        });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.reload();
        await expect(page.getByTestId("reports-header")).toBeVisible({
          timeout: 20000,
        });
        await page.locator("#reports-tab-trends").click();
        await expect(page.getByTestId("trends-section")).toBeVisible({
          timeout: 20000,
        });
        await expectReducedMotionToggle(
          page,
          page.getByTestId("pace-mode-toggle"),
          ["7 Days", "Month"],
          page.getByTestId("pace-chart-stage"),
        );
        await expectNoHorizontalOverflow(page);
        await page.emulateMedia({ reducedMotion: "no-preference" });

        await openRoute(page, "/", '[data-testid="calendar-header"]', theme);
        await openQuickLogDrawer(page);
        await page.getByTestId("details-toggle").click();
        const recurrence = page.getByRole("radiogroup", { name: "Recurrence" });
        await expect(recurrence).toBeVisible();
        await exerciseControl({
          control: recurrence,
          names: ["One-time", "Monthly"],
          role: "radio",
          filePrefix: "recurrence",
          width,
          theme,
          produced,
        });
        await expectNoHorizontalOverflow(page);
        expect(produced).toHaveLength(11);
        fs.writeFileSync(
          path.join(ARTIFACT_DIR, `manifest-${width}-${theme}.json`),
          `${JSON.stringify(produced, null, 2)}\n`,
        );
      });
    }
  });
}
