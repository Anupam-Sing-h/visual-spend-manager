import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoticeHost } from "./NoticeHost";
import { toast } from "@/lib/toast";

describe("NoticeHost (Issue #73 A1 in-flow notices)", () => {
  afterEach(() => {
    act(() => toast.dismiss());
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("keeps an empty live region mounted and renders notices in flow", () => {
    render(<NoticeHost />);
    const host = screen.getByTestId("notice-host");
    expect(host).toHaveAttribute("aria-live", "polite");
    expect(host).toHaveClass("sr-only");
    expect(host).not.toHaveAttribute("data-notice-surface");
    expect(host.querySelectorAll("[data-notice]")).toHaveLength(0);

    act(() => {
      toast("Saved · Groceries · Today", { duration: Infinity });
    });

    expect(host).toHaveAttribute("data-notice-surface", "in-flow");
    expect(host).not.toHaveClass("sr-only");
    expect(screen.getByText("Saved · Groceries · Today")).toBeInTheDocument();
  });

  it("runs the primary action once and dismisses the notice", () => {
    const onClick = vi.fn();
    render(<NoticeHost />);
    act(() => {
      toast("Saved", {
        duration: Infinity,
        action: { label: "Undo", onClick },
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("notice-host").querySelectorAll("[data-notice]")).toHaveLength(0);
  });

  it("supports a secondary cancel action and unique manual dismiss labels", () => {
    const onCancel = vi.fn();
    render(<NoticeHost />);
    act(() => {
      toast("Saved offscreen", {
        duration: Infinity,
        cancel: { label: "View saved day", onClick: onCancel },
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "View saved day" }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    act(() => {
      toast.success("Changes saved", { duration: Infinity });
      toast.error("Could not save", { duration: Infinity });
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save");
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss notification: Changes saved" })
    );
    expect(screen.queryByText("Changes saved")).not.toBeInTheDocument();
    expect(screen.getByText("Could not save")).toBeInTheDocument();
  });

  it("auto-dismisses after duration and calls onAutoClose", () => {
    vi.useFakeTimers();
    const onAutoClose = vi.fn();
    render(<NoticeHost />);
    act(() => {
      toast("Expense deleted", { duration: 1000, onAutoClose });
    });
    expect(screen.getByText("Expense deleted")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByText("Expense deleted")).not.toBeInTheDocument();
    expect(onAutoClose).toHaveBeenCalledTimes(1);
  });

  it("replaces a notice with the same id and resets its timer", () => {
    vi.useFakeTimers();
    const firstAutoClose = vi.fn();
    render(<NoticeHost />);
    act(() => {
      toast.info("New version available", {
        id: "update",
        description: "Reload to apply.",
        duration: 1000,
        onAutoClose: firstAutoClose,
      });
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    act(() => {
      toast.info("New version available", {
        id: "update",
        description: "Still ready.",
        duration: 1000,
      });
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.getByText("Still ready.")).toBeInTheDocument();
    expect(firstAutoClose).not.toHaveBeenCalled();
    expect(screen.getAllByText("New version available")).toHaveLength(1);
    expect(screen.queryByText("Reload to apply.")).not.toBeInTheDocument();
  });

  it("shows notices in the overlay host while open and returns them to the page host on close", () => {
    const pageView = render(<NoticeHost />);
    const overlayView = render(<NoticeHost scope="overlay" />);

    act(() => {
      toast.error("Could not save expense.", { duration: Infinity });
    });

    const pageHost = screen.getByTestId("notice-host");
    const overlayHost = screen.getByTestId("overlay-notice-host");
    expect(pageHost.querySelectorAll("[data-notice]")).toHaveLength(0);
    expect(within(overlayHost).getByText("Could not save expense.")).toBeInTheDocument();

    act(() => {
      overlayView.unmount();
    });
    expect(pageHost.querySelectorAll("[data-notice]")).toHaveLength(1);
    expect(within(pageHost).getByText("Could not save expense.")).toBeInTheDocument();
    pageView.unmount();
  });

  it("routes to the page host while an overlay host is inactive", () => {
    const pageView = render(<NoticeHost />);
    const overlayView = render(<NoticeHost scope="overlay" active={false} />);

    act(() => {
      toast("Snapshot restored successfully.", { duration: Infinity });
    });

    expect(
      within(screen.getByTestId("overlay-notice-host")).queryByText(
        "Snapshot restored successfully."
      )
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("notice-host")).getByText(
        "Snapshot restored successfully."
      )
    ).toBeInTheDocument();
    overlayView.unmount();
    pageView.unmount();
  });

  it("routes close-transition notices to the page host when active toggles false", () => {
    const pageView = render(<NoticeHost />);
    const overlayView = render(<NoticeHost scope="overlay" active />);

    act(() => {
      overlayView.rerender(<NoticeHost scope="overlay" active={false} />);
    });
    act(() => {
      toast.success("Changes saved", { duration: Infinity });
    });

    expect(
      within(screen.getByTestId("overlay-notice-host")).queryByText("Changes saved")
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("notice-host")).getByText("Changes saved")
    ).toBeInTheDocument();
    overlayView.unmount();
    pageView.unmount();
  });

  it("routes to the previous overlay host when a stacked overlay closes", () => {
    const pageView = render(<NoticeHost />);
    const lowerView = render(<NoticeHost scope="overlay" />);
    const upperView = render(<NoticeHost scope="overlay" />);
    const hosts = screen.getAllByTestId("overlay-notice-host");
    expect(hosts).toHaveLength(2);

    act(() => {
      toast.error("Could not save changes.", { duration: Infinity });
    });
    expect(
      within(hosts[1]!).getByText("Could not save changes.")
    ).toBeInTheDocument();
    expect(within(hosts[0]!).queryByText("Could not save changes.")).not.toBeInTheDocument();

    act(() => {
      upperView.unmount();
    });
    expect(
      within(screen.getByTestId("overlay-notice-host")).getByText(
        "Could not save changes."
      )
    ).toBeInTheDocument();
    lowerView.unmount();
    pageView.unmount();
  });
});
