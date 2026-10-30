import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { CategoryEditDrawer } from "@/components/drawers/CategoryEditDrawer";
import { StorageProvider } from "@/components/providers/StorageProvider";
import {
  flattenCategoryTree,
} from "@/utils/categoryTree";
import type { CategoryTreeItem } from "@/types/models";
import { resetDatabaseForTests } from "./DexieDatabase";
import { DexieRepository } from "./DexieRepository";

/**
 * S04-T06 verification — PREVIEW ≡ PERSIST parity through the REAL engine:
 * allocations shown in the panel are written verbatim into category caps
 * and re-read from IndexedDB byte-identical.
 */

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.updateSettings({ currencyConfirmedAt: "2026-08-01T00:00:00.000Z" });
  // Hermetic currency fixture: this suite proves allocation math, not
  // first-boot defaults (covered by DexieSettings/StorageProvider specs).
  await repo.updateSettings({ currencyCode: "USD" });
});

async function seedParentWithKids() {
  const food = await repo.addCategoryNode({
    name: "Food & Dining",
    icon: "utensils",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    monthlyBudgetCapCents: 100_000,
  });
  const kidSpecs = ["Groceries", "Restaurants", "Delivery"];
  const kids = [];
  for (const [i, name] of kidSpecs.entries()) {
    kids.push(
      await repo.addCategoryNode({
        name,
        icon: "tag",
        colorHex: "#34C759",
        parentId: food.id,
        orderIndex: i,
      })
    );
  }
  return { foodId: food.id, kids };
}

describe("Hare-Niemeyer allocation round-trip (S04-T06)", () => {
  it("persists caps exactly as previewed and re-reads identically", async () => {
    const { foodId, kids } = await seedParentWithKids();
    await repo.updateCategoryNode(foodId, { monthlyBudgetCapCents: 90_000 });
    const user = userEvent.setup();

    // fresh tree snapshot drives the drawer exactly like production wiring
    const tree = await repo.getCategoryTree();
    const flat: CategoryTreeItem[] = flattenCategoryTree(tree);
    const parent = flat.find((n) => n.id === foodId)!;

    render(
      <StorageProvider repository={repo}>
        <CategoryEditDrawer
          open
          onClose={() => undefined}
          target={{ editingId: foodId, initialParentId: null }}
          nodes={tree}
          flatNodes={flat}
        />
      </StorageProvider>
    );

    const panel = await screen.findByTestId("allocation-panel");
    // <Money> auto-hides .00 visually; the exact figure is sr-only.
    expect(panel).toHaveTextContent(/distribute/i);
    expect(panel).toHaveTextContent(/across 3/i);
    expect(
      within(panel.querySelector("h4") as HTMLElement).getByText("$900.00")
    ).toBeInTheDocument();

    // nudge weights so shares are non-trivial (2 / 1 / 1)
    await user.click(screen.getByLabelText("Increase weight of Groceries"));

    const expected = kids.map((kid) =>
      Number(
        screen
          .getByTestId(`preview-${kid.name}`)
          .getAttribute("data-expected-cents")
      )
    );
    expect(expected.reduce((a, b) => a + b, 0)).toBe(90_000);

    await user.click(screen.getByTestId("apply-allocation"));

    // poll until EVERY write lands (sequential persists, don't race them)
    await waitFor(async () => {
      const rows = await repo.getAllCategoryNodes();
      for (const [i, kid] of kids.entries()) {
        expect(rows.find((n) => n.id === kid.id)?.monthlyBudgetCapCents).toBe(
          expected[i]
        );
      }
    });

    // confirmation pass outside polling: byte-identical integers, no drift
    const reread = await repo.getAllCategoryNodes();
    for (const [i, kid] of kids.entries()) {
      expect(reread.find((n) => n.id === kid.id)?.monthlyBudgetCapCents).toBe(
        expected[i]
      );
    }

    const rereadTree = await repo.getCategoryTree();
    expect(rereadTree.find((node) => node.id === foodId)!.totalBudgetCapCents).toBe(90_000);
    expect(parent.monthlyBudgetCapCents).toBe(90_000);
  });
});
