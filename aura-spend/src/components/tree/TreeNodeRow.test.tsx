import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TreeNodeRow, displayCents } from "./TreeNodeRow";
import type { CategoryTreeItem } from "@/types/models";

/**
 * P2-06 follow-up: ring-inside avatars, pinned count chip, integer-only
 * rollups (exact cents stay in sr-only), and the FOLDED_W name reserve.
 */

function item(overrides: Partial<CategoryTreeItem> = {}): CategoryTreeItem {
  return {
    id: "food-id",
    name: "Food & Dining",
    icon: "utensils",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    depth: 0,
    path: "Food & Dining",
    children: [],
    totalMonthlySpentCents: 137520,
    totalBudgetCapCents: 280000,
    ...overrides,
  };
}

function renderFolded(node: CategoryTreeItem) {
  return render(
    <TreeNodeRow
      item={node}
      x={0}
      y={0}
      w={232}
      selected={false}
      expanded={false}
      hasChildren
      folded
      childCount={2}
      staggerIndex={0}
      enterDx={-58}
      closing={false}
      cascadeDelay={0}
      dimmed={false}
      spendSharePercent={49}
      currency="USD"
      onSelect={() => undefined}
      onToggleExpand={() => undefined}
    />
  );
}

describe("displayCents", () => {
  it("rounds to whole major units (presentation-only)", () => {
    expect(displayCents(137520)).toBe(137500);
    expect(displayCents(137549)).toBe(137500);
    expect(displayCents(137550)).toBe(137600);
    expect(displayCents(0)).toBe(0);
  });
});

describe("TreeNodeRow folded card (P2-06 follow-up)", () => {
  it("paints the ring inside the avatar with the true fill", () => {
    renderFolded(item());
    const ring = screen.getByTestId("tree-ring-Food & Dining");
    expect(ring).toHaveAttribute("data-band", "under");
    // 137520 / 280000 ≈ 49%: the arc carries the exact fraction.
    expect(ring.querySelector("[data-fill]")).toHaveAttribute("data-fill", "49");
    // No size change: the avatar zone stays 34px.
    expect(ring.style.width).toBe("34px");
  });

  it("shows integer rupees with exact cents in sr-only", () => {
    const { container } = renderFolded(item());
    // Visuals (aria-hidden) never show paise…
    const visual = Array.from(
      container.querySelectorAll('[aria-hidden="true"]')
    )
      .map((el) => el.textContent ?? "")
      .join(" ");
    expect(visual).not.toContain("1,375.20");
    expect(visual).toContain("1,375");
    // …while screen readers keep the exact figure.
    expect(
      screen.getByText("$1,375.20", { selector: ".sr-only" })
    ).toBeInTheDocument();
  });

  it("pins the count chip outside the truncating amounts", () => {
    renderFolded(item());
    const chip = screen.getByTestId("tree-count-Food & Dining");
    expect(chip).toHaveTextContent("2 sub");
    expect(chip.className).toContain("shrink-0");
  });
});
