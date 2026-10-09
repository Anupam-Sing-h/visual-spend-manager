import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRollingNumber } from "./useRollingNumber";

function Probe({ target }: { target: number }) {
  const display = useRollingNumber(target);
  return <span data-testid="probe">{display}</span>;
}

/** Premium UX P1-05 (§7.2): rAF integer-cent interpolation, 320 ms. */
describe("useRollingNumber", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("mounts exact with no entrance animation", () => {
    render(<Probe target={14250} />);
    expect(screen.getByTestId("probe").textContent).toBe("14250");
  });

  it("interpolates in integers and lands exactly on the target", () => {
    const { rerender } = render(<Probe target={0} />);
    rerender(<Probe target={1000} />);

    const seen: number[] = [];
    // Step through the 320 ms window in ~40 ms frames.
    for (let i = 0; i < 10; i++) {
      act(() => {
        vi.advanceTimersByTime(40);
      });
      seen.push(Number(screen.getByTestId("probe").textContent));
    }
    // Every intermediate value is an integer …
    expect(seen.every(Number.isInteger)).toBe(true);
    // … the sequence moves monotonically towards the target …
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]!);
    }
    // … and the final value is exact.
    expect(seen[seen.length - 1]).toBe(1000);
    expect(screen.getByTestId("probe").textContent).toBe("1000");
  });

  it("retargeting mid-flight restarts from the current display", () => {
    const { rerender } = render(<Probe target={0} />);
    rerender(<Probe target={1000} />);
    act(() => {
      vi.advanceTimersByTime(160);
    });
    const mid = Number(screen.getByTestId("probe").textContent);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1000);
    rerender(<Probe target={2000} />);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByTestId("probe").textContent).toBe("2000");
  });
});
