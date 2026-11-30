import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useThemeStore } from "@/stores/useThemeStore";
import { SegmentedTabs } from "./SegmentedTabs";

const OPTIONS = [
  { value: "month", label: "Month", testId: "mode-month" },
  { value: "week", label: "Week", testId: "mode-week" },
] as const;

describe("SegmentedTabs canonical metrics (RC6-06)", () => {
  it("selects the active option and reports changes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SegmentedTabs
        options={OPTIONS}
        value="month"
        onChange={onChange}
        ariaLabel="Calendar mode"
        layoutId="test-pill"
        testId="mode-toggle"
      />
    );

    expect(screen.getByRole("tab", { name: "Month" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByRole("tab", { name: "Week" })).toHaveAttribute(
      "aria-selected",
      "false"
    );

    await user.click(screen.getByRole("tab", { name: "Week" }));
    expect(onChange).toHaveBeenCalledWith("week");
  });

  it("uses the compact tab metrics (container min-h-10, buttons min-h-11)", () => {
    const { container } = render(
      <SegmentedTabs
        options={OPTIONS}
        value="month"
        onChange={() => undefined}
        ariaLabel="Calendar mode"
        layoutId="test-pill"
        testId="mode-toggle"
      />
    );

    const tablist = container.querySelector('[data-testid="mode-toggle"]');
    expect(tablist?.className).toContain("min-h-10");
    for (const tab of screen.getAllByRole("tab")) {
      expect(tab.className).toContain("min-h-11");
    }
  });

  it("keeps multi-option labels on one shrinkable line", () => {
    render(
      <SegmentedTabs
        options={[
          { value: "overview", label: "Overview" },
          { value: "categories", label: "Categories" },
          { value: "trends", label: "Trends" },
        ]}
        value="overview"
        onChange={() => undefined}
        ariaLabel="Report sections"
        layoutId="test-multi-option-pill"
      />
    );

    for (const name of ["Overview", "Categories", "Trends"]) {
      const tab = screen.getByRole("tab", { name });
      expect(tab.className).toContain("min-w-0");
      expect(tab.className).toContain("min-h-11");
      expect(tab.className).toContain("px-3");
      expect(tab.querySelector("[data-segment-label]")?.className).toContain(
        "whitespace-nowrap"
      );
    }

    const active = screen.getByRole("tab", { name: "Overview" });
    expect(active.querySelector("[data-segment-thumb]")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
  });

  it("passes through roving-tabindex panel wiring when provided", () => {
    render(
      <SegmentedTabs
        options={[
          {
            value: "overview",
            label: "Overview",
            testId: "reports-tab-overview",
            id: "reports-tab-overview",
            tabIndex: 0,
            ariaControls: "reports-panel-overview",
          },
        ]}
        value="overview"
        onChange={() => undefined}
        ariaLabel="Report sections"
        layoutId="test-pill"
      />
    );

    const tab = screen.getByRole("tab", { name: "Overview" });
    expect(tab).toHaveAttribute("id", "reports-tab-overview");
    expect(tab).toHaveAttribute("tabindex", "0");
    expect(tab).toHaveAttribute("aria-controls", "reports-panel-overview");
  });
});

describe("SegmentedTabs P1-04 restyle (v2 themes only)", () => {
  afterEach(() => {
    useThemeStore.setState({ theme: "frost-light" });
  });

  function renderTabs() {
    return render(
      <SegmentedTabs
        options={OPTIONS}
        value="month"
        onChange={() => undefined}
        ariaLabel="Calendar mode"
        layoutId="test-pill-v2"
      />
    );
  }

  it("v2: neutral track, raised card thumb, accent-ink label", () => {
    useThemeStore.setState({ theme: "porcelain" });
    const { container } = renderTabs();
    const tablist = container.querySelector('[role="tablist"]')!;
    expect(tablist.className).toContain("bg-canvas");
    expect(tablist.className).toContain("min-h-10");
    const active = screen.getByRole("tab", { name: "Month" });
    expect(active.className).toContain("text-accent-ink");
    const thumb = active.querySelector("span.absolute")!;
    expect(thumb.className).toContain("bg-card");
    expect(thumb.className).not.toContain("bg-accent");
  });

  it("legacy: frozen accent-fill pill is untouched", () => {
    useThemeStore.setState({ theme: "frost-light" });
    const { container } = renderTabs();
    const tablist = container.querySelector('[role="tablist"]')!;
    expect(tablist.className).toContain("bg-card");
    const active = screen.getByRole("tab", { name: "Month" });
    expect(active.className).toContain("text-on-accent");
    const thumb = active.querySelector("span.absolute")!;
    expect(thumb.className).toContain("bg-accent");
  });
});
