import { expect, test } from "@playwright/test";

/**
 * StorageProvider browser evidence: the settings page hydrates through
 * the StorageProvider seam (static HTML intentionally renders nothing —
 * ClientOnly/I06 — so this must pass only after hydration).
 */
test("storage seam serves settings through the provider layer", async ({
  page,
}) => {
  await page.goto("/settings");

  await expect(page.getByTestId("settings-current-currency")).toContainText("USD");
  await expect(page.getByTestId("settings-theme-link")).toBeVisible();
});
