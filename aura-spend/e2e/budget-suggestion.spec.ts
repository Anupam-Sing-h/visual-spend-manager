import { expect, test, type Page } from "@playwright/test";
import { confirmCurrencyIfPresent } from "./helpers";

const DAY_MS = 24 * 60 * 60 * 1000;

async function localDate(page: Page): Promise<string> {
  return page.evaluate(() => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
  });
}

async function openFreshCalendar(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible({
    timeout: 20000,
  });
  await expect(page.getByTestId("onboarding-flow")).toBeVisible({
    timeout: 15000,
  });
}

async function logFirstExpenseFromOnboarding(page: Page): Promise<void> {
  await page.getByTestId("onboarding-log-first").click();
  await confirmCurrencyIfPresent(page, page.getByTestId("numpad"));
  await page.getByTestId("key-4").click();
  await page.getByTestId("key-2").click();
  await page.getByTestId("quick-log-save-button").click();
  await expect(page.getByTestId("sheet-content")).toBeHidden({
    timeout: 15000,
  });
}

async function readSuggestionState(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("AuraSpendDB");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    try {
      const state = await new Promise<
        { status?: string; startedOn?: string } | undefined
      >((resolve, reject) => {
        const tx = db.transaction("appSettings", "readonly");
        const request = tx.objectStore("appSettings").get("app-settings");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const row = request.result as
            | { budgetSuggestion?: { status?: string; startedOn?: string } }
            | undefined;
          resolve(row?.budgetSuggestion);
        };
      });
      if (!state) return "none";
      return `${state.status ?? "unknown"}:${state.startedOn ?? ""}`;
    } finally {
      db.close();
    }
  });
}

async function waitForObservationStart(page: Page): Promise<void> {
  await expect
    .poll(() => readSuggestionState(page), { timeout: 15000 })
    .toBe("observing:2026-03-01");
}

async function seedAdditionalExpenses(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("AuraSpendDB");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });

    const readAll = <T,>(storeName: string): Promise<T[]> =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const request = tx.objectStore(storeName).getAll();
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result as T[]);
      });

    try {
      const transactions = await readAll<{
        categoryId?: string;
        type?: string;
      }>("transactions");
      const categories = await readAll<{ id: string; isDeleted?: boolean }>(
        "categories"
      );
      const seeded = transactions.find(
        (row) => row.type === "expense" && row.categoryId
      );
      const categoryId = seeded?.categoryId ?? categories.find((row) => !row.isDeleted)?.id;
      if (!categoryId) {
        throw new Error("No category found for budget-suggestion seeding");
      }

      const now = new Date().toISOString();
      const rows = [
        { date: "2026-03-08", amountCents: 1500 },
        { date: "2026-03-14", amountCents: 900 },
      ].map((row) => ({
        id: crypto.randomUUID(),
        amountCents: row.amountCents,
        type: "expense" as const,
        date: row.date,
        categoryId,
        isRecurring: false,
        createdAt: now,
        updatedAt: now,
        isDeleted: false,
        syncStatus: "local_only" as const,
        version: 1,
      }));

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("transactions", "readwrite");
        const store = tx.objectStore("transactions");
        for (const row of rows) store.put(row);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
        tx.oncomplete = () => resolve();
      });
    } finally {
      db.close();
    }
  });
}

async function prepareVaultWithEligibleObservation(page: Page): Promise<void> {
  await page.clock.install({ time: new Date("2026-03-01T12:00:00") });
  await openFreshCalendar(page);
  await logFirstExpenseFromOnboarding(page);
  await waitForObservationStart(page);
  await page.clock.fastForward(14 * DAY_MS);
  await expect.poll(() => localDate(page)).toBe("2026-03-15");
  await seedAdditionalExpenses(page);
  await page.reload();
  await expect.poll(() => localDate(page)).toBe("2026-03-15");
  await expect(page.getByTestId("budget-suggestion-card")).toBeVisible({
    timeout: 20000,
  });
}

async function expectNoCard(page: Page): Promise<void> {
  const card = page.getByTestId("budget-suggestion-card");
  await expect(card).toHaveCount(0, { timeout: 15000 });
  await page.waitForTimeout(500);
  await expect(card).toHaveCount(0);
}

test.describe("#18 once-only month budget suggestion", () => {
  test("accepting the suggestion persists a positive month budget", async ({
    page,
  }) => {
    await prepareVaultWithEligibleObservation(page);

    await page.getByTestId("budget-suggestion-use").click();
    await expect(page.getByTestId("budget-suggestion-card")).toHaveCount(0, {
      timeout: 15000,
    });
    await expect(page.getByText(/Budget set:/)).toBeVisible({
      timeout: 15000,
    });

    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await page.getByTestId("kpi-budget-edit").click({ timeout: 15000 });

    const budgetEdit = page.getByTestId("monthly-budget-edit");
    await confirmCurrencyIfPresent(page, budgetEdit);
    await budgetEdit.click({ timeout: 15000 });
    await expect(page.getByTestId("monthly-budget-input")).toHaveValue(
      /[1-9]/,
      { timeout: 15000 }
    );
    await page.getByRole("button", { name: "Done", exact: true }).click();
  });

  test("editing the suggestion saves the edited amount", async ({ page }) => {
    await prepareVaultWithEligibleObservation(page);

    await page.getByTestId("budget-suggestion-edit").click();
    const input = page.getByTestId("budget-suggestion-input");
    await input.fill("5");
    await expect(page.getByTestId("budget-suggestion-overage")).toBeVisible();

    await page.getByTestId("budget-suggestion-save").click();
    await expect(page.getByTestId("budget-suggestion-card")).toHaveCount(0, {
      timeout: 15000,
    });
    await expect(page.getByText(/Budget set:/)).toBeVisible({
      timeout: 15000,
    });

    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await page.getByTestId("kpi-budget-edit").click({ timeout: 15000 });

    const budgetEdit = page.getByTestId("monthly-budget-edit");
    await confirmCurrencyIfPresent(page, budgetEdit);
    await budgetEdit.click({ timeout: 15000 });
    await expect(page.getByTestId("monthly-budget-input")).toHaveValue("5", {
      timeout: 15000,
    });
    await page.getByRole("button", { name: "Done", exact: true }).click();
  });

  test("skipping the suggestion removes it after reload", async ({ page }) => {
    await prepareVaultWithEligibleObservation(page);

    await page.getByTestId("budget-suggestion-skip").click();
    await expect(page.getByTestId("budget-suggestion-card")).toHaveCount(0, {
      timeout: 15000,
    });

    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await expectNoCard(page);
  });

  test("navigating away retires the claimed offer across reloads", async ({
    page,
  }) => {
    await prepareVaultWithEligibleObservation(page);

    await page.getByTestId("tab-settings").click();
    await expect(page.getByTestId("settings-vault-card")).toBeVisible({
      timeout: 15000,
    });
    await page.getByTestId("tab-calendar").click();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await expect
      .poll(() => readSuggestionState(page), { timeout: 15000 })
      .toBe("resolved:");
    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await expectNoCard(page);
  });
});
