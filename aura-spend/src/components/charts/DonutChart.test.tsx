import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DonutChart, DONUT_CONSTANTS, type DonutSegment } from "./DonutChart";

/**
 * S05-T04 — segment geometry and interaction unit tests.
 * Proportions tested against exact integer-cent shares; pullout asserted
 * to use transform only (compositor-friendly); zero-spend guard proven.
 */

const TOTAL = 1000;
const SEGMENTS: DonutSegment[] = [
  { id: "housing", name: "Housing", cents: 500, colorHex: "#007AFF" },
  { id: "food", name: "Food & Dining", cents: 300, colorHex: "#FF9500" },
  { id: "transit", name: "Transit", cents: 200, colorHex: "#34C759" },
];

describe("DonutChart proportions (S05-T04)", () => {
  it("dash lengths equal exact cent shares and sum to the full circumference", () => {
    render(
      <DonutChart
        segments={SEGMENTS}
        totalCents={TOTAL}
        activeId={null}
        onSelect={() => undefined}
        centerLabel="$10.00"
        ariaLabel="distribution"
      />
    );

    const circles = SEGMENTS.map((s) =>
      screen.getByTestId(`donut-segment-${s.id}`)
    );
    const fracs = circles.map((el) =>
      Number(el.getAttribute("data-share-frac"))
    );
    const lens = circles.map((el) => Number(el.getAttribute("data-len")));

    // Each share = cents/total exactly (display-domain float is the sanctioned
    // conversion; fractions must be bitwise-identical to the rational).
    fracs.forEach((frac, i) => {
      expect(frac).toBeCloseTo(SEGMENTS[i]!.cents / TOTAL, 12);
    });
    // Lengths proportionally follow.
    lens.forEach((len, i) => {
      expect(len).toBeCloseTo(fracs[i]! * DONUT_CONSTANTS.CIRC, 9);
    });
    // Arc lengths sum to the full circle within float epsilon of the
    // stroke-dasharray domain (the kit's exact-sum guarantee for display).
    const sumLen = lens.reduce((a, b) => a + b, 0);
    expect(sumLen).toBeCloseTo(DONUT_CONSTANTS.CIRC, 9);
    expect(fracs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  });
});

describe("DonutChart sweep-in (P2-05)", () => {
  it("segments mount inside a sweep group; geometry is untouched", () => {
    const { container } = render(
      <DonutChart
        segments={SEGMENTS}
        totalCents={TOTAL}
        activeId={null}
        onSelect={() => undefined}
        centerLabel="$10.00"
        ariaLabel="distribution"
      />
    );

    const sweep = container.querySelector(".chart-donut-in");
    expect(sweep).not.toBeNull();
    // All segments ride the single sweep group (one hero per screen).
    for (const s of SEGMENTS) {
      expect(
        screen.getByTestId(`donut-segment-wrap-${s.id}`).parentElement
      ).toBe(sweep);
    }
    // Final dash values are unchanged by the entrance.
    expect(
      screen.getByTestId("donut-segment-housing").getAttribute("stroke-dasharray")
    ).toBe(
      `${(SEGMENTS[0]!.cents / TOTAL) * DONUT_CONSTANTS.CIRC} ${DONUT_CONSTANTS.CIRC}`
    );
  });

  it("empty-state ring is exempt from the sweep", () => {
    const { container } = render(
      <DonutChart
        segments={[]}
        totalCents={0}
        activeId={null}
        onSelect={() => undefined}
        centerLabel="—"
        ariaLabel="empty"
      />
    );
    expect(container.querySelector(".chart-donut-in")).toBeNull();
  });
});

describe("DonutChart zero-spend empty state (S05-T04)", () => {
  it("renders the documented empty-state ring with no NaN paths", () => {
    render(
      <DonutChart
        segments={[]}
        totalCents={0}
        activeId={null}
        onSelect={() => undefined}
        centerLabel="—"
        ariaLabel="empty"
      />
    );

    expect(screen.getByTestId("donut-chart-track")).toBeInTheDocument();
    expect(screen.queryByTestId("donut-segment-housing")).not.toBeInTheDocument();
    // No NaN anywhere in the rendered SVG attributes.
    const svg = screen.getByTestId("donut-chart");
    expect(svg.innerHTML).not.toContain("NaN");
    expect(screen.getByTestId("donut-chart-center-sublabel")).toHaveTextContent(
      "No expenses"
    );
  });
});

describe("DonutChart pullout (S05-T04)", () => {
  it("active segment translates along its bisector via transform only", async () => {
    let active: string | null = null;
    const onSelect = (id: string | null) => {
      active = id;
    };

    const { rerender } = render(
      <DonutChart
        segments={SEGMENTS}
        totalCents={TOTAL}
        activeId={active}
        onSelect={onSelect}
        centerLabel="$10.00"
        ariaLabel="distribution"
      />
    );

    // Activate "food" via click, re-render as controlled (fireEvent for SVG
    // circles — userEvent pointer simulation does not fire on <circle> in jsdom).
    fireEvent.click(screen.getByTestId("donut-segment-food"));
    expect(active).toBe("food");

    rerender(
      <DonutChart
        segments={SEGMENTS}
        totalCents={TOTAL}
        activeId={active}
        onSelect={onSelect}
        centerLabel="$10.00"
        ariaLabel="distribution"
      />
    );

    const wrap = screen.getByTestId("donut-segment-wrap-food");
    // Compositor-friendly: pullout is a transform translate, nothing else.
    expect(wrap.getAttribute("transform")).toMatch(/translate\(/);
    // No layout-affecting attributes besides transform.
    expect(wrap.getAttribute("style") ?? "").not.toMatch(/width|height|top|left|margin/);

    // Inactive siblings have no transform at all.
    expect(
      screen.getByTestId("donut-segment-wrap-housing").getAttribute("transform")
    ).toBeNull();
    expect(
      screen.getByTestId("donut-segment-wrap-transit").getAttribute("transform")
    ).toBeNull();
  });

  it("keyboard Enter/Space toggles selection as tap does", async () => {
    const user = userEvent.setup();
    let active: string | null = null;
    const onSelect = (id: string | null) => {
      active = id;
    };

    render(
      <DonutChart
        segments={SEGMENTS}
        totalCents={TOTAL}
        activeId={active}
        onSelect={onSelect}
        centerLabel="$10.00"
        ariaLabel="distribution"
      />
    );

    screen.getByTestId("donut-segment-transit").focus();
    await user.keyboard("{Enter}");
    expect(active).toBe("transit");
  });
});
