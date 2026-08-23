import { expect, test } from "@playwright/test";

test("app boots headless without errors [S01-T01 smoke]", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const response = await page.goto("/");
  expect(response?.status()).toBe(200);

  await expect(page).toHaveTitle(/AuraSpend/i);
  await expect(page.locator("body")).toBeVisible();
  await expect(page.locator("main")).toBeVisible();

  expect(pageErrors, "no uncaught page errors").toEqual([]);
});
