import { render } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import PrimitivesPage from "@/app/dev/primitives/page";

/** T03 verification: axe scan of the primitives page — zero critical violations. */
describe("primitives fixture accessibility (S01-T03)", () => {
  it("has zero critical axe violations", async () => {
    const { container } = render(<PrimitivesPage />);
    const results = await axe.run(container, {
      rules: {
        // Color contrast depends on live theme variables not resolvable in jsdom;
        // contrast is verified in-browser during Sprint 07's audit pass.
        "color-contrast": { enabled: false },
      },
    });

    expect(
      results.violations.filter((v: axe.Result) => v.impact === "critical")
    ).toEqual([]);
  });
});
