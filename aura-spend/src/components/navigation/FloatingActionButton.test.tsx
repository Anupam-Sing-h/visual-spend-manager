import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { useAppStore } from "@/stores/useAppStore";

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

// Earlier tests press the FAB (opening Quick-Log); never leak drawer state.
beforeEach(() => {
  act(() => useAppStore.getState().closeDrawer());
});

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

describe("FloatingActionButton scroll tuck (P2-04)", () => {
  const scrollYDesc = Object.getOwnPropertyDescriptor(window, "scrollY");

  beforeEach(() => {
    mockPathname = "/";
    act(() => useAppStore.getState().closeDrawer());
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: 0,
    });
  });

  afterEach(() => {
    if (scrollYDesc !== undefined) {
      Object.defineProperty(window, "scrollY", scrollYDesc);
    }
    act(() => useAppStore.getState().closeDrawer());
    mockPathname = "/";
  });

  function setScrollY(y: number) {
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: y,
    });
    fireEvent.scroll(window);
  }

  it("tucks on scroll-down past the top zone, returns on scroll-up", () => {
    const { unmount } = mountAt("/");
    const wrap = screen.getByTestId("fab-wrap");
    const fab = screen.getByTestId("fab");
    expect(wrap).toHaveAttribute("aria-hidden", "false");

    act(() => setScrollY(400));
    expect(wrap).toHaveAttribute("aria-hidden", "true");
    // Tucked chrome is aria-hidden: assert by testid, not role.
    expect(fab).toHaveAttribute("tabindex", "-1");

    act(() => setScrollY(100));
    expect(wrap).toHaveAttribute("aria-hidden", "false");
    unmount();
  });

  it("page-owned instances tuck too (consistent chrome everywhere)", () => {
    mockPathname = "/settings";
    const { unmount } = render(
      <FloatingActionButton
        label="Add category"
        testId="categories-create-fab"
        visible
      />
    );
    act(() => setScrollY(900));
    expect(screen.getByTestId("fab-wrap")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    act(() => setScrollY(0));
    expect(screen.getByTestId("fab-wrap")).toHaveAttribute(
      "aria-hidden",
      "false"
    );
    unmount();
  });

  it("hides behind an open drawer and returns on close", () => {
    const { unmount } = mountAt("/");
    const wrap = screen.getByTestId("fab-wrap");
    act(() => useAppStore.getState().openQuickLog());
    expect(wrap).toHaveAttribute("aria-hidden", "true");
    act(() => useAppStore.getState().closeDrawer());
    expect(wrap).toHaveAttribute("aria-hidden", "false");
    unmount();
  });
});
