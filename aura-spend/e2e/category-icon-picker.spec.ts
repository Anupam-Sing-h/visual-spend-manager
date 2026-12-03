import { expect, test, type Page } from "@playwright/test";
import {
  confirmCurrencyIfPresent,
  dismissOnboardingIfPresent,
  openCategoryDrawer,
  waitForTaxonomySeed,
} from "./helpers";

async function openCategoriesWithSeed(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible({
    timeout: 20000,
  });
  await dismissOnboardingIfPresent(page);
  await waitForTaxonomySeed(page);
  await page.goto("/categories");
  await expect(page.getByTestId("manager-root")).toBeVisible({
    timeout: 20000,
  });
  await expect(page.getByTestId("categories-create-fab")).toBeVisible({
    timeout: 15000,
  });
}

test.describe("Category icon picker & smooth open (issue #27)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("renders icons in a 2-row horizontal scroll grid, names tapped icons, and keeps budget cap reachable", async ({
    page,
  }) => {
    await openCategoriesWithSeed(page);
    await openCategoryDrawer(page);

    const grid = page.getByTestId("icon-grid");
    await expect(grid).toBeVisible();

    const layout = await grid.evaluate((el) => {
      const radios = Array.from(
        el.querySelectorAll<HTMLElement>('[role="radio"]')
      );
      const distinctRows = new Set(
        radios.map((node) => Math.round(node.getBoundingClientRect().top))
      );
      return {
        count: radios.length,
        rowCount: distinctRows.size,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        height: Math.round(el.getBoundingClientRect().height),
      };
    });

    expect(layout.count).toBe(33);
    expect(layout.rowCount).toBe(2);
    expect(layout.scrollWidth).toBeGreaterThan(layout.clientWidth);
    expect(layout.height).toBeLessThan(150);

    // Budget cap stays visible inside the mobile drawer viewport without scrolling past icons.
    const capBox = await page.getByTestId("drawer-cap").boundingBox();
    expect(capBox).not.toBeNull();
    expect(capBox!.y + capBox!.height).toBeLessThan(844);

    // Selected icon names itself visibly from the existing aria-label text source.
    await expect(page.getByTestId("selected-icon-label")).toHaveText(
      "Utensils"
    );

    await page.getByTestId("icon-gamepad").click();
    await expect(page.getByTestId("selected-icon-label")).toHaveText(
      "Gamepad"
    );

    // Trailing icon is reachable by horizontal scroll and updates the visible label.
    const receipt = page.getByTestId("icon-receipt");
    await receipt.scrollIntoViewIfNeeded();
    await receipt.click();
    await expect(page.getByTestId("selected-icon-label")).toHaveText(
      "Receipt"
    );

    await page.getByTestId("drawer-name").fill("Arcade & Bills");
    await page.getByTestId("drawer-save").click();
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden({
      timeout: 10000,
    });
    await expect(page.getByTestId("manager-root")).toContainText(
      "Arcade & Bills"
    );
  });

  test("decouples focus during normal open animation and focuses immediately under reduced motion", async ({
    page,
  }) => {
    await openCategoriesWithSeed(page);

    // Confirm currency beforehand via first open so we measure pure drawer open behavior.
    await page.getByTestId("categories-create-fab").click();
    await confirmCurrencyIfPresent(page, page.getByTestId("drawer-name"));
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden({
      timeout: 8000,
    });

    // Install an in-page probe to record mount-to-focus delay without Playwright IPC skew.
    await page.evaluate(() => {
      const win = window as unknown as {
        __drawerProbe?: {
          mountedAt: number | null;
          focusedAt: number | null;
          focusedOnMount: boolean;
        };
        __resetDrawerProbe?: () => void;
      };
      const reset = () => {
        win.__drawerProbe = {
          mountedAt: null,
          focusedAt: null,
          focusedOnMount: false,
        };
      };
      reset();
      win.__resetDrawerProbe = reset;

      const observer = new MutationObserver(() => {
        const input = document.querySelector<HTMLElement>(
          '[data-testid="drawer-name"]'
        );
        if (input && win.__drawerProbe && win.__drawerProbe.mountedAt === null) {
          win.__drawerProbe.mountedAt = performance.now();
          win.__drawerProbe.focusedOnMount = document.activeElement === input;
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });

      document.addEventListener(
        "focusin",
        (event) => {
          const target = event.target;
          if (
            target instanceof HTMLElement &&
            target.getAttribute("data-testid") === "drawer-name" &&
            win.__drawerProbe &&
            win.__drawerProbe.focusedAt === null
          ) {
            win.__drawerProbe.focusedAt = performance.now();
          }
        },
        true
      );
    });

    // Normal motion: input is not focused on mount, and focus waits until the slide settles.
    await page.getByTestId("categories-create-fab").click();
    await expect(page.getByTestId("drawer-name")).toBeFocused({
      timeout: 3000,
    });
    const normalProbe = await page.evaluate(
      () =>
        (
          window as unknown as {
            __drawerProbe: {
              mountedAt: number | null;
              focusedAt: number | null;
              focusedOnMount: boolean;
            };
          }
        ).__drawerProbe
    );
    expect(normalProbe.focusedOnMount).toBe(false);
    expect(normalProbe.mountedAt).not.toBeNull();
    expect(normalProbe.focusedAt).not.toBeNull();
    expect(normalProbe.focusedAt! - normalProbe.mountedAt!).toBeGreaterThanOrEqual(
      350
    );

    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByTestId("category-edit-drawer")).toBeHidden({
      timeout: 8000,
    });

    // Reduced motion: no long running slide animation and focus moves well before the 520ms fallback.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => {
      (window as unknown as { __resetDrawerProbe: () => void }).__resetDrawerProbe();
    });
    await page.getByTestId("categories-create-fab").click();
    await expect(page.getByTestId("drawer-name")).toBeFocused({
      timeout: 3000,
    });
    const reducedResult = await page.evaluate(() => {
      const probe = (
        window as unknown as {
          __drawerProbe: {
            mountedAt: number | null;
            focusedAt: number | null;
          };
        }
      ).__drawerProbe;
      const root = document.querySelector<HTMLElement>(
        '[data-testid="category-edit-drawer"]'
      );
      const running = root
        ? document
            .getAnimations()
            .filter((anim) => {
              const target = (anim.effect as KeyframeEffect | null)?.target;
              const dur = anim.effect?.getTiming().duration;
              return (
                anim.playState === "running" &&
                target instanceof Node &&
                root.contains(target) &&
                typeof dur === "number" &&
                dur > 10
              );
            })
            .map((anim) => anim.effect?.getTiming().duration)
        : [];
      return {
        delayMs:
          probe.focusedAt !== null && probe.mountedAt !== null
            ? probe.focusedAt - probe.mountedAt
            : null,
        running,
      };
    });
    expect(reducedResult.running).toEqual([]);
    expect(reducedResult.delayMs).not.toBeNull();
    expect(reducedResult.delayMs!).toBeLessThan(250);
  });
});
