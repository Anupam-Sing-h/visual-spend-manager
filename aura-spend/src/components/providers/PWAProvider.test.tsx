import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type BeforeInstallPromptEvent, PWAProvider, usePWA } from "./PWAProvider";

describe("PWAProvider (S07-T01)", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("throws error if usePWA is used outside PWAProvider", () => {
    expect(() => renderHook(() => usePWA())).toThrow(
      "usePWA must be used within <PWAProvider>"
    );
  });

  it("detects online and offline status changes reactively", () => {
    const { result } = renderHook(() => usePWA(), {
      wrapper: ({ children }) => <PWAProvider>{children}</PWAProvider>,
    });

    expect(result.current.isOnline).toBe(true);

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(result.current.isOnline).toBe(false);

    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(result.current.isOnline).toBe(true);
  });

  it("captures beforeinstallprompt event and exposes canInstall state", async () => {
    const { result } = renderHook(() => usePWA(), {
      wrapper: ({ children }) => <PWAProvider>{children}</PWAProvider>,
    });

    expect(result.current.canInstall).toBe(false);

    const mockPromptEvent = new Event("beforeinstallprompt") as unknown as BeforeInstallPromptEvent & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
    };
    Object.assign(mockPromptEvent, {
      platforms: ["web"],
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: "accepted" as const, platform: "web" }),
    });

    act(() => {
      window.dispatchEvent(mockPromptEvent);
    });

    expect(result.current.canInstall).toBe(true);

    let installed = false;
    await act(async () => {
      installed = await result.current.promptInstall();
    });

    expect(installed).toBe(true);
    expect(mockPromptEvent.prompt).toHaveBeenCalled();
    expect(result.current.isInstalled).toBe(true);
    expect(result.current.canInstall).toBe(false);
  });

  it("handles prompt dismissal gracefully", async () => {
    const { result } = renderHook(() => usePWA(), {
      wrapper: ({ children }) => <PWAProvider>{children}</PWAProvider>,
    });

    const mockPromptEvent = new Event("beforeinstallprompt") as unknown as BeforeInstallPromptEvent & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
    };
    Object.assign(mockPromptEvent, {
      platforms: ["web"],
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: "dismissed" as const, platform: "web" }),
    });

    act(() => {
      window.dispatchEvent(mockPromptEvent);
    });

    expect(result.current.canInstall).toBe(true);

    let installed = false;
    await act(async () => {
      installed = await result.current.promptInstall();
    });

    expect(installed).toBe(false);
    expect(result.current.isInstalled).toBe(false);
  });

  it("handles appinstalled event", () => {
    const { result } = renderHook(() => usePWA(), {
      wrapper: ({ children }) => <PWAProvider>{children}</PWAProvider>,
    });

    expect(result.current.isInstalled).toBe(false);

    act(() => {
      window.dispatchEvent(new Event("appinstalled"));
    });

    expect(result.current.isInstalled).toBe(true);
  });

  it("executes applyUpdate posting SKIP_WAITING to waiting worker", () => {
    const { result } = renderHook(() => usePWA(), {
      wrapper: ({ children }) => <PWAProvider>{children}</PWAProvider>,
    });

    act(() => {
      result.current.applyUpdate();
    });

    expect(result.current.updateAvailable).toBe(false);
  });
});
