import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const push = vi.fn();
let mockPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push }),
}));

const { LiquidGlassTabBar } = await import("./LiquidGlassTabBar");

describe("LiquidGlassTabBar (S01-T04)", () => {
  it("renders a 4-tab tablist with tab semantics", () => {
    render(<LiquidGlassTabBar />);

    expect(screen.getByRole("tablist", { name: "Primary" })).toBeInTheDocument();
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(4);
    for (const tab of tabs) {
      // ≥44pt touch targets (PRD §8.4) via utility classes.
      expect(tab.className).toContain("min-h-11");
      expect(tab.className).toContain("min-w-11");
      expect(tab.getAttribute("aria-controls")).toBe("shell-content");
    }
  });

  it("marks exactly one active tab from the current pathname", () => {
    mockPathname = "/reports";
    render(<LiquidGlassTabBar />);

    expect(screen.getByTestId("tab-reports")).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByTestId("tab-reports")).toHaveAttribute(
      "aria-current",
      "page"
    );
    for (const id of ["tab-calendar", "tab-categories", "tab-settings"]) {
      expect(screen.getByTestId(id)).toHaveAttribute("aria-selected", "false");
    }
    mockPathname = "/";
  });

  it("treats root as Calendar and never prefixes other routes", () => {
    mockPathname = "/settings/backup";
    render(<LiquidGlassTabBar />);
    expect(screen.getByTestId("tab-settings")).toHaveAttribute(
      "aria-selected",
      "true"
    );
    mockPathname = "/";
  });

  it("supports arrow-key navigation across tabs", async () => {
    const user = userEvent.setup();
    render(<LiquidGlassTabBar />);

    await user.click(screen.getByTestId("tab-calendar"));
    push.mockClear();

    await user.keyboard("{ArrowRight}");
    expect(push).toHaveBeenCalledWith("/categories");

    await user.keyboard("{Home}");
    expect(push).toHaveBeenCalledWith("/");
  });
});
