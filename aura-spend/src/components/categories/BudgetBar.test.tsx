import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BudgetBar } from "./BudgetBar";

/**
 * S04-T02 verification: 0% / partial / exactly-at-budget / over-budget
 * renderings are visually DISTINCT (band attribute + fill color/width), and
 * the over state clamps to a full physical track while staying truthful.
 */
describe("BudgetBar", () => {
  it("renders four distinct band states", () => {
    const cases = [
      { spent: 0, cap: 100_000, expectedBand: "under" },
      { spent: 50_000, cap: 100_000, expectedBand: "under" },
      { spent: 80_000, cap: 100_000, expectedBand: "near" },
      { spent: 130_000, cap: 100_000, expectedBand: "over" },
    ] as const;

    for (const { spent, cap, expectedBand } of cases) {
      render(
        <BudgetBar spentCents={spent} capCents={cap} label={`L${spent}`} />
      );
      const bar = screen.getByTestId(`budget-bar-L${spent}`);
      expect(bar).toHaveAttribute("data-band", expectedBand);
    }
  });

  it("fill widths differ per state and clamp at 100% when over", () => {
    const widths = [
      { spent: 0, cap: 100_000 },
      { spent: 40_000, cap: 100_000 },
      { spent: 100_000, cap: 100_000 },
      { spent: 150_000, cap: 100_000 },
    ].map(({ spent, cap }) => {
      render(<BudgetBar spentCents={spent} capCents={cap} label={`W${spent}`} />);
      const fill = screen
        .getByTestId(`budget-bar-W${spent}`)
        .querySelector("div");
      return (fill as HTMLElement).style.width;
    });

    expect(widths[0]).toBe("0%");
    expect(widths[1]).toBe("40%");
    expect(widths[2]).toBe("100%");
    expect(widths[3]).toBe("100%"); // clamped track; aria/percent stay truthful
  });

  it("no-cap categories render an inert muted track without progressbar semantics", () => {
    render(<BudgetBar spentCents={5_000} capCents={0} label="Free" />);
    const bar = screen.getByTestId("budget-bar-Free");
    expect(bar).toHaveAttribute("data-band", "none");
    expect(bar.getAttribute("role")).toBeNull();
    expect(bar.getAttribute("aria-hidden")).toBe("true");
  });

  it("exposes an accessible name carrying the true percent", () => {
    render(<BudgetBar spentCents={85_000} capCents={100_000} label="Food" />);
    expect(screen.getByRole("progressbar", { name: /Food: 85%/ })).toBeInTheDocument();
  });

  it("over-budget accessible name says so explicitly", () => {
    render(<BudgetBar spentCents={65_000} capCents={50_000} label="Cafes" />);
    expect(
      screen.getByRole("progressbar", { name: /Cafes: 130%.*over category target/i })
    ).toBeInTheDocument();
  });
});

describe("BudgetBar overflow (P2-05)", () => {
  it("exactly-at-target is at limit with no overflow mark", () => {
    render(<BudgetBar spentCents={100_000} capCents={100_000} label="Exact" />);
    const bar = screen.getByTestId("budget-bar-Exact");
    expect(bar).toHaveAttribute("data-band", "limit");
    expect(bar).toHaveAttribute("data-overflow", "false");
    expect(
      screen.queryByTestId("budget-bar-Exact-overflow")
    ).not.toBeInTheDocument();
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
  });

  it("101% and 130% show the overshoot nub with truthful aria", () => {
    for (const [spent, pct] of [
      [101_000, "101"],
      [130_000, "130"],
    ] as const) {
      const { unmount } = render(
        <BudgetBar spentCents={spent} capCents={100_000} label={`O${spent}`} />
      );
      const bar = screen.getByTestId(`budget-bar-O${spent}`);
      expect(bar).toHaveAttribute("data-band", "over");
      expect(bar).toHaveAttribute("data-overflow", "true");
      expect(
        screen.getByTestId(`budget-bar-O${spent}-overflow`)
      ).toBeInTheDocument();
      // Track still fills the physical 100%; aria carries the truth.
      expect(
        (bar.querySelector("div") as HTMLElement).style.width
      ).toBe("100%");
      expect(bar).toHaveAttribute("aria-valuenow", pct);
      expect(bar).toHaveAttribute("aria-valuemax", pct);
      unmount();
    }
  });

  it("fill mounts from 0 with an optional capped stagger delay", () => {
    render(
      <BudgetBar spentCents={40_000} capCents={100_000} label="S" staggerIndex={10} />
    );
    const fill = screen
      .getByTestId("budget-bar-S")
      .querySelector("div") as HTMLElement;
    expect(fill.className).toContain("chart-fill-x");
    // Stagger caps at 8 items × 30 ms = 210 ms.
    expect(fill.style.animationDelay).toBe("210ms");
  });
});
