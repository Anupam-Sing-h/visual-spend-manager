import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
