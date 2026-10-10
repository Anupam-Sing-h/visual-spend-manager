import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./clipboard";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("copyText", () => {
  it("uses the async Clipboard API when available", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    await expect(copyText("Food & Dining · $6.50")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("Food & Dining · $6.50");
  });

  it("falls back to execCommand when the Clipboard API rejects", async () => {
    const writeText = vi.fn(async () => {
      throw new DOMException("denied", "NotAllowedError");
    });
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    // jsdom ships no execCommand — install the mock directly.
    const execMock = vi.fn(() => true);
    (document as unknown as Record<string, unknown>).execCommand = execMock;

    await expect(copyText("Shopping · $118.00")).resolves.toBe(true);
    expect(execMock).toHaveBeenCalledWith("copy");
    // The scratch textarea is removed again.
    expect(document.body.querySelector("textarea")).toBeNull();
  });

  it("returns false when every path fails", async () => {
    vi.stubGlobal("navigator", {});
    const execMock = vi.fn(() => false);
    (document as unknown as Record<string, unknown>).execCommand = execMock;

    await expect(copyText("Total spent · $142.50")).resolves.toBe(false);
    expect(execMock).toHaveBeenCalledWith("copy");
  });
});
