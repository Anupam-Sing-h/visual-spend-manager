import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CumulativeLine,
  CUMULATIVE_CONSTANTS,
} from "./CumulativeLine";
import { formatChartDayLabel } from "./chartDate";
import type { CumulativePoint } from "@/utils/reportAggregates";

/**
 * S05-T06 — CumulativeLine vs budget ceiling + scrubber.
 */

const { WIDTH, HEIGHT } = CUMULATIVE_CONSTANTS;

function makeSeries(entries: Array<[string, number]>): CumulativePoint[] {
  return entries.map(([isoDate, cumulativeCents]) => ({ isoDate, cumulativeCents }));
}

function parsePoints(attr: string): Array<[number, number]> {
  return attr
    .trim()
    .split(/\s+/)
    .map((pair) => pair.split(",").map(Number) as [number, number]);
}

describe("CumulativeLine polyline vertices (S05-T06)", () => {
  it("vertices equal cumulative sums exactly (incl. zero-spend days)", () => {
    const series = makeSeries([
      ["2026-08-01", 100],
      ["2026-08-02", 100], // zero day — flat segment
      ["2026-08-03", 300],
      ["2026-08-04", 300],
    ]);
    const cap = 400;
    render(
      <CumulativeLine
        series={series}
        capCents={cap}
        ariaLabel="cumulative"
        currency="USD"
      />
    );

    const polyline = screen.getByTestId("cumulative-line-polyline");
    const pts = parsePoints(polyline.getAttribute("points")!);
    expect(pts).toHaveLength(4);

    const maxScale = Math.max(300, cap, 1);
    series.forEach((p, i) => {
      const expectedX = (i / (series.length - 1)) * WIDTH;
      const expectedY = HEIGHT - (p.cumulativeCents / maxScale) * HEIGHT;
      expect(pts[i]![0]).toBeCloseTo(expectedX, 6);
      expect(pts[i]![1]).toBeCloseTo(expectedY, 6);
    });
  });
});

describe("CumulativeLine ceiling + projected marker (S05-T06)", () => {
  it("ceiling dashed line at cap; projected marker rendered when flag enabled", () => {
    const series = makeSeries([
      ["2026-08-01", 50],
      ["2026-08-02", 100],
    ]);
    const { rerender } = render(
      <CumulativeLine
        series={series}
        capCents={200}
        ariaLabel="cumulative"
        currency="USD"
      />
    );
    const ceiling = screen.getByTestId("cumulative-line-ceiling");
    expect(ceiling.getAttribute("stroke-dasharray")).toBe("4 4");
    expect(screen.queryByTestId("cumulative-line-projected-marker")).not.toBeInTheDocument();

    rerender(
      <CumulativeLine
        series={series}
        capCents={200}
        showProjection
        projectedCents={250}
        ariaLabel="cumulative"
        currency="USD"
      />
    );
    expect(screen.getByTestId("cumulative-line-projected-marker")).toBeInTheDocument();
  });

  it("no ceiling when cap is null", () => {
    const series = makeSeries([["2026-08-01", 100]]);
    render(
      <CumulativeLine series={series} ariaLabel="cumulative" currency="USD" />
    );
    expect(screen.queryByTestId("cumulative-line-ceiling")).not.toBeInTheDocument();
  });
});

describe("CumulativeLine scrubber (S05-T06)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function stubOverlayRect(overlay: SVGRectElement) {
    overlay.getBoundingClientRect = () =>
      ({
        left: 0,
        width: WIDTH,
        top: 0,
        height: HEIGHT,
        right: WIDTH,
        bottom: HEIGHT,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
  }

  it("snaps to nearest day and tooltip shows humanized date + running total without raw ISO strings", () => {
    const series = makeSeries([
      ["2026-08-01", 100],
      ["2026-08-02", 250],
      ["2026-08-03", 250],
      ["2026-08-04", 400],
    ]);
    render(
      <CumulativeLine
        series={series}
        capCents={500}
        ariaLabel="cumulative"
        currency="USD"
      />
    );

    const overlay = screen.getByTestId("cumulative-line-scrub-overlay") as unknown as SVGRectElement;
    stubOverlayRect(overlay);

    // Pointer down near the second day (x ≈ 100 of 300 width → index 1).
    fireEvent.pointerDown(overlay, { clientX: 105, pointerId: 1 });
    let tooltip = screen.getByTestId("cumulative-line-scrub-tooltip");
    expect(tooltip.textContent).toBe(`${formatChartDayLabel("2026-08-02")} · $2.50`);
    expect(tooltip.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);

    // Mid-month flat day retains the running cumulative total.
    fireEvent.pointerMove(overlay, { clientX: 200, pointerId: 1 });
    tooltip = screen.getByTestId("cumulative-line-scrub-tooltip");
    expect(tooltip.textContent).toBe(`${formatChartDayLabel("2026-08-03")} · $2.50`);

    // Drag to the last day.
    fireEvent.pointerMove(overlay, { clientX: 290, pointerId: 1 });
    tooltip = screen.getByTestId("cumulative-line-scrub-tooltip");
    expect(tooltip.textContent).toBe(`${formatChartDayLabel("2026-08-04")} · $4.00`);
    expect(tooltip.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);

    fireEvent.pointerUp(overlay, { pointerId: 1 });
  });

  it("shows friendly No spend text on zero-cumulative days and supports keyboard scrubbing", () => {
    const series = makeSeries([
      ["2026-08-01", 0],
      ["2026-08-02", 0],
      ["2026-08-03", 250],
    ]);
    render(
      <CumulativeLine
        series={series}
        capCents={500}
        ariaLabel="cumulative"
        currency="USD"
      />
    );

    const svg = screen.getByTestId("cumulative-line");
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    let tooltip = screen.getByTestId("cumulative-line-scrub-tooltip");
    expect(tooltip.textContent).toBe(`${formatChartDayLabel("2026-08-01")} · No spend`);
    expect(tooltip.textContent).not.toContain("$0.00");

    fireEvent.keyDown(svg, { key: "ArrowRight" });
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    tooltip = screen.getByTestId("cumulative-line-scrub-tooltip");
    expect(tooltip.textContent).toBe(`${formatChartDayLabel("2026-08-03")} · $2.50`);

    fireEvent.keyDown(svg, { key: "Escape" });
    expect(screen.queryByTestId("cumulative-line-scrub-tooltip")).not.toBeInTheDocument();
  });

  it("cancels a pending dismiss timer when scrubbing resumes", () => {
    vi.useFakeTimers();
    const series = makeSeries([
      ["2026-08-01", 100],
      ["2026-08-02", 200],
    ]);
    render(
      <CumulativeLine
        series={series}
        capCents={500}
        ariaLabel="cumulative"
        currency="USD"
      />
    );

    const overlay = screen.getByTestId("cumulative-line-scrub-overlay") as unknown as SVGRectElement;
    stubOverlayRect(overlay);

    fireEvent.pointerDown(overlay, { clientX: 0, pointerId: 1 });
    fireEvent.pointerUp(overlay, { pointerId: 1 });

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    // Start a new scrub before the first 2s timer expires.
    fireEvent.pointerDown(overlay, { clientX: 295, pointerId: 2 });
    fireEvent.pointerUp(overlay, { pointerId: 2 });

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.getByTestId("cumulative-line-scrub-tooltip")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.queryByTestId("cumulative-line-scrub-tooltip")).not.toBeInTheDocument();
  });

  it("cancels a pending pointer dismiss timer when keyboard scrubbing or pointerLeave happens", () => {
    vi.useFakeTimers();
    const series = makeSeries([
      ["2026-08-01", 100],
      ["2026-08-02", 200],
    ]);
    render(
      <CumulativeLine
        series={series}
        capCents={500}
        ariaLabel="cumulative"
        currency="USD"
      />
    );

    const overlay = screen.getByTestId("cumulative-line-scrub-overlay") as unknown as SVGRectElement;
    stubOverlayRect(overlay);
    const svg = screen.getByTestId("cumulative-line");

    fireEvent.pointerDown(overlay, { clientX: 0, pointerId: 1 });
    fireEvent.pointerUp(overlay, { pointerId: 1 });

    act(() => {
      vi.advanceTimersByTime(1200);
    });
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(screen.getByTestId("cumulative-line-scrub-tooltip").textContent).toBe(
      `${formatChartDayLabel("2026-08-02")} · $2.00`
    );

    fireEvent.pointerLeave(overlay);
    expect(screen.queryByTestId("cumulative-line-scrub-tooltip")).not.toBeInTheDocument();
  });

  it("overlay has touch-action none so scrubbing does not scroll the page", () => {
    const series = makeSeries([["2026-08-01", 100]]);
    render(
      <CumulativeLine series={series} ariaLabel="cumulative" currency="USD" />
    );
    const overlay = screen.getByTestId("cumulative-line-scrub-overlay");
    expect(overlay.style.touchAction).toBe("none");
  });
});
