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
  it("renders a primary nav with four links and no tab-widget semantics", () => {
    render(<LiquidGlassTabBar />);

    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(4);
    for (const link of links) {
      // ≥44pt touch targets (PRD §8.4) via utility classes.
      expect(link.className).toContain("min-h-11");
      expect(link.className).toContain("min-w-11");
    }
    // #42: page navigation is a plain nav — no managed tabpanels exist,
    // so the ARIA tabs pattern must not be announced here.
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    for (const link of links) {
      expect(link).not.toHaveAttribute("aria-selected");
    }
  });

  it("marks exactly one active link from the current pathname", () => {
    mockPathname = "/reports";
    render(<LiquidGlassTabBar />);

    expect(screen.getByTestId("tab-reports")).toHaveAttribute(
      "aria-current",
      "page"
    );
    for (const id of ["tab-calendar", "tab-categories", "tab-settings"]) {
      expect(screen.getByTestId(id)).not.toHaveAttribute("aria-current");
    }
    mockPathname = "/";
  });

  it("treats root as Calendar and never prefixes other routes", () => {
    mockPathname = "/settings/backup";
    render(<LiquidGlassTabBar />);
    expect(screen.getByTestId("tab-settings")).toHaveAttribute(
      "aria-current",
      "page"
    );
    mockPathname = "/";
  });

  it("supports arrow-key navigation across the links", async () => {
    mockPathname = "/";
    const user = userEvent.setup();
    render(<LiquidGlassTabBar />);

    await user.click(screen.getByTestId("tab-calendar"));
    push.mockClear();

    await user.keyboard("{ArrowRight}");
    expect(push).toHaveBeenCalledWith("/categories");
    expect(screen.getByTestId("tab-categories")).toHaveFocus();

    await user.keyboard("{Home}");
    expect(push).toHaveBeenCalledWith("/");
    expect(screen.getByTestId("tab-calendar")).toHaveFocus();

    await user.keyboard("{End}");
    expect(push).toHaveBeenCalledWith("/settings");
    expect(screen.getByTestId("tab-settings")).toHaveFocus();

    await user.keyboard("{ArrowLeft}");
    expect(push).toHaveBeenCalledWith("/settings");
    expect(screen.getByTestId("tab-settings")).toHaveFocus();
  });
});
