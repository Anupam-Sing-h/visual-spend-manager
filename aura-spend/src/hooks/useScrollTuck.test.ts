import { renderHook, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent } from "@testing-library/react";
import { useScrollTuck } from "./useScrollTuck";

const scrollYDesc = Object.getOwnPropertyDescriptor(window, "scrollY");

function setScrollY(y: number) {
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    writable: true,
    value: y,
  });
  fireEvent.scroll(window);
}

afterEach(() => {
  if (scrollYDesc !== undefined) {
    Object.defineProperty(window, "scrollY", scrollYDesc);
  }
});

describe("useScrollTuck (P2-04)", () => {
  it("starts untucked and ignores travel below hysteresis", () => {
    setScrollY(0);
    const { result } = renderHook(() => useScrollTuck());
    expect(result.current).toBe(false);
    act(() => setScrollY(5));
    expect(result.current).toBe(false);
  });

  it("tucks on scroll-down past the top zone, returns on scroll-up", () => {
    setScrollY(0);
    const { result, unmount } = renderHook(() => useScrollTuck());
    try {
      act(() => setScrollY(300));
      expect(result.current).toBe(true);
      act(() => setScrollY(150));
      expect(result.current).toBe(false);
    } finally {
      unmount();
    }
  });

  it("never tucks near the top even on downward travel", () => {
    setScrollY(0);
    const { result, unmount } = renderHook(() => useScrollTuck());
    try {
      act(() => setScrollY(40));
      expect(result.current).toBe(false);
    } finally {
      unmount();
    }
  });

  it("stops listening on unmount", () => {
    const removeSpy = vi.spyOn(window, "removeEventListener");
    try {
      const { unmount } = renderHook(() => useScrollTuck());
      unmount();
      expect(removeSpy).toHaveBeenCalledWith("scroll", expect.any(Function));
    } finally {
      removeSpy.mockRestore();
    }
  });
});
