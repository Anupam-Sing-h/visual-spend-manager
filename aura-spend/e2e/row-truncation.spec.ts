import { expect, test, type Locator, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { dismissOnboardingIfPresent } from "./helpers";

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
const DATE = "2026-08-14";
const LONG_CATEGORY =
  "Software Subscriptions and Cloud Services for Enterprise Clients";
// Set ROW_TRUNCATION_RUN=baseline before source changes to retain red evidence.
const RUN = process.env.ROW_TRUNCATION_RUN === "baseline" ? "base" : "head";
const TESTED_SHA =
  process.env.ROW_TRUNCATION_SHA ??
  process.env.GITHUB_SHA ??
  execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const ARTIFACT_DIR = path.join("qa-evidence", "issue-16-row-truncation", RUN);

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface RowGeometry {
  row: Box;
  title: Box;
  amount: Box;
  textOverflow: string;
  titleWhiteSpace: string;
  titleScrollWidth: number;
  titleClientWidth: number;
  amountWhiteSpace: string;
  rowScrollWidth: number;
  rowClientWidth: number;
  documentScrollWidth: number;
  documentClientWidth: number;
}

interface Capture {
  surface: string;
  file: string;
  geometry: RowGeometry | null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function seedVault(
  page: Page,
  theme: (typeof THEMES)[number],
  currencyCode: "INR" | "USD",
) {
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

  await page.goto("/");
  await expect(page.getByTestId("calendar-header")).toBeVisible({
    timeout: 20000,
  });
  await dismissOnboardingIfPresent(page);

  await page.evaluate(
    async ({ dateInner, categoryInner, currencyInner, themeInner }) => {
      const request = indexedDB.open("AuraSpendDB");
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });

      const now = new Date().toISOString();
      const categoryId = crypto.randomUUID();
      const base = {
        createdAt: now,
        updatedAt: now,
        isDeleted: false,
        syncStatus: "local_only",
        version: 1,
      } as const;
      const transaction = db.transaction(
        ["categories", "transactions", "appSettings"],
        "readwrite",
      );
      const put = (storeName: string, value: unknown) =>
        new Promise<void>((resolve, reject) => {
          const putRequest = transaction.objectStore(storeName).put(value);
          putRequest.onsuccess = () => resolve();
          putRequest.onerror = () => reject(putRequest.error);
        });

      const writes = [
        put("appSettings", {
          id: "app-settings",
          theme: themeInner,
          accentColor: "emerald",
          currencyCode: currencyInner,
          autoSnapshotEnabled: false,
          reduceTransparency: false,
          hapticFeedbackEnabled: false,
          audioTickEnabled: false,
          privacyShieldEnabled: false,
          currencyConfirmedAt: now,
          onboardingCompletedAt: now,
          taxonomySeededAt: now,
        }),
        put("categories", {
          ...base,
          id: categoryId,
          name: categoryInner,
          icon: "briefcase",
          colorHex: "#007AFF",
          parentId: null,
          orderIndex: 0,
        }),
        put("transactions", {
          ...base,
          id: crypto.randomUUID(),
          amountCents: 99999999999,
          type: "expense",
          date: dateInner,
          categoryId,
          isRecurring: false,
        }),
        put("transactions", {
          ...base,
          id: crypto.randomUUID(),
          amountCents: 123456,
          type: "expense",
          date: dateInner,
          time: "09:40",
          note: "Annual renewal",
          categoryId,
          isRecurring: false,
        }),
        put("transactions", {
          ...base,
          id: crypto.randomUUID(),
          amountCents: 12345678,
          type: "income",
          date: dateInner,
          categoryId,
          isRecurring: false,
        }),
      ];
      await Promise.all(writes);
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      db.close();
    },
    {
      dateInner: DATE,
      categoryInner: LONG_CATEGORY,
      currencyInner: currencyCode,
      themeInner: theme,
    },
  );

  await page.reload();
  await expect(page.getByTestId("calendar-header")).toBeVisible({
    timeout: 20000,
  });
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

async function rowGeometry(row: Locator): Promise<RowGeometry> {
  return row.evaluate((element) => {
    const title = element.querySelector<HTMLElement>(".row-title");
    const amount = element.querySelector<HTMLElement>(".row-amount");
    if (title === null || amount === null) {
      throw new Error("Expected shared row-title and row-amount elements");
    }
    const rect = element.getBoundingClientRect();
    const titleRect = title.getBoundingClientRect();
    const amountRect = amount.getBoundingClientRect();
    const titleStyle = getComputedStyle(title);
    const amountStyle = getComputedStyle(amount);
    return {
      row: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      },
      title: {
        x: titleRect.x,
        y: titleRect.y,
        width: titleRect.width,
        height: titleRect.height,
      },
      amount: {
        x: amountRect.x,
        y: amountRect.y,
        width: amountRect.width,
        height: amountRect.height,
      },
      textOverflow: titleStyle.textOverflow,
      titleWhiteSpace: titleStyle.whiteSpace,
      titleScrollWidth: title.scrollWidth,
      titleClientWidth: title.clientWidth,
      amountWhiteSpace: amountStyle.whiteSpace,
      rowScrollWidth: element.scrollWidth,
      rowClientWidth: element.clientWidth,
      documentScrollWidth: document.documentElement.scrollWidth,
      documentClientWidth: document.documentElement.clientWidth,
    };
  });
}

async function expectRow(
  row: Locator,
  expectedTitle: string,
  expectedAmount: string,
  accessibleTarget: Locator = row,
): Promise<RowGeometry | null> {
  const title = row.locator(".row-title").first();
  const amount = row.locator(".row-amount").first();
  await expect.soft(title).toContainText(expectedTitle);
  await expect.soft(amount).toContainText(expectedAmount);
  await expect.soft(title).toHaveCSS("text-overflow", "ellipsis");
  await expect.soft(title).toHaveCSS("white-space", "nowrap");
  await expect.soft(amount).toHaveCSS("white-space", "nowrap");
  await expect
    .soft(accessibleTarget)
    .toHaveAccessibleName(new RegExp(escapeRegExp(expectedTitle)));

  const geometry = await rowGeometry(row).catch(() => null);
  expect.soft(geometry).not.toBeNull();
  if (geometry === null) return null;
  expect.soft(geometry.textOverflow).toBe("ellipsis");
  expect.soft(geometry.titleWhiteSpace).toBe("nowrap");
  expect.soft(geometry.titleScrollWidth).toBeGreaterThan(
    geometry.titleClientWidth,
  );
  expect.soft(geometry.amountWhiteSpace).toBe("nowrap");
  expect.soft(geometry.rowScrollWidth).toBeLessThanOrEqual(
    geometry.rowClientWidth + 1,
  );
  expect.soft(geometry.documentScrollWidth).toBeLessThanOrEqual(
    geometry.documentClientWidth + 1,
  );
  expect.soft(geometry.title.x).toBeGreaterThanOrEqual(geometry.row.x - 1);
  expect
    .soft(geometry.title.x + geometry.title.width)
    .toBeLessThanOrEqual(geometry.amount.x + 1);
  expect
    .soft(geometry.amount.x + geometry.amount.width)
    .toBeLessThanOrEqual(geometry.row.x + geometry.row.width + 1);
  return geometry;
}

async function capture(
  target: Locator,
  file: string,
  surface: string,
  geometry: RowGeometry | null,
  produced: Capture[],
) {
  await target.screenshot({ path: file });
  expect(fs.statSync(file).size).toBeGreaterThan(0);
  produced.push({ surface, file, geometry });
}

for (const width of WIDTHS) {
  test.describe(`${width}px row truncation`, () => {
    test.use({
      viewport: { width, height: HEIGHT },
      locale: width === 360 ? "en-IN" : "en-US",
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });

    for (const theme of THEMES) {
      test(`@issue16 ${theme}: Day Detail, Week and Ledger keep long titles readable`, async ({
        page,
      }) => {
        test.setTimeout(180_000);
        fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
        const produced: Capture[] = [];
        const currencyCode = width === 360 ? "INR" : "USD";
        const amount = width === 360 ? "₹99,99,99,999.99" : "$999,999,999.99";
        const prefix = `${width}-${theme}`;

        await seedVault(page, theme, currencyCode);

        await page
          .locator(`[data-testid="day-cell"][data-iso-date="${DATE}"]`)
          .click();
        const sheet = page.getByTestId("sheet-content");
        await expect(sheet).toBeVisible({ timeout: 15000 });
        await page.waitForTimeout(500);
        // Seed rows share one category and an identical createdAt, so the
        // stored order is not stable. Select by the amount under test.
        const expenseRow = page
          .getByTestId("day-detail-row")
          .filter({ hasText: amount })
          .first();
        const expenseGeometry = await expectRow(
          expenseRow,
          LONG_CATEGORY,
          amount,
        );
        expect.soft(expenseGeometry?.row.height ?? 0).toBeGreaterThanOrEqual(44);
        await capture(
          sheet,
          path.join(ARTIFACT_DIR, `${prefix}-day-detail.png`),
          "day-detail",
          expenseGeometry,
          produced,
        );

        const incomeRow = page.getByTestId("day-detail-row-income");
        const incomeAmount =
          width === 360 ? "+₹1,23,456.78" : "+$123,456.78";
        const incomeGeometry = await expectRow(
          incomeRow,
          `Income · ${LONG_CATEGORY}`,
          incomeAmount,
        );
        expect.soft(incomeGeometry?.row.height ?? 0).toBeGreaterThanOrEqual(44);
        await page.keyboard.press("Escape");
        await expect(sheet).toBeHidden({ timeout: 5000 });

        await page.getByTestId("mode-week").click();
        await expect(page.getByTestId("week-strip")).toBeVisible();
        const weekRow = page
          .getByTestId("timeline-row")
          .filter({ hasText: amount })
          .first();
        const weekGeometry = await expectRow(weekRow, LONG_CATEGORY, amount);
        await capture(
          weekRow.locator(".."),
          path.join(ARTIFACT_DIR, `${prefix}-week.png`),
          "week",
          weekGeometry,
          produced,
        );

        await page.goto("/ledger");
        await expect(page.getByTestId("ledger-view")).toBeVisible({
          timeout: 20000,
        });
        const ledgerRow = page
          .getByTestId("ledger-row")
          .filter({ hasText: amount })
          .first();
        const ledgerGeometry = await expectRow(
          ledgerRow,
          LONG_CATEGORY,
          amount,
          ledgerRow.getByTestId("ledger-row-button"),
        );
        await capture(
          ledgerRow,
          path.join(ARTIFACT_DIR, `${prefix}-ledger.png`),
          "ledger",
          ledgerGeometry,
          produced,
        );

        expect(produced).toHaveLength(3);
        fs.writeFileSync(
          path.join(ARTIFACT_DIR, `manifest-${prefix}.json`),
          `${JSON.stringify(
            {
              sha: TESTED_SHA,
              run: RUN,
              width,
              height: HEIGHT,
              theme,
              currencyCode,
              locale: width === 360 ? "en-IN" : "en-US",
              category: LONG_CATEGORY,
              captures: produced,
            },
            null,
            2,
          )}\n`,
        );
      });
    }
  });
}
