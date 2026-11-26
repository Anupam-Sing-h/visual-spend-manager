import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PeakDaysList } from "./PeakDaysList";

/**
 * P2-05 — peak-day rows mount with a fade and a 30 ms stagger capped
 * at 8. Selection and tabular figures are untouched.
 */

describe("PeakDaysList motion (P2-05)", () => {
  it("rows carry the fade class with capped stagger delays", () => {
    const days = Array.from({ length: 5 }, (_, i) => ({
      isoDate: `2026-08-0${i + 1}`,
      cents: 1000 * (5 - i),
    }));
    render(
      <PeakDaysList
        days={days}
        activeDate={null}
        onSelect={() => undefined}
        currency="USD"
      />
    );

    days.forEach((day, index) => {
      const row = screen.getByTestId(`peak-days-row-${day.isoDate}`);
      const item = row.closest("li") as HTMLElement;
      expect(item.className).toContain("chart-fade-in");
      expect(item.style.animationDelay).toBe(
        `${Math.min(index, 7) * 30}ms`
      );
    });
  });
});

describe("PeakDaysList semantics (#42)", () => {
  const days = [
    { isoDate: "2026-08-10", cents: 4200 },
    { isoDate: "2026-08-11", cents: 3100 },
  ];

  it("announces the row toggle with aria-pressed, never aria-current", () => {
    render(
      <PeakDaysList
        days={days}
        activeDate={days[0]!.isoDate}
        onSelect={() => undefined}
        currency="USD"
      />
    );

    const active = screen.getByTestId(`peak-days-row-${days[0]!.isoDate}`);
    expect(active).toHaveAttribute("aria-pressed", "true");
    expect(active).not.toHaveAttribute("aria-current");
    const other = screen.getByTestId(`peak-days-row-${days[1]!.isoDate}`);
    expect(other).toHaveAttribute("aria-pressed", "false");
    expect(other).not.toHaveAttribute("aria-current");
  });

  it("clicking rows toggles the highlight through onSelect", () => {
    const onSelect = vi.fn();
    render(
      <PeakDaysList
        days={days}
        activeDate={days[0]!.isoDate}
        onSelect={onSelect}
        currency="USD"
      />
    );

    // Select branch: clicking an inactive row reports its date.
    fireEvent.click(screen.getByTestId(`peak-days-row-${days[1]!.isoDate}`));
    expect(onSelect).toHaveBeenCalledWith(days[1]!.isoDate);

    // Clear branch: clicking the active row reports null.
    fireEvent.click(screen.getByTestId(`peak-days-row-${days[0]!.isoDate}`));
    expect(onSelect).toHaveBeenCalledWith(null);
  });
});
