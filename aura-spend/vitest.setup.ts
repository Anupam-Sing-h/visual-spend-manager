import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom ships no IndexedDB — the storage engine tests run against
// fake-indexeddb (S01-T01 toolchain, activated with the first DB consumer).
import "fake-indexeddb/auto";

afterEach(() => {
  cleanup();
});

// jsdom lacks matchMedia; motion + theme engine need it.
if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

// jsdom lacks ResizeObserver; motion layout animations need it.
if (typeof window !== "undefined" && typeof window.ResizeObserver !== "function") {
  class ResizeObserverStub implements ResizeObserver {
    observe(): void {}

    unobserve(): void {}

    disconnect(): void {}
  }
  window.ResizeObserver = ResizeObserverStub;
}

// jsdom lacks Pointer Capture; vaul's drag-handle pointer handlers need it.
if (
  typeof window !== "undefined" &&
  typeof Element.prototype.setPointerCapture !== "function"
) {
  Element.prototype.setPointerCapture = function setPointerCapture(): void {};
  Element.prototype.releasePointerCapture =
    function releasePointerCapture(): void {};
  Element.prototype.hasPointerCapture = function hasPointerCapture(): boolean {
    return false;
  };
}
