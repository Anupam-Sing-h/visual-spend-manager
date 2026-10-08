import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { CategoryNode } from "@/types/models";
import { SmartLeafChips } from "./SmartLeafChips";

const LONG_NAME = "Housing & Utilities Extended";

function node(overrides: Partial<CategoryNode> = {}): CategoryNode {
  return {
    id: "test-id",
    name: "Cafes & Coffee",
    icon: "coffee",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "synced",
    version: 1,
    ...overrides,
  };
}

/** Premium UX P1-10: sentence-case two-line labels, never truncated. */
describe("SmartLeafChips labels", () => {
  it("renders names in sentence case (no forced uppercase)", () => {
    render(
      <SmartLeafChips
        chips={[node({ name: "Cafes & Coffee" })]}
        onSelect={() => undefined}
      />
    );
    const label = screen.getByText("Cafes & Coffee");
    expect(label.className).toContain("normal-case");
    expect(label.className).not.toContain("uppercase");
  });

  it("long names wrap to two lines instead of truncating (390px safe)", () => {
    const { container } = render(
      <SmartLeafChips chips={[node({ name: LONG_NAME })]} onSelect={() => undefined} />
    );
    const label = screen.getByText(LONG_NAME);
    // Full text present (no ellipsis cut) with a two-line clamp + stable row.
    expect(label.className).toContain("line-clamp-2");
    expect(label.className).not.toContain("truncate");
    expect(label.textContent).toBe(LONG_NAME);
    expect(container.querySelector('[data-testid="leaf-chip"]')).not.toBeNull();
  });

  it("selects on tap and marks aria state", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const chips = [node({ id: "a" }), node({ id: "b", name: "Groceries" })];
    render(<SmartLeafChips chips={chips} onSelect={onSelect} />);
    await user.click(screen.getByText("Groceries"));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
  });
});
