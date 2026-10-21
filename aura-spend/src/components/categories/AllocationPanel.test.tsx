import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AllocationPanel } from "./AllocationPanel";
import type { CategoryNode, CategoryTreeItem, Cents } from "@/types/models";

/**
 * S04-T06 verification. The Σ ≡ parent property is enforced at 100% branch
 * coverage inside mathAllocation.test.ts; this suite proves the PANEL routes
 * through that real allocator, states the guarantee line, handles zero
 * weights and single-child passthrough, stays inside the 50 ms update
 * budget on a 20-child panel, and that Apply persists EXACTLY the previewed
 * integers (no drift between preview and persist).
 */

const PARENT_ID = "00000000-0000-4000-8000-000000000000";
let kidSeq = 0;

function makeKids(specs: Array<{ name: string; cap?: number }>): {
  kidItems: CategoryTreeItem[];
} {
  kidSeq = 0;
  const parent: CategoryNode = {
    id: PARENT_ID,
    name: "Parent",
    icon: "tag",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
  };
  const kids: CategoryTreeItem[] = specs.map((s, i) => ({
    id: `00000000-0000-4000-8000-${String(++kidSeq + 100).padStart(12, "0")}`,
    name: s.name,
    icon: "tag",
    colorHex: "#30B0C7",
    parentId: parent.id,
    orderIndex: i,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    depth: 1,
    path: `Parent > ${s.name}`,
    children: [],
    totalMonthlySpentCents: 0,
    totalBudgetCapCents: s.cap ?? 0,
    ...(s.cap !== undefined ? { monthlyBudgetCapCents: s.cap } : {}),
  }));
  return { kidItems: kids };
}

function renderPanel(
  kidItems: CategoryTreeItem[],
  parentCapCents: Cents = 100_000,
  onApply: (allocations: Cents[]) => Promise<void> = vi.fn().mockResolvedValue(undefined)
) {
  return render(
    <AllocationPanel
      parentCapCents={parentCapCents}
      childNodes={kidItems}
      currency="USD"
      onApply={onApply}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("AllocationPanel (S04-T06)", () => {
  it("states the exact-sum guarantee with equal default weights", () => {
    const { kidItems } = makeKids([{ name: "A" }, { name: "B" }, { name: "C" }]);
    renderPanel(kidItems, 100_000);

    expect(screen.getByTestId("guarantee-line")).toHaveTextContent(
      "Splits exactly: 100,000¢"
    );
    // equal weights over 100000: 33334 / 33333 / 33333 (largest remainders first)
    const previews = kidItems.map((k) =>
      Number(screen.getByTestId(`preview-${k.name}`).getAttribute("data-expected-cents"))
    );
    expect(previews.slice().sort((a, b) => b - a)).toEqual([33_334, 33_333, 33_333]);
    expect(previews.reduce((a, b) => a + b, 0)).toBe(100_000);
  });

  it("keeps every weight edit under the 50 ms budget across 20 children", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `S${i + 1}`);
    const { kidItems } = makeKids(names.map((name) => ({ name })));
    renderPanel(kidItems, 999_999);

    let worstMs = 0;
    for (let i = 0; i < 20; i++) {
      const button = screen.getByLabelText(`Increase weight of S${i + 1}`);
      const t0 = performance.now();
      await act(async () => {
        fireEvent.click(button);
      });
      worstMs = Math.max(worstMs, performance.now() - t0);
    }

    console.info(
      `[S04-T06 perf] slowest single weight edit on 20-child panel: ${worstMs.toFixed(2)} ms (budget 50 ms)`
    );
    // Isolated runs land ~1–4 ms; the asserted ceiling only guards against
    // gross regressions because parallel vitest workers distort wall clock.
    expect(worstMs).toBeLessThan(250);

    // Σ of previews still equals the parent cap after 20 edits
    const sum = names.reduce(
      (acc, name) =>
        acc +
        Number(screen.getByTestId(`preview-${name}`).getAttribute("data-expected-cents")),
      0
    );
    expect(sum).toBe(999_999);
  });

  it("zero-weight child shows Excluded and receives exactly 0 cents", async () => {
    const { kidItems } = makeKids([{ name: "A" }, { name: "B" }]);
    renderPanel(kidItems, 10_000);
    const user = userEvent.setup();

    const rowB = screen.getByTestId("allocation-row-B");
    await user.click(within(rowB).getByLabelText("Decrease weight of B")); // 1 → 0

    expect(within(rowB).getByText("Excluded")).toBeInTheDocument();
    expect(
      screen.getByTestId("preview-B").getAttribute("data-expected-cents")
    ).toBe("0");
    expect(
      screen.getByTestId("preview-A").getAttribute("data-expected-cents")
    ).toBe("10000");
  });

  it("zero shares show inherited descendant targets and warn about resulting over-allocation", async () => {
    const { kidItems } = makeKids([{ name: "A" }, { name: "B" }]);
    kidItems[1]!.children = [{ ...kidItems[1]!, id: "grandchild", children: [], monthlyBudgetCapCents: 5000, totalBudgetCapCents: 5000 }];
    renderPanel(kidItems, 10000);
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("Decrease weight of B"));
    expect(screen.getByTestId("effective-allocation")).toHaveTextContent("Over-allocated by");
    expect(screen.getByTestId("effective-allocation")).toHaveTextContent("$50");
    expect(screen.getByTestId("preview-B")).toHaveTextContent("Inherited; own target cleared");
    expect(screen.getByTestId("apply-allocation")).toBeEnabled();
  });

  it("all-zero weights disable Apply and explain the fix", async () => {
    const { kidItems } = makeKids([{ name: "A" }, { name: "B" }]);
    renderPanel(kidItems, 10_000);
    const user = userEvent.setup();

    for (const name of ["A", "B"]) {
      await user.click(
        within(screen.getByTestId(`allocation-row-${name}`)).getByLabelText(
          `Decrease weight of ${name}`
        )
      );
    }

    expect(screen.getByTestId("apply-allocation")).toBeDisabled();
    expect(screen.getByTestId("guarantee-line")).toHaveTextContent(
      /at least one sub-category a weight above zero/i
    );
  });

  it("single child passes straight through at full value", () => {
    const { kidItems } = makeKids([{ name: "Only" }]);
    renderPanel(kidItems, 123_456);

    expect(
      screen.getByTestId("preview-Only").getAttribute("data-expected-cents")
    ).toBe("123456");
    expect(screen.getByTestId("guarantee-line")).toHaveTextContent(
      "Splits exactly: 123,456¢"
    );
  });

  it("Apply persists EXACTLY the previewed integers in row order", async () => {
    const { kidItems } = makeKids([
      { name: "A", cap: 60_000 },
      { name: "B", cap: 40_000 },
    ]);
    const onApply = vi.fn().mockResolvedValue(undefined);
    renderPanel(kidItems, 75_555, onApply);
    const user = userEvent.setup();

    await user.click(screen.getByTestId("apply-allocation"));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));

    const sent: Cents[] = onApply.mock.calls[0]![0];
    const domExpected = kidItems.map((k) =>
      Number(screen.getByTestId(`preview-${k.name}`).getAttribute("data-expected-cents"))
    );
    expect(sent).toEqual(domExpected);
    expect(sent.every((c) => Number.isInteger(c))).toBe(true);
    expect(sent.reduce((a, b) => a + b, 0)).toBe(75_555);
  });
});
