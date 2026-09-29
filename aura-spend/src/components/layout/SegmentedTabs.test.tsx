import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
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

  it("uses the compact tab metrics (container min-h-10, buttons min-h-9)", () => {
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
      expect(tab.className).toContain("min-h-9");
    }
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
