import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { formatCents } from "@/utils/money";
import { formatChartDayLabel } from "./chartDate";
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

describe("DailyBarChart tooltips (issue #17)", () => {
  const MIXED_POINTS: DailyBarPoint[] = [
    { dayLabel: "M", dateLabel: "Oct 12", isoDate: "2026-10-12", cents: 2500 },
    { dayLabel: "T", dateLabel: "Oct 13", isoDate: "2026-10-13", cents: 0 },
    { dayLabel: "W", dateLabel: "Oct 14", isoDate: "2026-10-14", cents: 1250 },
  ];

  function stubContainerRect(container: HTMLElement) {
    container.getBoundingClientRect = () =>
      ({
        left: 0,
        width: 320,
        top: 0,
        height: 140,
        right: 320,
        bottom: 140,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
  }

  it("shows humanized date and No spend on zero-cent bars without raw ISO strings", () => {
    render(<DailyBarChart points={MIXED_POINTS} avgCents={1250} currency="USD" />);

    fireEvent.click(screen.getByTestId("daily-bar-chart-bar-1"));
    const tooltip = screen.getByTestId("daily-bar-chart-bar-tooltip");
    expect(tooltip.textContent).toBe(`${formatChartDayLabel("2026-10-13")} · No spend`);
    expect(tooltip.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(tooltip.textContent).not.toContain("$0.00");

    // Re-tapping the same bar dismisses the tooltip.
    fireEvent.click(screen.getByTestId("daily-bar-chart-bar-1"));
    expect(screen.queryByTestId("daily-bar-chart-bar-tooltip")).not.toBeInTheDocument();
  });

  it("keeps the tooltip open across a real pointerDown -> pointerUp -> microtask flush -> click tap and toggles off on second tap", async () => {
    render(<DailyBarChart points={MIXED_POINTS} avgCents={1250} currency="USD" />);
    const container = screen.getByTestId("daily-bar-chart");
    stubContainerRect(container);
    const firstBar = screen.getByTestId("daily-bar-chart-bar-0");

    // First bar center X is near 88px in the 320px chart.
    fireEvent.pointerDown(firstBar, { clientX: 88, pointerId: 1 });
    fireEvent.pointerUp(firstBar, { clientX: 88, pointerId: 1 });
    await Promise.resolve();
    fireEvent.click(firstBar);

    const tooltip = screen.getByTestId("daily-bar-chart-bar-tooltip");
    expect(tooltip.textContent).toBe(`${formatChartDayLabel("2026-10-12")} · $25.00`);
    expect(tooltip.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);

    // Second tap on the same bar closes the tooltip even after microtask checkpoint.
    fireEvent.pointerDown(firstBar, { clientX: 88, pointerId: 2 });
    fireEvent.pointerUp(firstBar, { clientX: 88, pointerId: 2 });
    await Promise.resolve();
    fireEvent.click(firstBar);
    expect(screen.queryByTestId("daily-bar-chart-bar-tooltip")).not.toBeInTheDocument();
  });

  it("updates tooltip while scrubbing horizontally across bars, keeps selection when dragging back, and handles pointerCancel", () => {
    render(<DailyBarChart points={MIXED_POINTS} avgCents={1250} currency="USD" />);
    const container = screen.getByTestId("daily-bar-chart");
    stubContainerRect(container);

    fireEvent.pointerDown(container, { clientX: 88, pointerId: 1 });
    expect(screen.getByTestId("daily-bar-chart-bar-tooltip").textContent).toBe(
      `${formatChartDayLabel("2026-10-12")} · $25.00`
    );

    fireEvent.pointerMove(container, { clientX: 160, pointerId: 1 });
    expect(screen.getByTestId("daily-bar-chart-bar-tooltip").textContent).toBe(
      `${formatChartDayLabel("2026-10-13")} · No spend`
    );

    // Dragging back onto the starting bar does not treat pointerUp as a toggle-off tap.
    fireEvent.pointerMove(container, { clientX: 88, pointerId: 1 });
    fireEvent.pointerUp(container, { clientX: 88, pointerId: 1 });
    expect(screen.getByTestId("daily-bar-chart-bar-tooltip").textContent).toBe(
      `${formatChartDayLabel("2026-10-12")} · $25.00`
    );

    fireEvent.pointerCancel(container);
    expect(screen.getByTestId("daily-bar-chart-bar-tooltip")).toBeInTheDocument();
  });

  it("clears the active tooltip when the displayed week changes", () => {
    const nextWeek: DailyBarPoint[] = [
      { dayLabel: "M", dateLabel: "Oct 19", isoDate: "2026-10-19", cents: 500 },
      { dayLabel: "T", dateLabel: "Oct 20", isoDate: "2026-10-20", cents: 0 },
    ];
    const { rerender } = render(
      <DailyBarChart points={MIXED_POINTS} avgCents={1250} currency="USD" />
    );

    fireEvent.click(screen.getByTestId("daily-bar-chart-bar-0"));
    expect(screen.getByTestId("daily-bar-chart-bar-tooltip")).toBeInTheDocument();

    rerender(<DailyBarChart points={nextWeek} avgCents={250} currency="USD" />);
    expect(screen.queryByTestId("daily-bar-chart-bar-tooltip")).not.toBeInTheDocument();
  });
});
