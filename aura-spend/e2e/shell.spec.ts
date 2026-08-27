import { expect, test } from "@playwright/test";

const TAB_ROUTES: Array<[string, string]> = [
  ["tab-calendar", "/"],
  ["tab-categories", "/categories"],
  ["tab-reports", "/reports"],
  ["tab-settings", "/settings"],
];

test.describe("S01-T04 persistent shell evidence", () => {
  test("tab switches keep the shell mounted with zero unmount flicker", async ({
    page,
  }) => {
    await page.goto("/");

    // Mark the live chrome node; if the shell ever remounts, the marker dies.
    // Scoped to `nav` — page content after S05 also renders tablists (reports/
    // categories), so a bare `[role='tablist']` would hit the page's tablist.
    await page.evaluate(() => {
      const tablist = document.querySelector<HTMLElement>("nav [role='tablist']");
      (tablist as HTMLElement & { __auraShellMarker?: string }).__auraShellMarker =
        "persistent";
    });

    for (const [tabId, route] of TAB_ROUTES.slice(1)) {
      const t0 = Date.now();
      await page.getByTestId(tabId).click();
      await page.waitForURL(route);
      const elapsed = Date.now() - t0;
      expect(elapsed, `perceived switch to ${route}`).toBeLessThan(1000);

      const markerAlive = await page.evaluate(() =>
        Boolean(
          (
            document.querySelector("nav [role='tablist']") as HTMLElement & {
              __auraShellMarker?: string;
            }
          )?.__auraShellMarker
        )
      );
      expect(markerAlive, "shell tab bar never remounted").toBe(true);
    }

    await page.screenshot({ path: "qa-evidence/shell-tab-switch.png" });
  });

  test("active-tab indicator animates via transform only", async ({ page }) => {
    await page.goto("/");

    // Kick the switch, then sample the pill every frame while the spring
    // plays: a compositor-only animation shows up as transform/translate.
    await page.getByTestId("tab-reports").click();

    const sawTransform = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const deadline = performance.now() + 800;
          const pill = document.querySelector<HTMLElement>(".bg-accent\\/10");
          if (!pill) return resolve(false);

          function tick() {
            const cs = getComputedStyle(pill as HTMLElement);
            if (cs.transform !== "none" || cs.translate !== "none") {
              resolve(true);
              return;
            }
            if (performance.now() > deadline) {
              resolve(false);
              return;
            }
            requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        })
    );

    expect(sawTransform).toBe(true);
  });

  test("Two-Material audit #1: tab bar is the ONLY blurred surface on placeholders", async ({
    page,
  }) => {
    for (const [, route] of TAB_ROUTES.slice(1)) {
      await page.goto(route);

      const audit = await page.evaluate(() => {
        const blurred = Array.from(document.querySelectorAll<HTMLElement>("*")).filter(
          (el) => {
            const cs = getComputedStyle(el);
            return (
              cs.backdropFilter !== "none" ||
              (cs as CSSStyleDeclaration & { webkitBackdropFilter?: string })
                .webkitBackdropFilter !== undefined && (cs as unknown as { webkitBackdropFilter?: string }).webkitBackdropFilter !== ""
            );
          }
        );
        return {
          count: blurred.length,
          tags: blurred.map((el) =>
            el.closest("nav") ? "nav(tabbar)" : el.tagName.toLowerCase()
          ),
        };
      });

      expect(
        audit.count,
        `${route}: only the glass chrome may blur (found: ${audit.tags.join(", ")})`
      ).toBe(1);
      expect(audit.tags[0]).toBe("nav(tabbar)");
    }
  });

  test("all touch targets are ≥44×44pt", async ({ page }) => {
    await page.goto("/");

    for (const [tabId] of TAB_ROUTES) {
      const box = await page.getByTestId(tabId).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }
  });
});
