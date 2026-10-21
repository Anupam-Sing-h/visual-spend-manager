import { expect, type Locator, type Page } from "@playwright/test";

/** Acknowledge the vault currency before using a money form. */
export async function confirmCurrencyIfPresent(page: Page, ready: Locator) {
  const confirmation = page.getByTestId("currency-confirmation");
  const confirm = page.getByTestId("currency-confirm");
  await expect(confirm.or(ready).first()).toBeVisible({ timeout: 15000 });
  if (await confirm.isVisible()) {
    await confirm.click();
    await expect(confirmation).toBeHidden({ timeout: 10000 });
  }
  await expect(ready).toBeVisible({ timeout: 10000 });
}

/**
 * Robust helper to open QuickLogDrawer and ensure it's fully rendered
 * Handles Vaul drawer spring animation and async child rendering
 */
export async function openQuickLogDrawer(page: Page) {
  const drawer = page.getByTestId("sheet-content");
  const isAlreadyOpen = await drawer.isVisible().catch(() => false);
  if (!isAlreadyOpen) {
    const fab = page.getByTestId("fab");
    await fab.waitFor({ state: "visible", timeout: 15000 });
    await expect(fab).toBeVisible({ timeout: 15000 });
    await fab.click();
    await expect(drawer).toBeVisible({ timeout: 10000 });
  }

  // Wait for numpad container
  const numpad = page.getByTestId("numpad");
  await confirmCurrencyIfPresent(page, numpad);
  await expect(numpad).toBeVisible({ timeout: 10000 });

  // Wait for keypad keys to ensure numpad is fully rendered
  for (const key of ["0", "1", "2", "4", "5"]) {
    const keyBtn = page.getByTestId(`key-${key}`);
    await expect(keyBtn).toBeVisible({ timeout: 10000 });
  }

  // Allow drawer spring animation to settle
  await page.waitForTimeout(300);

  return drawer;
}

/**
 * Robust helper to open CategoryEditDrawer
 */
export async function openCategoryDrawer(page: Page) {
  const addBtn = page.locator('[data-testid="categories-create-fab"], [data-testid="empty-create-category-btn"]').first();
  await addBtn.waitFor({ state: "visible", timeout: 15000 });
  await expect(addBtn).toBeVisible({ timeout: 15000 });
  // Ensure button is enabled and not animating
  await page.waitForTimeout(300);
  await addBtn.click({ force: true });
  
  const drawer = page.getByTestId("category-edit-drawer");
  await expect(drawer).toBeVisible({ timeout: 15000 });
  await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
  
  // Wait for form fields to be visible - with retry for slow rendering
  const nameField = page.getByTestId("drawer-name");
  await nameField.waitFor({ state: "visible", timeout: 15000 });
  await expect(nameField).toBeVisible({ timeout: 15000 });
  
  const saveBtn = page.getByTestId("drawer-save");
  await saveBtn.waitFor({ state: "visible", timeout: 15000 });
  await expect(saveBtn).toBeVisible({ timeout: 15000 });
  
  // Allow drawer spring animation to fully settle
  await page.waitForTimeout(500);
  
  return drawer;
}

/**
 * Wait for numpad to be fully visible and ready for interaction
 */
export async function waitForNumpad(page: Page) {
  const numpad = page.getByTestId("numpad");
  await confirmCurrencyIfPresent(page, numpad);
  await expect(numpad).toBeVisible({ timeout: 5000 });
  await page.waitForTimeout(100);
  return numpad;
}

/**
 * Dismiss the inline first-expense invitation. Currency acknowledgement is
 * handled separately when a money form opens.
 */
export async function dismissOnboardingIfPresent(page: Page) {
  // Onboarding arrives asynchronously (live seam); wait for it either way.
  const flow = page.getByTestId("onboarding-flow");
  try {
    await flow.waitFor({ state: "visible", timeout: 8000 });
  } catch {
    return;
  }
  await page.getByTestId("onboarding-skip").click();
  await expect(flow).toBeHidden({ timeout: 5000 });
}

/**
 * Close drawer and verify it's hidden
 */
export async function closeDrawer(page: Page) {
  const drawer = page.getByTestId("sheet-content");
  // Try Escape first
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden({ timeout: 3000 }).catch(async () => {
    // Fallback: click outside or check if already hidden
    const isHidden = await drawer.isHidden();
    if (!isHidden) {
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden({ timeout: 3000 });
    }
  });
}
