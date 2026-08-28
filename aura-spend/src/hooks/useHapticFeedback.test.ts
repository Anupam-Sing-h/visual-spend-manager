import { renderHook, act } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { useHapticFeedback } from "./useHapticFeedback";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import * as liveModule from "@/services/storage/live";
import type { AppSettingsRecord } from "@/types/models";

describe("useHapticFeedback — Device Degradation & Tactile Matrix (S07-T09 · Audit #6)", () => {
  const originalVibrate = navigator.vibrate;

  beforeEach(async () => {
    vi.clearAllMocks();
    await resetDatabaseForTests();
  });

  afterEach(() => {
    if (originalVibrate) {
      navigator.vibrate = originalVibrate;
    } else {
      // @ts-expect-error cleanup
      delete navigator.vibrate;
    }
  });

  describe("Tier 1: Hardware-Supported Devices (Android Chromium)", () => {
    beforeEach(() => {
      navigator.vibrate = vi.fn().mockReturnValue(true);
      vi.spyOn(liveModule, "useLiveSettings").mockReturnValue({
        id: "app-settings",
        hapticFeedbackEnabled: true,
      } as unknown as AppSettingsRecord);
    });

    it("reports vibrationSupported: true when navigator.vibrate exists", () => {
      const { result } = renderHook(() => useHapticFeedback());
      expect(result.current.vibrationSupported).toBe(true);
      expect(result.current.enabled).toBe(true);
    });

    it("triggers light 8ms vibration pattern on tap()", () => {
      const { result } = renderHook(() => useHapticFeedback());
      act(() => {
        result.current.tap();
      });
      expect(navigator.vibrate).toHaveBeenCalledWith(8);
    });

    it("triggers 16ms confirmation pattern on commit()", () => {
      const { result } = renderHook(() => useHapticFeedback());
      act(() => {
        result.current.commit();
      });
      expect(navigator.vibrate).toHaveBeenCalledWith(16);
    });

    it("triggers [10, 30] pattern on error()", () => {
      const { result } = renderHook(() => useHapticFeedback());
      act(() => {
        result.current.error();
      });
      expect(navigator.vibrate).toHaveBeenCalledWith([10, 30]);
    });
  });

  describe("Tier 2 & 3: Unsupported Hardware (iOS Safari & Desktop Browsers)", () => {
    beforeEach(() => {
      // @ts-expect-error simulate iOS Safari / Desktop environment without navigator.vibrate
      delete navigator.vibrate;
      vi.spyOn(liveModule, "useLiveSettings").mockReturnValue({
        id: "app-settings",
        hapticFeedbackEnabled: true,
      } as unknown as AppSettingsRecord);
    });

    it("gracefully sets vibrationSupported: false and safely no-ops without throwing", () => {
      const { result } = renderHook(() => useHapticFeedback());
      expect(result.current.vibrationSupported).toBe(false);

      expect(() => {
        act(() => {
          result.current.tap();
          result.current.commit();
          result.current.error();
        });
      }).not.toThrow();
    });
  });

  describe("User Preference Switch (Disabled in Settings)", () => {
    beforeEach(() => {
      navigator.vibrate = vi.fn().mockReturnValue(true);
      vi.spyOn(liveModule, "useLiveSettings").mockReturnValue({
        id: "app-settings",
        hapticFeedbackEnabled: false,
      } as unknown as AppSettingsRecord);
    });

    it("suppresses all vibration calls when hapticFeedbackEnabled is false", () => {
      const { result } = renderHook(() => useHapticFeedback());
      expect(result.current.enabled).toBe(false);

      act(() => {
        result.current.tap();
        result.current.commit();
        result.current.error();
      });

      expect(navigator.vibrate).not.toHaveBeenCalled();
    });
  });
});
