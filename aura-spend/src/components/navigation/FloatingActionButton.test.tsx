import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let mockPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

const { FloatingActionButton } = await import("./FloatingActionButton");

function mountAt(pathname: string) {
  mockPathname = pathname;
  return render(<FloatingActionButton />);
}

describe("FloatingActionButton visibility (S01-T05)", () => {
  it("renders on calendar-context routes with an accessible name", () => {
    mountAt("/");
    const fab = screen.getByRole("button", { name: "Add expense" });
    expect(fab).toHaveAttribute("data-testid", "fab");
  });

  it("is hidden on ledger, reports, settings and categories", () => {
    for (const route of ["/ledger", "/reports", "/settings", "/categories"]) {
      const { unmount } = mountAt(route);
      expect(
        screen.queryByRole("button", { name: "Add expense" }),
        `hidden on ${route}`
      ).not.toBeInTheDocument();
      unmount();
    }
  });

  it("carries GPU-isolation inline styles (I19)", () => {
    mountAt("/");
    const fab = screen.getByRole("button", { name: "Add expense" });
    expect(fab.style.transform).toBe("translateZ(0)");
    expect(fab.style.contain).toBe("paint");
  });
});
