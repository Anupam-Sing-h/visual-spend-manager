import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReportsHome, formatMonthLabel } from "./ReportsHome";
import { hydrateViewPrefs, useAppStore } from "@/stores/useAppStore";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/reports",
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

// The Overview section chunk drags dexie + the repository engine behind it;
// under full-suite load its first transform can exceed the 5 s default.
vi.setConfig({ testTimeout: 20_000 });

/**
 * S05-T01 — shell contract tests. The three section modules are real
 * dynamic imports; jsdom resolves them after a microtask, so assertions
 * that need section DOM use the async findBy / waitFor helpers.
 */

async function renderShell() {
  const view = render(<ReportsHome />);
  // Wait for the initially-active section chunk to resolve (the Overview
  // chunk drags the storage engine behind it — first load exceeds the
  // default 1 s findBy window in vitest's on-demand transform).
  await screen.findByTestId("overview-section", {}, { timeout: 8000 });
  return view;
}

describe("ReportsHome (S05-T01)", () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({
      activeMonth: null,
      activeDate: null,
      viewMode: "month",
      activeDrawer: null,
      subtreeFilterId: null,
      reportsTab: "overview",
    });
    hydrateViewPrefs("2026-08-14");
  });

  it("ledger FAB navigates to /ledger via the shared FAB chrome", async () => {
    pushMock.mockClear();
    const user = userEvent.setup();
    await renderShell();
    const fab = await screen.findByTestId("reports-ledger-fab");
    expect(fab).toHaveAttribute("aria-label", "Open ledger");
    await user.click(fab);
    expect(pushMock).toHaveBeenCalledWith("/ledger");
  });

  it("renders header, segmented control and the active section", async () => {
    await renderShell();
    // P2-11: the month label is the page heading (August 2026 per the
    // hydrated view prefs) — no separate "Reports" title row.
    expect(
      screen.getByRole("heading", { name: "August 2026" })
    ).toBeVisible();
    expect(screen.getByRole("tablist", { name: "Report sections" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByTestId("overview-section")).toBeVisible();
  });

  it("header follows the dense order: month h1, then Export, then tabs", async () => {
    const { container } = await renderShell();
    const header = container.querySelector('[data-testid="reports-header"]');
    expect(header).not.toBeNull();
    const at = (selector: string): number =>
      Array.prototype.indexOf.call(
        header!.querySelectorAll('h1, [data-testid], [role="tablist"]'),
        header!.querySelector(selector)
      );
    // P2-11: the month label is the page h1 — same node as the stepper
    // label testid.
    const title = at("h1");
    const stepper = at('[data-testid="reports-month-label"]');
    const exportBtn = at('[data-testid="reports-export-button"]');
    const tabs = at('[role="tablist"]');
    expect(title).toBeGreaterThan(-1);
    expect(title).toBe(stepper);
    expect(exportBtn).toBeGreaterThan(-1);
    expect(tabs).toBeGreaterThan(-1);
    expect(stepper).toBeLessThan(exportBtn);
    expect(exportBtn).toBeLessThan(tabs);
  });

  it("stepper shares the tabs' depth chrome (RC6-07c)", async () => {
    await renderShell();
    const pill = screen.getByTestId("reports-month-label").parentElement!;
    expect(pill.className).toMatch(/rounded-full/);
    expect(pill.className).toMatch(/p-1/);
    expect(pill.className).toMatch(/shadow-sm/);
  });

  it("switching sub-tabs never remounts the shell nor the opened sections", async () => {
    const user = userEvent.setup();
    await renderShell();

    const header = screen.getByTestId("reports-header");
    const overviewPanel = screen.getByTestId("overview-section").parentElement!;
    const overviewSectionNode = screen.getByTestId("overview-section");

    await user.click(screen.getByRole("tab", { name: "Categories" }));
    await screen.findByTestId("categories-section", {}, { timeout: 8000 });

    // Shell identity survives the switch (I14 — no remount, no flicker).
    // P2-11: the screen name lives in the header container, the month h1
    // stays put.
    expect(screen.getByTestId("reports-header")).toBe(header);
    expect(
      screen.getByRole("heading", { name: "August 2026" })
    ).toBeVisible();

    await user.click(screen.getByRole("tab", { name: "Overview" }));
    await waitFor(() =>
      expect(screen.getByTestId("overview-section")).toBeVisible()
    );

    // The overview section is the SAME DOM node — it was kept alive, never
    // unmounted, so its live queries never refetched unchanged month data.
    expect(screen.getByTestId("overview-section")).toBe(overviewSectionNode);
    expect(screen.getByTestId("overview-section").parentElement).toBe(
      overviewPanel
    );
  });

  it("inactive opened panels are hidden but stay mounted; unopened tabs stay lazy", async () => {
    const user = userEvent.setup();
    await renderShell();

    await user.click(screen.getByRole("tab", { name: "Categories" }));
    await screen.findByTestId("categories-section", {}, { timeout: 8000 });

    const overviewPanel = screen
      .getByTestId("overview-section")
      .parentElement as HTMLElement;
    expect(overviewPanel).toHaveAttribute("hidden");

    // Trends was never opened — its module must NOT have been fetched/mounted.
    expect(screen.queryByTestId("trends-section")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Trends" }));
    await screen.findByTestId("trends-section", {}, { timeout: 8000 });
    expect(screen.getByTestId("trends-section")).toBeVisible();
  });

  it("month selector is the single shared source across all three sections", async () => {
    const user = userEvent.setup();
    await renderShell();

    expect(screen.getByTestId("reports-month-label")).toHaveTextContent(
      "August 2026"
    );

    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(useAppStore.getState().activeMonth).toBe("2026-09");
    expect(screen.getByTestId("reports-month-label")).toHaveTextContent(
      "September 2026"
    );

    // The shared month survives a sub-tab round-trip (one source, no copies).
    await user.click(screen.getByRole("tab", { name: "Trends" }));
    await screen.findByTestId("trends-section");
    expect(useAppStore.getState().activeMonth).toBe("2026-09");
    expect(screen.getByTestId("reports-month-label")).toHaveTextContent(
      "September 2026"
    );

    await user.click(screen.getByRole("button", { name: "Previous month" }));
    expect(useAppStore.getState().activeMonth).toBe("2026-08");
  });

  it("tablist supports roving-tabindex arrow/Home/End keyboard navigation", async () => {
    const user = userEvent.setup();
    await renderShell();

    const overview = screen.getByRole("tab", { name: "Overview" });
    const categories = screen.getByRole("tab", { name: "Categories" });
    const trends = screen.getByRole("tab", { name: "Trends" });

    expect(overview).toHaveAttribute("tabindex", "0");
    expect(categories).toHaveAttribute("tabindex", "-1");

    overview.focus();
    await user.keyboard("{ArrowRight}");
    expect(useAppStore.getState().reportsTab).toBe("categories");
    expect(categories).toHaveFocus();
    expect(categories).toHaveAttribute("tabindex", "0");
    expect(overview).toHaveAttribute("tabindex", "-1");

    await user.keyboard("{End}");
    expect(useAppStore.getState().reportsTab).toBe("trends");
    expect(trends).toHaveFocus();

    await user.keyboard("{Home}");
    expect(useAppStore.getState().reportsTab).toBe("overview");

    // ArrowLeft wraps backwards from the first tab to the last.
    await user.keyboard("{ArrowLeft}");
    expect(useAppStore.getState().reportsTab).toBe("trends");
  });

  it("formatMonthLabel renders long-form month + year", () => {
    expect(formatMonthLabel("2026-08")).toBe("August 2026");
    expect(formatMonthLabel("2026-01")).toBe("January 2026");
    expect(formatMonthLabel("2025-12")).toBe("December 2025");
  });
});
