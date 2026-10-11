import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RankedCategoryList, type RankedCategoryRow } from "./RankedCategoryList";

/**
 * P2-05 — ranked bars mount from 0 (scaleX) with a 30 ms stagger capped
 * at 8 items (210 ms). Widths stay relative-to-max (never over by
 * construction), so no overflow mark applies here.
 */

function rows(n: number): RankedCategoryRow[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `c${i}`,
    name: `Category ${i}`,
    icon: "cart",
    colorHex: "#007AFF",
    cents: 1000 * (n - i),
    shareBp: 1000,
  }));
}

describe("RankedCategoryList motion (P2-05)", () => {
  it("bars carry the fill class with capped stagger delays", () => {
    render(
      <RankedCategoryList
        rows={rows(10)}
        currency="USD"
        activeId={null}
        onSelect={() => undefined}
      />
    );

    for (let i = 0; i < 10; i++) {
      const bar = screen
        .getByTestId(`ranked-bar-c${i}`)
        .querySelector("div") as HTMLElement;
      expect(bar.className).toContain("chart-fill-x");
      expect(bar.style.animationDelay).toBe(
        `${Math.min(i, 7) * 30}ms`
      );
    }
    // Cap: items 8+ share the 210 ms delay (≤240 ms added total).
    expect(
      (screen.getByTestId("ranked-bar-c9").querySelector("div") as HTMLElement)
        .style.animationDelay
    ).toBe("210ms");
  });

  it("widths are unchanged by the entrance", () => {
    render(
      <RankedCategoryList
        rows={rows(3)}
        currency="USD"
        activeId={null}
        onSelect={() => undefined}
      />
    );
    expect(
      (screen.getByTestId("ranked-bar-c0").querySelector("div") as HTMLElement)
        .style.width
    ).toBe("100%");
  });
});
