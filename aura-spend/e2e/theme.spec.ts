import { expect, test } from "@playwright/test";

const ALL_THEMES = [
  "aurora-sage",
  "twilight-slate",
  "frost-light",
  "oled-black",
] as const;

test.describe("S01-T02 theme engine evidence", () => {
  for (const name of ALL_THEMES) {
    test(`palette switch repaints: ${name}`, async ({ page }) => {
      await page.goto("/dev/tokens");

      await page.getByTestId(`theme-toggle-${name}`).click();

      await expect(page.getByTestId("active-theme")).toHaveText(name);
      expect(await page.locator("html").getAttribute("data-theme")).toBe(name);

      await page.screenshot({
        path: `qa-evidence/theme-${name}.png`,
        fullPage: true,
      });
    });
  }

  test("hard refresh preserves last-selected theme with no default flash", async ({
    page,
  }) => {
    // Record the earliest data-theme value observed on the next document,
    // plus when it appeared relative to navigation start.
    await page.addInitScript(() => {
      const timeline: Array<{ theme: string | null; at: number }> = [];
      (window as unknown as Record<string, unknown>).__themeTimeline = timeline;
      const htmlObserver = new MutationObserver(() => {
        const t = document.documentElement.getAttribute("data-theme");
        if (t) timeline.push({ theme: t, at: performance.now() });
      });
      const bootObserver = new MutationObserver((_m, obs) => {
        if (document.documentElement) {
          htmlObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["data-theme"],
          });
          obs.disconnect();
        }
      });
      bootObserver.observe(document, { childList: true });
    });

    await page.goto("/dev/tokens");
    await page.getByTestId("theme-toggle-oled-black").click();
    await expect(page.getByTestId("active-theme")).toHaveText("oled-black");

    await page.reload();
    await expect(page.getByTestId("active-theme")).toHaveText("oled-black");

    const timeline = (await page.evaluate(
      () =>
        (window as unknown as Record<string, unknown>).__themeTimeline as Array<{
          theme: string | null;
          at: number;
        }>
    )) as Array<{ theme: string | null; at: number }>;

    // The FIRST pre-paint application must already be the persisted theme.
    expect(timeline.length).toBeGreaterThan(0);
    expect(timeline[0].theme).toBe("oled-black");
    expect(timeline[0].at).toBeLessThan(100); // applied before first paint

    await page.screenshot({ path: "qa-evidence/theme-reload-no-flash.png" });
  });

  test(".tabular utility renders tabular numerals on fixture amounts", async ({
    page,
  }) => {
    await page.goto("/dev/tokens");

    const variant = await page
      .getByTestId("tabular-amount-groceries")
      .evaluate((el) => getComputedStyle(el).fontVariantNumeric);

    expect(variant).toContain("tabular-nums");
  });
});
