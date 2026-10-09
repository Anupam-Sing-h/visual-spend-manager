import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PWAProvider } from "@/components/providers/PWAProvider";
import { OFFLINE_PILL_AUTO_HIDE_MS, OfflinePill } from "./OfflinePill";

function renderPill() {
  return render(
    <PWAProvider>
      <OfflinePill />
    </PWAProvider>,
  );
}

describe("OfflinePill (P1-11)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders nothing while online", () => {
    renderPill();
    expect(screen.queryByTestId("offline-pill")).toBeNull();
  });

  it("shows the calm offline pill when connectivity drops", () => {
    renderPill();
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    const pill = screen.getByTestId("offline-pill");
    expect(pill).toHaveTextContent("Offline — everything still works");
    expect(pill).toHaveAttribute("role", "status");
  });

  it("hides again when connectivity returns", () => {
    renderPill();
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByTestId("offline-pill")).toBeVisible();
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByTestId("offline-pill")).toBeNull();
  });

  it("dismisses via the X button for the current episode only", () => {
    renderPill();
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    const dismiss = screen.getByTestId("offline-pill-dismiss");
    expect(dismiss).toHaveAttribute("aria-label", "Dismiss offline notice");
    fireEvent.click(dismiss);
    expect(screen.queryByTestId("offline-pill")).toBeNull();

    // Still offline: stays dismissed…
    act(() => {
      vi.advanceTimersByTime(OFFLINE_PILL_AUTO_HIDE_MS);
    });
    expect(screen.queryByTestId("offline-pill")).toBeNull();

    // …but the next offline episode re-shows it.
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByTestId("offline-pill")).toBeVisible();
  });

  it("hides automatically after the calm beat", () => {
    renderPill();
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByTestId("offline-pill")).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(OFFLINE_PILL_AUTO_HIDE_MS);
    });
    expect(screen.queryByTestId("offline-pill")).toBeNull();
  });
});
