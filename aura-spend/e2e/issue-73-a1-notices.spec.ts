import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  confirmCurrencyIfPresent,
  dismissOnboardingIfPresent,
  waitForTaxonomySeed,
} from "./helpers";

/**
 * Issue #73 A1: notices live in an in-flow host below the page header.
 * At 360 and 390 widths the save notice must not cover the Next month arrow,
 * an immediate month tap must work, and deliberate save/delete Undo must
 * still remove/restore the entry.
 */

async function readLiveExpenseCount(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("AuraSpendDB");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    try {
      return await new Promise<number>((resolve, reject) => {
        const tx = db.transaction("transactions", "readonly");
        const request = tx.objectStore("transactions").getAll();
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const rows = request.result as Array<{ isDeleted?: boolean; type?: string }>;
          resolve(rows.filter((row) => !row.isDeleted && row.type === "expense").length);
        };
      });
    } finally {
      db.close();
    }
  });
}

async function openQuickLogFromCalendar(page: Page): Promise<void> {
  const fab = page.getByTestId("fab");
  if (await fab.isVisible()) {
    await fab.click();
  } else {
    const addDay = page.getByRole("button", {
      name: /Add Expense for this Day|Log something for this day/,
    });
    await addDay.click();
  }
  const drawer = page.getByTestId("sheet-content");
  await expect(drawer).toBeVisible({ timeout: 10000 });
  await confirmCurrencyIfPresent(page, page.getByTestId("numpad"));
  await expect(page.getByTestId("numpad")).toBeVisible({ timeout: 10000 });
}

async function logAmount(
  page: Page,
  keys: readonly string[]
): Promise<void> {
  await openQuickLogFromCalendar(page);
  for (const key of keys) {
    await page.getByTestId(`key-${key}`).click();
  }
  const save = page.getByTestId("quick-log-save-button");
  await expect(save).toBeEnabled({ timeout: 10000 });
  await save.click();
  await expect(page.getByTestId("sheet-content")).toBeHidden({
    timeout: 10000,
  });
}

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): boolean {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

async function dragBy(page: Page, target: Locator, deltaX: number) {
  const box = await target.boundingBox();
  expect(box, "swipe row has a layout box").not.toBeNull();
  const cx = box!.x + box!.width / 2;
  const cy = box!.y + box!.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(cx + (deltaX * i) / steps, cy);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

for (const width of [360, 390] as const) {
  test.describe(`A1 in-flow notices at ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("month tap is not covered; save and delete Undo still work", async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await page.goto("/");
      await expect(page.getByTestId("calendar-grid")).toBeVisible({
        timeout: 20000,
      });
      await dismissOnboardingIfPresent(page);
      await waitForTaxonomySeed(page);

      // Match the reported flow: Calendar -> Week, add for the selected day.
      await page.getByTestId("mode-week").click();
      await expect(page.getByTestId("week-strip")).toBeVisible({
        timeout: 10000,
      });

      const monthLabel = page.getByTestId("month-header").locator("h1");
      const beforeMonth = (await monthLabel.innerText()).trim();

      await logAmount(page, ["1", "0", "1"]);
      const notice = page.locator("[data-notice]").filter({ hasText: "Undo" }).first();
      await expect(notice).toBeVisible({ timeout: 10000 });

      const host = page.getByTestId("notice-host");
      expect(
        await host.evaluate((element) => getComputedStyle(element).position)
      ).not.toBe("fixed");

      const next = page.getByTestId("month-next");
      const nextBox = await next.boundingBox();
      const noticeBox = await notice.boundingBox();
      expect(nextBox).not.toBeNull();
      expect(noticeBox).not.toBeNull();
      expect(boxesOverlap(nextBox!, noticeBox!)).toBe(false);

      // The arrow's centre must hit the arrow, not the notice.
      const hitsNext = await page.evaluate(
        ({ x, y }: { x: number; y: number }) =>
          document
            .elementFromPoint(x, y)
            ?.closest('[data-testid="month-next"]') !== null,
        {
          x: nextBox!.x + nextBox!.width / 2,
          y: nextBox!.y + nextBox!.height / 2,
        }
      );
      expect(hitsNext).toBe(true);

      await next.click();
      await expect(monthLabel).not.toHaveText(beforeMonth);
      expect(await readLiveExpenseCount(page)).toBe(1);

      // Deliberate save Undo removes the entry and dismisses the notice.
      // Week view persists across reload, so wait for the shared header, not
      // the month-only calendar grid.
      await page.goto("/");
      await expect(page.getByTestId("calendar-header")).toBeVisible({
        timeout: 15000,
      });
      await dismissOnboardingIfPresent(page);
      await logAmount(page, ["2", "5"]);
      const saveNotice = page.locator("[data-notice]").filter({ hasText: "Undo" }).first();
      await expect(saveNotice).toBeVisible({ timeout: 10000 });
      expect(await readLiveExpenseCount(page)).toBe(2);
      await saveNotice.getByRole("button", { name: "Undo", exact: true }).click();
      await expect(saveNotice).toHaveCount(0);
      await expect.poll(() => readLiveExpenseCount(page)).toBe(1);

      // Deliberate delete Undo restores the remaining entry from Ledger.
      await page.goto("/ledger");
      await expect(page.getByTestId("ledger-view")).toBeVisible({
        timeout: 15000,
      });
      const row = page.getByTestId("swipe-row").first();
      await expect(row).toBeAttached({ timeout: 10000 });
      await row.scrollIntoViewIfNeeded();
      await dragBy(page, row, -120);
      await page.getByTestId("swipe-action-delete").click();
      const deleteNotice = page
        .locator("[data-notice]")
        .filter({ hasText: "Expense deleted" })
        .first();
      await expect(deleteNotice).toBeVisible({ timeout: 10000 });
      await expect.poll(() => readLiveExpenseCount(page)).toBe(0);
      await deleteNotice
        .getByRole("button", { name: "Undo", exact: true })
        .click();
      await expect.poll(() => readLiveExpenseCount(page)).toBe(1);
      await expect(page.getByTestId("swipe-row").first()).toBeAttached({
        timeout: 10000,
      });
    });
  });
}
