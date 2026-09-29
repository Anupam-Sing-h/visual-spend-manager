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

  await expect(page.getByTestId("settings-current-currency")).toContainText("INR");
  await expect(page.getByTestId("settings-theme-link")).toBeVisible();
});

test("vault card navigates to /settings/backup without redirecting to root", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByTestId("settings-vault-card")).toBeVisible();
  await page.getByTestId("settings-vault-card").click();
  await page.waitForURL((url) => url.pathname === "/settings/backup");
  await expect(page.getByTestId("vault-status-hero")).toBeVisible();
  await expect(page.getByTestId("download-backup-action")).toBeVisible();

  // Test back button
  await page.getByTestId("backup-back-button").click();
  await page.waitForURL((url) => url.pathname === "/settings");
  await expect(page.getByTestId("settings-vault-card")).toBeVisible();
});

test("theme link navigates to /settings/theme without redirecting to root", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByTestId("settings-theme-link")).toBeVisible();
  await page.getByTestId("settings-theme-link").click();
  await page.waitForURL((url) => url.pathname === "/settings/theme");
  await expect(page.getByTestId("theme-card-aurora-sage")).toBeVisible();
});
