import { render, act, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { UpdateToast, UPDATE_TOAST_ID } from "./UpdateToast";
import * as PWAProviderModule from "@/components/providers/PWAProvider";
import { useAppStore } from "@/stores/useAppStore";
import { toast } from "@/lib/toast";

vi.mock("@/lib/toast", () => ({
  toast: {
    info: vi.fn(),
    dismiss: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("Prompt-Mode Update Flow & Loop Guard (S07-T03 · Audit #12)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAppStore.setState({ activeDrawer: null });
    sessionStorage.clear();
  });

  it("displays update toast when update is available and drawer is closed", async () => {
    const applyUpdate = vi.fn();
    vi.spyOn(PWAProviderModule, "usePWA").mockReturnValue({
      isOnline: true,
      registration: null,
      updateAvailable: true,
      applyUpdate,
      canInstall: false,
      isInstalled: false,
      promptInstall: vi.fn(),
    });

    render(<UpdateToast />);

    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith(
        "New version available",
        expect.objectContaining({
          id: UPDATE_TOAST_ID,
          duration: Infinity,
          action: expect.objectContaining({
            label: "Update",
          }),
        })
      )
    );
  });

  it("invokes applyUpdate and dismisses toast when update action is clicked", async () => {
    const applyUpdate = vi.fn();
    vi.spyOn(PWAProviderModule, "usePWA").mockReturnValue({
      isOnline: true,
      registration: null,
      updateAvailable: true,
      applyUpdate,
      canInstall: false,
      isInstalled: false,
      promptInstall: vi.fn(),
    });

    render(<UpdateToast />);

    await waitFor(() => expect(toast.info).toHaveBeenCalled());
    const callArgs = vi.mocked(toast.info).mock.calls[0];
    expect(callArgs).toBeDefined();
    const actionConfig = callArgs[1]?.action as { label: string; onClick: () => void };

    // Simulate clicking "Update"
    actionConfig.onClick();

    expect(toast.dismiss).toHaveBeenCalledWith(UPDATE_TOAST_ID);
    expect(applyUpdate).toHaveBeenCalledTimes(1);
  });

  it("suppresses toast while QuickLog drawer is actively open (interaction gate)", async () => {
    // Open QuickLog drawer
    useAppStore.setState({ activeDrawer: { name: "quick-log" } });

    vi.spyOn(PWAProviderModule, "usePWA").mockReturnValue({
      isOnline: true,
      registration: null,
      updateAvailable: true,
      applyUpdate: vi.fn(),
      canInstall: false,
      isInstalled: false,
      promptInstall: vi.fn(),
    });

    render(<UpdateToast />);

    // Flush the async toast-shim import so the negative assertion is meaningful.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    // Toast must NOT be shown while user is logging an expense
    expect(toast.info).not.toHaveBeenCalled();

    // Close drawer -> Toast should now trigger
    act(() => {
      useAppStore.setState({ activeDrawer: null });
    });

    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith(
        "New version available",
        expect.objectContaining({ id: UPDATE_TOAST_ID })
      )
    );
  });

  it("does not show toast when updateAvailable is false", () => {
    vi.spyOn(PWAProviderModule, "usePWA").mockReturnValue({
      isOnline: true,
      registration: null,
      updateAvailable: false,
      applyUpdate: vi.fn(),
      canInstall: false,
      isInstalled: false,
      promptInstall: vi.fn(),
    });

    render(<UpdateToast />);
    expect(toast.info).not.toHaveBeenCalled();
  });
});
