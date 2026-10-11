import { renderHook, act, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("motion/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("motion/react")>()),
  useReducedMotion: () => true,
}));

import { useScrollTuck } from "./useScrollTuck";

const scrollYDesc = Object.getOwnPropertyDescriptor(window, "scrollY");

afterEach(() => {
  if (scrollYDesc !== undefined) {
    Object.defineProperty(window, "scrollY", scrollYDesc);
  }
});

describe("useScrollTuck under reduced motion (P2-04)", () => {
  it("never tucks: static chrome is the calm contract", () => {
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: 0,
    });
    const { result, unmount } = renderHook(() => useScrollTuck());
    try {
      expect(result.current).toBe(false);
      act(() => {
        Object.defineProperty(window, "scrollY", {
          configurable: true,
          writable: true,
          value: 900,
        });
        fireEvent.scroll(window);
      });
      expect(result.current).toBe(false);
    } finally {
      unmount();
    }
  });

  it("does not leak the scroll listener", () => {
    const removeSpy = vi.spyOn(window, "removeEventListener");
    try {
      const { unmount } = renderHook(() => useScrollTuck());
      // Reduced-motion path returns before subscribing; unmount is a no-op.
      unmount();
      expect(removeSpy).not.toHaveBeenCalledWith(
        "scroll",
        expect.any(Function)
      );
    } finally {
      removeSpy.mockRestore();
    }
  });
});
