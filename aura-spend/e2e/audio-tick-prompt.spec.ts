import { expect, test, type Page } from "@playwright/test";
import {
  closeDrawer,
  confirmCurrencyIfPresent,
  dismissOnboardingIfPresent,
  openQuickLogDrawer,
  waitForTaxonomySeed,
} from "./helpers";

async function readAudioSettings(page: Page): Promise<{
  audioTickEnabled: boolean | undefined;
  audioTickPromptStatus: string | undefined;
}> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("AuraSpendDB");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("appSettings", "readonly");
        const request = tx.objectStore("appSettings").get("app-settings");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const row = request.result as
            | {
                audioTickEnabled?: boolean;
                audioTickPrompt?: { status?: string };
              }
            | undefined;
          resolve({
            audioTickEnabled: row?.audioTickEnabled,
            audioTickPromptStatus: row?.audioTickPrompt?.status,
          });
        };
      });
    } finally {
      db.close();
    }
  });
}

async function expectNoPrompt(page: Page): Promise<void> {
  const prompt = page.getByTestId("audio-tick-prompt");
  await expect(prompt).toHaveCount(0, { timeout: 15000 });
  await page.waitForTimeout(500);
  await expect(prompt).toHaveCount(0);
}

async function seedExpensesToTotal(page: Page, totalCount: number): Promise<void> {
  await page.evaluate(async (target) => {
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
      const [transactions, categories] = await Promise.all([
        readAll<{ type?: string; isDeleted?: boolean }>("transactions"),
        readAll<{ id: string; isDeleted?: boolean }>("categories"),
      ]);
      const categoryId = categories.find((c) => !c.isDeleted)?.id;
      if (!categoryId) {
        throw new Error("Missing seeded category for audio-tick E2E setup");
      }
      const existingExpenses = transactions.filter(
        (t) => !t.isDeleted && t.type === "expense"
      ).length;
      const now = new Date();
      const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(["transactions", "appSettings"], "readwrite");
        const txStore = tx.objectStore("transactions");
        for (let i = existingExpenses; i < target; i++) {
          const stamp = new Date(Date.now() - i * 1000).toISOString();
          txStore.put({
            id: crypto.randomUUID(),
            createdAt: stamp,
            updatedAt: stamp,
            isDeleted: false,
            syncStatus: "local_only",
            version: 1,
            amountCents: 1500 + i * 100,
            type: "expense",
            date: todayIso,
            categoryId,
            isRecurring: false,
          });
        }
        const settingsStore = tx.objectStore("appSettings");
        const settingsGet = settingsStore.get("app-settings");
        settingsGet.onsuccess = () => {
          const row = settingsGet.result as Record<string, unknown> | undefined;
          if (row) {
            settingsStore.put({
              ...row,
              currencyConfirmedAt: row.currencyConfirmedAt ?? new Date().toISOString(),
              onboardingCompletedAt: row.onboardingCompletedAt ?? new Date().toISOString(),
            });
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }, totalCount);
}

async function prepareCalendarAtNineExpenses(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible({
    timeout: 20000,
  });
  await waitForTaxonomySeed(page);
  await dismissOnboardingIfPresent(page);
  await seedExpensesToTotal(page, 9);
  await page.reload();
  await expect(page.getByTestId("calendar-grid")).toBeVisible({
    timeout: 20000,
  });
  await expectNoPrompt(page);
}

async function logOneExpenseViaQuickLog(page: Page): Promise<void> {
  await openQuickLogDrawer(page);
  await expectNoPrompt(page);
  await page.getByTestId("key-2").click();
  await page.getByTestId("key-5").click();
  await page.getByTestId("quick-log-save-button").click();
  await expect(page.getByTestId("sheet-content")).toBeHidden({
    timeout: 15000,
  });
}

test.describe("#23 one-time audio tick prompt", () => {
  test("never prompts during onboarding, stays hidden at 9 expenses and mid-QuickLog, and fires on idle after the 10th expense", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("onboarding-flow")).toBeVisible({
      timeout: 15000,
    });
    await expectNoPrompt(page);

    await page.getByTestId("onboarding-log-first").click();
    await confirmCurrencyIfPresent(page, page.getByTestId("numpad"));
    await expectNoPrompt(page);
    await page.getByTestId("key-1").click();
    await page.getByTestId("key-0").click();
    await page.getByTestId("quick-log-save-button").click();
    await expect(page.getByTestId("sheet-content")).toBeHidden({
      timeout: 15000,
    });
    await expectNoPrompt(page);

    await seedExpensesToTotal(page, 9);
    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await expectNoPrompt(page);

    await logOneExpenseViaQuickLog(page);

    const prompt = page.getByTestId("audio-tick-prompt");
    await expect(prompt).toBeVisible({ timeout: 15000 });
    await expect(prompt).toContainText("Want a tick sound on taps?");
    await expect(prompt).toContainText("plays even in silent mode");

    // Opening Quick-Log hides the prompt while logging; closing restores it on idle.
    await openQuickLogDrawer(page);
    await expectNoPrompt(page);
    await closeDrawer(page);
    await expect(prompt).toBeVisible({ timeout: 15000 });
  });

  test("Not now dismisses for the current session without enabling audio tick", async ({
    page,
  }) => {
    await prepareCalendarAtNineExpenses(page);
    await logOneExpenseViaQuickLog(page);

    const prompt = page.getByTestId("audio-tick-prompt");
    await expect(prompt).toBeVisible({ timeout: 15000 });
    await page.getByTestId("audio-tick-prompt-not-now").click();
    await expectNoPrompt(page);

    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await expectNoPrompt(page);
    expect(await readAudioSettings(page)).toEqual({
      audioTickEnabled: false,
      audioTickPromptStatus: undefined,
    });

    await page.evaluate(() => window.sessionStorage.clear());
    await page.reload();
    await expect(prompt).toBeVisible({ timeout: 15000 });
  });

  test("Never ask again dismisses permanently and keeps Sound Tick OFF in Settings", async ({
    page,
  }) => {
    await prepareCalendarAtNineExpenses(page);
    await logOneExpenseViaQuickLog(page);

    const prompt = page.getByTestId("audio-tick-prompt");
    await expect(prompt).toBeVisible({ timeout: 15000 });
    await page.getByTestId("audio-tick-prompt-never").click();
    await expectNoPrompt(page);

    await page.evaluate(() => window.sessionStorage.clear());
    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await expectNoPrompt(page);

    expect(await readAudioSettings(page)).toEqual({
      audioTickEnabled: false,
      audioTickPromptStatus: "never",
    });

    await page.goto("/settings");
    await expect(page.getByTestId("settings-audio-tick-toggle")).not.toBeChecked();
  });

  test("Enable turns Sound Tick ON, persists permanently, and reflects in Settings", async ({
    page,
  }) => {
    await prepareCalendarAtNineExpenses(page);
    await logOneExpenseViaQuickLog(page);

    const prompt = page.getByTestId("audio-tick-prompt");
    await expect(prompt).toBeVisible({ timeout: 15000 });
    await page.getByTestId("audio-tick-prompt-enable").click();
    await expectNoPrompt(page);

    expect(await readAudioSettings(page)).toEqual({
      audioTickEnabled: true,
      audioTickPromptStatus: "enabled",
    });

    await page.evaluate(() => window.sessionStorage.clear());
    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await expectNoPrompt(page);

    await page.goto("/settings");
    await expect(page.getByTestId("settings-audio-tick-toggle")).toBeChecked();
  });

  test("toggling Sound Tick manually in Settings suppresses the prompt even if left OFF at 10 expenses", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await waitForTaxonomySeed(page);
    await dismissOnboardingIfPresent(page);

    await page.goto("/settings");
    const toggle = page.getByTestId("settings-audio-tick-toggle");
    const toggleLabel = page.locator("label", { has: toggle });
    await expect(toggleLabel).toBeVisible({ timeout: 15000 });
    await toggleLabel.click();
    await expect(toggle).toBeChecked();
    await expect
      .poll(() => readAudioSettings(page), { timeout: 15000 })
      .toEqual({
        audioTickEnabled: true,
        audioTickPromptStatus: "settings",
      });

    await toggleLabel.click();
    await expect(toggle).not.toBeChecked();
    await expect
      .poll(() => readAudioSettings(page), { timeout: 15000 })
      .toEqual({
        audioTickEnabled: false,
        audioTickPromptStatus: "settings",
      });

    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await seedExpensesToTotal(page, 10);
    await page.reload();
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 20000,
    });
    await expectNoPrompt(page);
  });
});
