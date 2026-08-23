import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GlassCard } from "./GlassCard";

function backdropLayerCount(container: HTMLElement): number {
  return Array.from(container.querySelectorAll<HTMLElement>("*")).filter(
    (el) =>
      el.style.backdropFilter !== "" && el.style.backdropFilter !== undefined
  ).length;
}

describe("GlassCard (S01-T03)", () => {
  it("carries GPU-isolation styles (I19)", () => {
    const { getByTestId } = render(
      <GlassCard data-testid="card">content</GlassCard>
    );
    const el = getByTestId("card");

    expect(el.style.transform).toBe("translateZ(0)");
    expect(el.style.contain).toBe("paint");
  });

  it("applies exactly one backdrop-filter layer per card (≤2 stacked, I19)", () => {
    const { container, getAllByText } = render(
      <div>
        <GlassCard data-testid="outer">
          <GlassCard nested>inner</GlassCard>
        </GlassCard>
      </div>
    );

    // Even fully stacked (outer + nested), the invariant holds.
    expect(backdropLayerCount(container)).toBe(2);

    // Sanity: both declarations reference the same token-driven filter.
    for (const el of getAllByText(/inner|content/)) {
      if (el instanceof HTMLElement && el.style.backdropFilter) {
        expect(el.style.backdropFilter).toContain("var(--glass-blur)");
      }
    }
  });

  it("switches to the nested surface token when nested", () => {
    const { getByTestId } = render(<GlassCard nested data-testid="n" />);
    expect(getByTestId("n").style.backgroundColor).toBe(
      "var(--glass-surface-nested)"
    );
  });
});
