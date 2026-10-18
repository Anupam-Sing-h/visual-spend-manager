import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageHeader } from "./PageHeader";

function orderOf(...testIds: string[]): number[] {
  const root = screen.getByTestId("page-header");
  return testIds.map((id) =>
    Array.prototype.indexOf.call(
      root.querySelectorAll("[data-testid]"),
      root.querySelector(`[data-testid="${id}"]`)
    )
  );
}

describe("PageHeader canonical order (RC6-01)", () => {
  it("renders title, then stepper row, then tabs — in DOM order", () => {
    render(
      <PageHeader
        testId="page-header"
        title="Reports"
        stepper={<div data-testid="slot-stepper" />}
        trailing={<div data-testid="slot-trailing" />}
        tabs={<div data-testid="slot-tabs" />}
      />
    );

    expect(
      screen.getByRole("heading", { name: "Reports" })
    ).toBeInTheDocument();
    const [stepper, trailing, tabs] = orderOf(
      "slot-stepper",
      "slot-trailing",
      "slot-tabs"
    );
    expect(stepper).toBeGreaterThan(-1);
    expect(trailing).toBeGreaterThan(-1);
    expect(tabs).toBeGreaterThan(-1);
    // Stepper row (stepper + trailing) precedes the tabs row.
    expect(stepper).toBeLessThan(tabs);
    expect(trailing).toBeLessThan(tabs);
  });

  it("omits count chip, trailing and tabs slots when not provided", () => {
    render(
      <PageHeader
        testId="page-header"
        title="Calendar"
        stepper={<div data-testid="slot-stepper" />}
      />
    );

    expect(
      screen.getByRole("heading", { name: "Calendar" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("slot-stepper")).toBeInTheDocument();
    expect(screen.queryByTestId("slot-trailing")).not.toBeInTheDocument();
    expect(screen.queryByTestId("slot-tabs")).not.toBeInTheDocument();
  });

  it("renders the count chip inline beside the title (single-row header)", () => {
    render(
      <PageHeader
        testId="page-header"
        title="Categories"
        eyebrow="1 parents · 3 subs"
        eyebrowTestId="counts-badge"
        stepper={<div data-testid="slot-stepper" />}
      />
    );

    const chip = screen.getByTestId("counts-badge");
    expect(chip).toHaveTextContent("1 parents · 3 subs");
    // Chip shares Row 1 with the heading — same flex row, so the title
    // row stays one text line and header heights match across screens.
    expect(chip.parentElement).toContainElement(
      screen.getByRole("heading", { name: "Categories" })
    );
    expect(chip.className).toMatch(/rounded-full/);
    // Chip sits between the title and the stepper row.
    const [, stepper] = orderOf("counts-badge", "slot-stepper");
    expect(stepper).toBe(1);
  });
});

describe("PageHeader dense mode (P2-11)", () => {
  it("docks the stepper pill into row 1 with chip + trailing beside it, tabs below", () => {
    render(
      <PageHeader
        testId="page-header"
        density="dense"
        stepper={
          <div data-testid="slot-stepper">
            <h1>September 2026</h1>
          </div>
        }
        eyebrow="2 parents · 3 subs"
        eyebrowTestId="counts-badge"
        trailing={<div data-testid="slot-trailing" />}
        tabs={<div data-testid="slot-tabs" />}
      />
    );

    // The month label inside the stepper IS the page title — there is
    // no separate title row.
    expect(
      screen.getByRole("heading", { name: "September 2026" })
    ).toBeInTheDocument();
    const [stepper, chip, trailing, tabs] = orderOf(
      "slot-stepper",
      "counts-badge",
      "slot-trailing",
      "slot-tabs"
    );
    expect(stepper).toBeGreaterThan(-1);
    expect(chip).toBeGreaterThan(stepper);
    expect(trailing).toBeGreaterThan(chip);
    expect(tabs).toBeGreaterThan(trailing);
  });

  it("dense mode renders no standalone title — the h1 comes from the stepper", () => {
    render(
      <PageHeader
        testId="page-header"
        density="dense"
        stepper={<div data-testid="slot-stepper" />}
      />
    );

    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.getByTestId("slot-stepper")).toBeInTheDocument();
  });
});
