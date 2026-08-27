import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  CumulativeLine,
  CUMULATIVE_CONSTANTS,
} from "./CumulativeLine";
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
  it("snaps to nearest day and tooltip shows date + running total matching the series value", () => {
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
    // jsdom has no layout — stub the rect for clientX→index math.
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

    // Pointer down near the second day (x ≈ 100 of 300 width → index 1).
    fireEvent.pointerDown(overlay, { clientX: 105, pointerId: 1 });
    let tooltip = screen.getByTestId("cumulative-line-scrub-tooltip");
    expect(tooltip.textContent).toContain("2026-08-02");
    expect(tooltip.textContent).toContain("$2.50");

    // Drag to the last day.
    fireEvent.pointerMove(overlay, { clientX: 290, pointerId: 1 });
    tooltip = screen.getByTestId("cumulative-line-scrub-tooltip");
    expect(tooltip.textContent).toContain("2026-08-04");
    expect(tooltip.textContent).toContain("$4.00");

    fireEvent.pointerUp(overlay, { pointerId: 1 });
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
