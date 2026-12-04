import { renderHook, act } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { useHapticFeedback } from "./useHapticFeedback";
import { useChromeSettingsStore } from "@/stores/useChromeSettingsStore";

describe("useHapticFeedback — Device Degradation & Tactile Matrix (S07-T09 · Audit #6)", () => {
  const originalVibrate = navigator.vibrate;

  beforeEach(() => {
    vi.clearAllMocks();
    useChromeSettingsStore.getState().reset();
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
      useChromeSettingsStore.setState({
        hydrated: true,
        hapticFeedbackEnabled: true,
        audioTickEnabled: undefined,
        privacyShieldEnabled: false,
      });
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
      useChromeSettingsStore.setState({
        hydrated: true,
        hapticFeedbackEnabled: true,
        audioTickEnabled: undefined,
        privacyShieldEnabled: false,
      });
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
      useChromeSettingsStore.setState({
        hydrated: true,
        hapticFeedbackEnabled: false,
        audioTickEnabled: undefined,
        privacyShieldEnabled: false,
      });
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

describe("useHapticFeedback — Tier 3 audio tick (P2-10)", () => {
  // ONE shared stub context for the whole describe: the hook caches its
  // context in a module singleton, so every test must talk to the same
  // object (mute/unmute by flipping `state` on it). The global is
  // (re)installed inside each test body — after every hook — so no hook
  // ordering can come between the stub and its use; call history is reset
  // per test with individual mockClears (never a blanket clear).
  let ctx: {
    createOscillator: ReturnType<typeof vi.fn>;
    createGain: ReturnType<typeof vi.fn>;
    destination: object;
    currentTime: number;
    state: string;
    resume: ReturnType<typeof vi.fn>;
  } | undefined;
  let osc: {
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    frequency: { value: number };
    type: string;
  };
  let gainNode: {
    connect: ReturnType<typeof vi.fn>;
    gain: {
      setValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    };
  };

  function installAudioStub(): void {
    osc = {
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      frequency: { value: 0 },
      type: "",
    };
    gainNode = {
      connect: vi.fn(),
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
    };
    // First install wins the module singleton; later installs only refresh
    // the constructor — all of them return this same object.
    if (ctx === undefined) {
      ctx = {
        createOscillator: vi.fn(() => osc),
        createGain: vi.fn(() => gainNode),
        destination: {},
        currentTime: 0,
        state: "running",
        resume: vi.fn().mockResolvedValue(undefined),
      };
    }
    vi.stubGlobal(
      "AudioContext",
      // NOTE: implementation must be `function`, not an arrow — the hook
      // constructs it with `new`, and arrows are not constructible.
      vi.fn(function () {
        return ctx;
      }) as unknown as typeof AudioContext
    );
    ctx!.state = "running";
    ctx!.createOscillator.mockClear();
    ctx!.createGain.mockClear();
    ctx!.resume.mockClear();
    osc.start.mockClear();
    osc.stop.mockClear();
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mockSettings(flags: { hapticFeedbackEnabled: boolean; audioTickEnabled?: boolean }) {
    useChromeSettingsStore.setState({
      hydrated: true,
      hapticFeedbackEnabled: flags.hapticFeedbackEnabled,
      audioTickEnabled: flags.audioTickEnabled,
      privacyShieldEnabled: false,
    });
  }

  it("tap fires a ≤30ms blip in the tap voice when enabled", () => {
    installAudioStub();
    navigator.vibrate = vi.fn().mockReturnValue(true);
    mockSettings({ hapticFeedbackEnabled: true, audioTickEnabled: true });
    const { result } = renderHook(() => useHapticFeedback());

    act(() => {
      result.current.tap();
    });

    expect(ctx!.createOscillator).toHaveBeenCalled();
    expect(osc.frequency.value).toBe(660);
    expect(osc.start).toHaveBeenCalled();
    const stopAt = (osc.stop.mock.calls[0]?.[0] ?? 0) as number;
    expect(stopAt).toBeLessThanOrEqual(0.04);
  });

  it("commit and error use their own voices", () => {
    installAudioStub();
    navigator.vibrate = vi.fn().mockReturnValue(true);
    mockSettings({ hapticFeedbackEnabled: true, audioTickEnabled: true });
    const { result } = renderHook(() => useHapticFeedback());

    act(() => {
      result.current.commit();
    });
    expect(osc.frequency.value).toBe(880);

    act(() => {
      result.current.error();
    });
    expect(osc.frequency.value).toBe(220);
  });

  it("stays silent when the flag is absent (legacy rows default OFF)", () => {
    installAudioStub();
    navigator.vibrate = vi.fn().mockReturnValue(true);
    mockSettings({ hapticFeedbackEnabled: true });
    const { result } = renderHook(() => useHapticFeedback());

    act(() => {
      result.current.tap();
    });

    expect(ctx!.createOscillator).not.toHaveBeenCalled();
    // Tier 1 is unaffected by the Tier-3 default.
    expect(navigator.vibrate).toHaveBeenCalledWith(8);
  });

  it("stays silent when the master is OFF even with the flag ON", () => {
    installAudioStub();
    navigator.vibrate = vi.fn().mockReturnValue(true);
    mockSettings({ hapticFeedbackEnabled: false, audioTickEnabled: true });
    const { result } = renderHook(() => useHapticFeedback());

    act(() => {
      result.current.tap();
    });

    expect(ctx!.createOscillator).not.toHaveBeenCalled();
    expect(navigator.vibrate).not.toHaveBeenCalled();
  });

  it("fires on iOS-like devices with no vibrate API when enabled", () => {
    installAudioStub();
    // @ts-expect-error simulate iOS Safari without navigator.vibrate
    delete navigator.vibrate;
    mockSettings({ hapticFeedbackEnabled: true, audioTickEnabled: true });
    const { result } = renderHook(() => useHapticFeedback());

    expect(() => {
      act(() => {
        result.current.commit();
      });
    }).not.toThrow();
    expect(osc.start).toHaveBeenCalled();
  });

  it("suspended context resumes without throwing and skips the blip", () => {
    installAudioStub();
    navigator.vibrate = vi.fn().mockReturnValue(true);
    mockSettings({ hapticFeedbackEnabled: true, audioTickEnabled: true });
    ctx!.state = "suspended";
    const { result } = renderHook(() => useHapticFeedback());

    expect(() => {
      act(() => {
        result.current.tap();
      });
    }).not.toThrow();
    expect(ctx!.resume).toHaveBeenCalled();
    expect(osc.start).not.toHaveBeenCalled();
  });

  it("previewAudioTick plays a confirmation tick immediately even before audioTickEnabled re-renders", async () => {
    installAudioStub();
    mockSettings({ hapticFeedbackEnabled: true, audioTickEnabled: false });
    const { result } = renderHook(() => useHapticFeedback());

    act(() => {
      result.current.tap();
    });
    expect(osc.start).not.toHaveBeenCalled();

    act(() => {
      result.current.previewAudioTick();
    });
    expect(osc.start).toHaveBeenCalledTimes(1);
    expect(osc.frequency.value).toBe(880);

    osc.start.mockClear();
    ctx!.state = "suspended";
    act(() => {
      result.current.previewAudioTick();
    });
    expect(ctx!.resume).toHaveBeenCalled();
    await vi.waitFor(() => expect(osc.start).toHaveBeenCalledTimes(1));

    osc.start.mockClear();
    mockSettings({ hapticFeedbackEnabled: false, audioTickEnabled: true });
    const { result: muted } = renderHook(() => useHapticFeedback());
    act(() => {
      muted.current.previewAudioTick();
    });
    expect(osc.start).not.toHaveBeenCalled();
  });
});
