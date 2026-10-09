import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "@/stores/useAppStore";
import { SWIPE_THRESHOLD_PX, swipeDirection, usePeriodNav } from "./usePeriodNav";

/** Premium UX P1-06 (D5): one swipe model, period navigation. */
describe("swipeDirection", () => {
  it("maps horizontal travel past the threshold to a period direction", () => {
    expect(swipeDirection({ x: 200, y: 0 }, { x: 100, y: 2 })).toBe(1);
    expect(swipeDirection({ x: 100, y: 0 }, { x: 200, y: -2 })).toBe(-1);
  });

  it("ignores vertical drift and short travel", () => {
    expect(swipeDirection({ x: 0, y: 0 }, { x: 10, y: 200 })).toBe(0);
    expect(swipeDirection({ x: 0, y: 0 }, { x: SWIPE_THRESHOLD_PX, y: 0 })).toBe(0);
    expect(
      swipeDirection({ x: 0, y: 0 }, { x: SWIPE_THRESHOLD_PX + 1, y: 0 })
    ).toBe(-1);
  });
});

describe("usePeriodNav fallback (no View Transitions in jsdom)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useAppStore.setState({ activeMonth: "2026-08", activeDate: "2026-08-14", viewMode: "month" });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("commits the month synchronously and replays the enter phase", () => {
    const { result } = renderHook(() => usePeriodNav());
    act(() => {
      result.current.goNext();
    });
    expect(useAppStore.getState().activeMonth).toBe("2026-09");
    expect(result.current.slidePhase).toBe("in");
    expect(result.current.slideDir).toBe(1);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(result.current.slidePhase).toBeNull();
  });

  it("swipe semantics: forward in month view shifts the month", () => {
    const { result } = renderHook(() => usePeriodNav());
    act(() => {
      result.current.goPeriod(1);
    });
    expect(useAppStore.getState().activeMonth).toBe("2026-09");
    act(() => {
      result.current.goPeriod(-1);
    });
    expect(useAppStore.getState().activeMonth).toBe("2026-08");
  });

  it("week view shifts the week by ±7 days", () => {
    useAppStore.setState({ viewMode: "week" });
    const { result } = renderHook(() => usePeriodNav());
    act(() => {
      result.current.goPeriod(1);
    });
    expect(useAppStore.getState().activeDate).toBe("2026-08-21");
    act(() => {
      result.current.goPeriod(-1);
    });
    expect(useAppStore.getState().activeDate).toBe("2026-08-14");
  });

  it("header chevrons stay month-only in either view", () => {
    useAppStore.setState({ viewMode: "week" });
    const { result } = renderHook(() => usePeriodNav());
    act(() => {
      result.current.goMonthNext();
    });
    expect(useAppStore.getState().activeMonth).toBe("2026-09");
    // Week position untouched.
    expect(useAppStore.getState().activeDate).toBe("2026-08-14");
  });
});
