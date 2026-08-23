import { expect, test } from "@playwright/test";

/**
 * S01-T06 browser evidence: the settings scratch consumer hydrates through
 * the StorageProvider seam (static HTML intentionally renders nothing —
 * ClientOnly/I06 — so this must pass only after hydration).
 */
test("storage seam serves stub settings through the provider layer", async ({
  page,
}) => {
  await page.goto("/settings");

  await expect(page.getByTestId("seam-currency")).toContainText("USD");
  await expect(page.getByTestId("seam-theme")).toContainText("aurora-sage");
});
