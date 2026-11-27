import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { formatCents } from "@/utils/money";
import { DailyBarChart, type DailyBarPoint } from "./DailyBarChart";

/**
 * P2-05 — SVG bars mount from 0 (scaleY around their own base) with a
 * 30 ms stagger capped at 8. Geometry, hit areas and the tooltip path
 * are untouched.
 */

const POINTS: DailyBarPoint[] = Array.from({ length: 7 }, (_, i) => ({
  dayLabel: "M",
  dateLabel: `Aug ${i + 1}`,
  isoDate: `2026-08-0${i + 1}`,
  cents: 1000 * (i + 1),
}));

describe("DailyBarChart motion (P2-05)", () => {
  it("bars carry the svg entrance class with capped stagger delays", () => {
    const { container } = render(
      <DailyBarChart points={POINTS} avgCents={4000} />
    );

    for (let i = 0; i < 7; i++) {
      const group = screen.getByTestId(`daily-bar-chart-bar-${i}`);
      const bar = group.querySelector("rect:nth-of-type(2)") as HTMLElement;
      expect(bar.getAttribute("class") ?? "").toContain("chart-svg-bar");
      expect(bar.style.animationDelay).toBe(`${Math.min(i, 7) * 30}ms`);
    }
    expect(container.querySelectorAll(".chart-svg-bar")).toHaveLength(7);
  });
});

describe("DailyBarChart text equivalent (#42 follow-up 5)", () => {
  it("reads every day and amount in the img label, the sr-only note and the table caption", () => {
    const { container } = render(
      <DailyBarChart points={POINTS} avgCents={4000} />
    );

    const svg = container.querySelector("svg[role='img']") as SVGSVGElement;
    const label = svg.getAttribute("aria-label") ?? "";
    expect(label).toContain("Daily spending for the last 7 days");
    for (const point of POINTS) {
      const entry = `${point.dateLabel} ${formatCents(point.cents, "USD")}`;
      expect(label, `img label carries ${entry}`).toContain(entry);
    }

    // The sr-only note and the data-table caption carry the same complete
    // text, so the equivalent follows the chart in every reading mode.
    const summary = screen.getByTestId("daily-bar-chart-a11y-summary");
    expect(summary.textContent).toBe(label);
    const caption = container.querySelector(
      "[data-testid='daily-bar-chart-a11y-table'] caption"
    );
    expect(caption?.textContent).toBe(label);
  });

  it("falls back to calm copy when there are no points", () => {
    render(<DailyBarChart points={[]} avgCents={0} />);
    const summary = screen.getByTestId("daily-bar-chart-a11y-summary");
    expect(summary.textContent).toContain("No daily amounts");
  });
});
