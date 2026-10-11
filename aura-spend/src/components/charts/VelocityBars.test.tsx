import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { VelocityBars } from "./VelocityBars";

/**
 * S05-T07 — VelocityBars unit tests.
 */

describe("VelocityBars (S05-T07)", () => {
  it("bars animate height via transform scaleY and values are tabular", () => {
    render(
      <VelocityBars
        weekdayAvgCents={8500}
        weekendAvgCents={17500}
        activeBucket={null}
        onSelect={() => undefined}
        currency="USD"
      />
    );

    const weekdayFill = screen.getByTestId("velocity-bars-fill-weekday");
    const weekendFill = screen.getByTestId("velocity-bars-fill-weekend");
    // Height is driven by transform only (compositor-friendly).
    expect(weekdayFill.style.transform).toMatch(/scaleY\(/);
    expect(weekendFill.style.transform).toMatch(/scaleY\(/);
    expect(weekdayFill.style.transformOrigin).toBe("bottom");
    // Values carry tabular class (I16).
    expect(screen.getByTestId("velocity-bars-value-weekday").className).toContain("tabular");
    expect(screen.getByTestId("velocity-bars-value-weekend").className).toContain("tabular");
  });

  it("tap bar selects its bucket (and deselects on second tap)", async () => {    const user = userEvent.setup();
    let active: string | null = null;
    const onSelect = (bucket: string | null) => {
      active = bucket;
    };
    const { rerender } = render(
      <VelocityBars
        weekdayAvgCents={5000}
        weekendAvgCents={10000}
        activeBucket={active as never}
        onSelect={onSelect as never}
        currency="USD"
      />
    );

    await user.click(screen.getByTestId("velocity-bars-bar-weekday"));
    expect(active).toBe("weekday");
    rerender(
      <VelocityBars
        weekdayAvgCents={5000}
        weekendAvgCents={10000}
        activeBucket={active as never}
        onSelect={onSelect as never}
        currency="USD"
      />
    );
    expect(screen.getByTestId("velocity-bars-bar-weekday")).toHaveAttribute("data-active", "true");

    await user.click(screen.getByTestId("velocity-bars-bar-weekday"));
    expect(active).toBeNull();
  });

  it("fills mount from 0 with a 30 ms stagger (P2-05)", () => {
    render(
      <VelocityBars
        weekdayAvgCents={5000}
        weekendAvgCents={10000}
        activeBucket={null}
        onSelect={() => undefined}
        currency="USD"
      />
    );

    const weekdayFill = screen.getByTestId("velocity-bars-fill-weekday");
    const weekendFill = screen.getByTestId("velocity-bars-fill-weekend");
    expect(weekdayFill.className).toContain("chart-fill-y");
    expect(weekendFill.className).toContain("chart-fill-y");
    expect(weekdayFill.style.animationDelay).toBe("0ms");
    expect(weekendFill.style.animationDelay).toBe("30ms");
    // Final scales are untouched by the entrance.
    expect(weekdayFill.style.transform).toMatch(/scaleY\(/);
  });
});
