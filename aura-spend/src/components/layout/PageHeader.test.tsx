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

  it("omits eyebrow, trailing and tabs slots when not provided", () => {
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

  it("renders the eyebrow caption under the title", () => {
    render(
      <PageHeader
        testId="page-header"
        title="Categories"
        eyebrow="1 parents · 3 subs"
        eyebrowTestId="counts-badge"
        stepper={<div data-testid="slot-stepper" />}
      />
    );

    const eyebrow = screen.getByTestId("counts-badge");
    expect(eyebrow).toHaveTextContent("1 parents · 3 subs");
    // Eyebrow sits between the title and the stepper row.
    const [, stepper] = orderOf("counts-badge", "slot-stepper");
    expect(stepper).toBe(1);
  });
});
