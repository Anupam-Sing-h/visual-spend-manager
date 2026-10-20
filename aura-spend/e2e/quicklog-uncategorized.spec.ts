import { expect, test } from "@playwright/test";
import { dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

test.describe("#12 QuickLog uncategorized", () => {
  test("amount-only Save creates Uncategorized and is findable in ledger and reports", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible({
      timeout: 15000,
    });
    await dismissOnboardingIfPresent(page);

    await openQuickLogDrawer(page);
    await page.getByTestId("key-1").click();
    await page.getByTestId("key-2").click();
    const save = page.getByTestId("quick-log-save-button");
    await expect(save).toBeEnabled({ timeout: 10000 });
    await save.click();
    await expect(page.getByTestId("sheet-content")).toBeHidden({
      timeout: 10000,
    });

    await page.goto("/ledger");
    await expect(page.getByTestId("ledger-view")).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText("Uncategorized").first()).toBeVisible({
      timeout: 10000,
    });

    await page.goto("/reports");
    await expect(page.getByTestId("reports-header")).toBeVisible({
      timeout: 15000,
    });
    await page.locator("#reports-tab-categories").click();
    await expect(page.getByTestId("categories-section")).toBeVisible({
      timeout: 15000,
    });
    await expect(
      page
        .getByTestId("categories-section")
        .getByText("Uncategorized")
        .first()
    ).toBeVisible({ timeout: 10000 });
  });
});
