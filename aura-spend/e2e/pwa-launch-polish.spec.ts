import { expect, test } from "@playwright/test";
import { dismissOnboardingIfPresent } from "./helpers";

/**
 * P1-11 — PWA launch polish (F14).
 * 1. iOS `apple-touch-startup-image` links are emitted in <head>.
 * 2. The web manifest carries `screenshots` (narrow + wide).
 * 3. The calm offline pill appears only while offline, driven by
 *    `PWAProvider.isOnline` ("Offline — everything still works").
 */
test.describe("P1-11 — PWA launch polish", () => {
  test("startup images linked and manifest carries screenshots", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);

    const startupLinks = page.locator('link[rel="apple-touch-startup-image"]');
    expect(await startupLinks.count()).toBeGreaterThan(0);
    expect(await startupLinks.first().getAttribute("href")).toMatch(
      /^\/splash\/splash-\d+x\d+\.png$/,
    );

    const manifestHref = await page
      .locator('link[rel="manifest"]')
      .first()
      .getAttribute("href");
    expect(manifestHref).toBeTruthy();
    const manifest = await page.evaluate(async (href) => {
      const res = await fetch(href as string);
      return (await res.json()) as {
        screenshots?: { src: string; form_factor?: string }[];
      };
    }, manifestHref);
    expect(manifest.screenshots?.length ?? 0).toBeGreaterThanOrEqual(2);
    const factors = (manifest.screenshots ?? []).map((s) => s.form_factor);
    expect(factors).toContain("narrow");
    expect(factors).toContain("wide");
  });

  test("offline pill shows only while offline and is dismissible", async ({
    context,
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("calendar-grid")).toBeVisible();
    await dismissOnboardingIfPresent(page);

    const pill = page.getByTestId("offline-pill");
    await expect(pill).toBeHidden();

    await context.setOffline(true);
    await expect(pill).toBeVisible({ timeout: 5000 });
    await expect(pill).toHaveText("Offline — everything still works");

    // Manual removal for the episode.
    await page.getByTestId("offline-pill-dismiss").click();
    await expect(pill).toBeHidden();

    await context.setOffline(false);
    await expect(pill).toBeHidden({ timeout: 8000 });
  });
});
