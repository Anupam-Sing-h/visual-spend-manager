import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderHook } from "@testing-library/react";
import { act, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NumpadKeypad } from "./NumpadKeypad";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";

/**
 * S03-T07 verification #3: capability-detect ladder with mocked navigators.
 * iOS-like env ⇒ vibrate NEVER called (springs still apply — Tier 2 lives
 * in component classes); Android ⇒ patterns fire; master toggle kills all.
 */

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
});

function Harness({
  initialDisplay = "0",
  onDisplayChange,
}: {
  initialDisplay?: string;
  onDisplayChange?: (d: string) => void;
}) {
  const [display, setDisplay] = useState(initialDisplay);
  return (
    <NumpadKeypad
      display={display}
      onDisplayChange={(next) => {
        setDisplay(next);
        onDisplayChange?.(next);
      }}
    />
  );
}

describe("useHapticFeedback — degradation ladder", () => {
  it("Android-like env: tap/commit/error fire the exact TECH §13 patterns", async () => {
    const vibrate = vi.fn().mockReturnValue(true);
    vi.stubGlobal("navigator", { ...navigator, vibrate });

    try {
      const { result } = renderHook(() => useHapticFeedback());
      expect(result.current.vibrationSupported).toBe(true);
      expect(result.current.enabled).toBe(true);

      await act(async () => {
        result.current.tap();
        result.current.commit();
        result.current.error();
      });
      expect(vibrate).toHaveBeenNthCalledWith(1, 8);
      expect(vibrate).toHaveBeenNthCalledWith(2, 16);
      expect(vibrate).toHaveBeenNthCalledWith(3, [10, 30]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("iOS-like env (no navigator.vibrate): calls are silent no-ops", async () => {
    // jsdom's navigator has no vibrate at all — the iOS-like baseline.
    const { result } = renderHook(() => useHapticFeedback());
    expect(result.current.vibrationSupported).toBe(false);
    expect(() => {
      result.current.tap();
      result.current.commit();
      result.current.error();
    }).not.toThrow();
  });

  it("master toggle OFF gates every tier simultaneously (FR-SET-05)", async () => {
    const vibrate = vi.fn().mockReturnValue(true);
    vi.stubGlobal("navigator", { ...navigator, vibrate });

    try {
      await act(async () => {
        await repo.getSettings(); // seed defaults
        await repo.updateSettings({ hapticFeedbackEnabled: false });
      });

      const { result } = renderHook(() => useHapticFeedback());
      await waitFor(() => expect(result.current.enabled).toBe(false));

      await act(async () => {
        result.current.tap();
        result.current.commit();
        result.current.error();
      });
      expect(vibrate).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("audio tier is gated default-OFF (Tier 3 ships behind the opt-in)", () => {
    // Tier 3 EXISTS in the hook module but fires ONLY behind the
    // audioTickEnabled opt-in (default false) AND the haptics master —
    // a bare, ungated oscillator must never reach CI (P2-10).
    const source = readFileSync(
      join(import.meta.dirname, "..", "..", "hooks", "useHapticFeedback.ts"),
      "utf8"
    );
    expect(source).toMatch(/AudioContext/);
    expect(source).toMatch(/audioTickEnabled \?\? false/);
  });
});

describe("NumpadKeypad (S03-T07)", () => {
  it("renders all 12 keys at ≥48pt height", () => {
    render(<Harness />);
    for (const key of ["1", "5", "9", "0", ".", "backspace"]) {
      expect(screen.getByTestId(`key-${key}`)).toBeInTheDocument();
    }
    for (const el of screen.getAllByRole("button")) {
      expect(el.className).toContain("h-16"); // 64px ≥ 48pt
    }
  });

  it("digits render in medium weight (P1-10)", () => {
    render(<Harness />);
    expect(screen.getByTestId("key-5").className).toContain("font-medium");
  });

  it("rejected presses notify onInvalidKey for the shake (P1-10)", async () => {
    const user = userEvent.setup();
    const onInvalidKey = vi.fn();
    render(
      <NumpadKeypad
        display="123456789"
        onDisplayChange={() => undefined}
        onInvalidKey={onInvalidKey}
      />
    );
    await user.click(screen.getByTestId("key-1"));
    expect(onInvalidKey).toHaveBeenCalledTimes(1);
  });

  it("typing 450 mutates the display through the machine", async () => {
    const seen: string[] = [];
    const user = userEvent.setup();
    render(<Harness onDisplayChange={(d) => seen.push(d)} />);

    await user.click(screen.getByTestId("key-4"));
    await user.click(screen.getByTestId("key-5"));
    await user.click(screen.getByTestId("key-0"));

    expect(seen).toEqual(["4", "45", "450"]);
  });

  it("constraint violations fire error feedback and leave state intact", async () => {
    const vibrate = vi.fn().mockReturnValue(true);
    vi.stubGlobal("navigator", { ...navigator, vibrate });
    try {
      const seen: string[] = [];
      const user = userEvent.setup();
      render(
        <Harness initialDisplay="0.55" onDisplayChange={(d) => seen.push(d)} />
      );
      await user.click(screen.getByTestId("key-7"));
      // Display unchanged; one error pattern fired ([10,30]).
      expect(seen).toEqual([]);
      expect(vibrate).toHaveBeenCalledWith([10, 30]);
      expect(vibrate).not.toHaveBeenCalledWith(8);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("backspace bottoms out at '0' without negative states", async () => {
    const seen: string[] = [];
    const user = userEvent.setup();
    render(
      <Harness initialDisplay="42" onDisplayChange={(d) => seen.push(d)} />
    );
    await user.click(screen.getByTestId("key-backspace"));
    await user.click(screen.getByTestId("key-backspace"));
    expect(seen).toEqual(["4", "0"]);
  });
});
