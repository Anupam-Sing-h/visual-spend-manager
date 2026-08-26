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

// jsdom lacks pointer-capture APIs; vaul sheet drag handles need them (Sprint 04+).
if (
  typeof window !== "undefined" &&
  typeof Element !== "undefined" &&
  typeof Element.prototype.setPointerCapture !== "function"
) {
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
}
