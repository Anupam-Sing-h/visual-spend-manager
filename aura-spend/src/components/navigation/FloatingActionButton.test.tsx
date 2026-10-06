import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let mockPathname = "/";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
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

describe("FloatingActionButton page-owned instances", () => {
  it("renders custom label/testid and navigates via href", async () => {
    pushMock.mockClear();
    const { unmount } = render(
      <FloatingActionButton
        label="Open ledger"
        testId="reports-ledger-fab"
        href="/ledger"
        visible
      />
    );
    const fab = screen.getByRole("button", { name: "Open ledger" });
    expect(fab).toHaveAttribute("data-testid", "reports-ledger-fab");
    fab.click();
    expect(pushMock).toHaveBeenCalledWith("/ledger");
    unmount();
  });

  it("fires a light tap haptic on press (P0-12)", async () => {
    const vibrate = vi.fn().mockReturnValue(true);
    const original = navigator.vibrate;
    navigator.vibrate = vibrate;
    try {
      mockPathname = "/";
      const { unmount } = render(<FloatingActionButton />);
      screen.getByRole("button", { name: "Add expense" }).click();
      expect(vibrate).toHaveBeenCalledWith(8);
      unmount();
    } finally {
      navigator.vibrate = original;
    }
  });

  it("honors visible override on non-calendar routes and onPress action", async () => {
    const onPress = vi.fn();
    mockPathname = "/settings";
    const { unmount } = render(
      <FloatingActionButton
        label="Add category"
        testId="categories-create-fab"
        onPress={onPress}
        visible
      />
    );
    const fab = screen.getByRole("button", { name: "Add category" });
    expect(fab).toBeInTheDocument();
    fab.click();
    expect(onPress).toHaveBeenCalledTimes(1);
    unmount();
    mockPathname = "/";
  });
});
