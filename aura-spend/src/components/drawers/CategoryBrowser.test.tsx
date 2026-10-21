import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { QuickLogDrawer } from "./QuickLogDrawer";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";

const TODAY = "2026-08-14";

let repo: DexieRepository;

// Quick-Log opens on the real 'today' (P0-03), so pin the clock to the
// fixture day. Only Date is faked; userEvent/waitFor timers stay real.
afterEach(() => {
  vi.useRealTimers();
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.updateSettings({ currencyConfirmedAt: "2026-08-01T00:00:00.000Z" });
  useAppStore.setState({
    activeMonth: TODAY.slice(0, 7),
    activeDate: TODAY,
    activeDrawer: null,
  });
});

function renderDrawer() {
  return render(
    <StorageProvider repository={repo}>
      <QuickLogDrawer />
    </StorageProvider>
  );
}

async function seedTreeWithDepth3() {
  const parent = await repo.addCategoryNode({
    name: "Food & Dining",
    icon: "utensils",
    colorHex: "#34C759",
    parentId: null,
    orderIndex: 0,
  });
  const child = await repo.addCategoryNode({
    name: "Cafes & Coffee",
    icon: "coffee",
    colorHex: "#FF9500",
    parentId: parent.id,
    orderIndex: 0,
  });
  // PLANTED depth-3 node — the schema permits deeper trees; the UI must not.
  const db = (await import("@/services/storage/DexieDatabase")).getDatabase();
  await db.categories.put({
    id: crypto.randomUUID(),
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    name: "Espresso Bar (depth 3)",
    icon: "coffee",
    colorHex: "#111111",
    parentId: child.id,
    orderIndex: 0,
  });
  return { parent, child };
}

describe("CategoryBrowser inside QuickLog (S03-T09)", () => {
  it("journey: amount → Browse → parent → leaf ⇒ saved in exactly 3 nav taps", async () => {
    const { child } = await seedTreeWithDepth3();
    const user = userEvent.setup();

    act(() => useAppStore.getState().openQuickLog());
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("browse-toggle")).toBeInTheDocument());

    // Amount first (keypad taps are typing, not navigation).
    await user.click(screen.getByTestId("key-7"));
    await user.click(screen.getByTestId("key-5"));

    // Nav tap 1: open browse segment.
    await user.click(screen.getByTestId("browse-toggle"));
    // Nav tap 2: open the parent scope.
    await user.click(
      screen.getAllByTestId("browse-parent").find((el) =>
        el.getAttribute("data-category-id")
      )!
    );
    // Nav tap 3: pick the leaf → save completes.
    await user.click(
      screen.getAllByTestId("browse-leaf").find((el) =>
        el.getAttribute("data-category-id") === child.id
      )!
    );

    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    const rows = await repo.getTransactionsByDate(TODAY);
    expect(rows.find((t) => t.categoryId === child.id)?.amountCents).toBe(7500);
  }, 30000);

  it("planted depth-3 nodes are unreachable even though the data contains them", async () => {
    await seedTreeWithDepth3();
    const user = userEvent.setup();

    act(() => useAppStore.getState().openQuickLog());
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("browse-toggle")).toBeInTheDocument());
    await user.click(screen.getByTestId("browse-toggle"));

    // Open parent: only depth-1 children render.
    const parents = screen.getAllByTestId("browse-parent");
    expect(parents).toHaveLength(1);
    await user.click(parents[0]);

    const leaves = screen.getAllByTestId("browse-leaf");
    expect(leaves).toHaveLength(1); // Cafes & Coffee only
    expect(screen.queryByText(/Espresso Bar/)).not.toBeInTheDocument();
  }, 30000);

  it("archived categories are invisible in the picker", async () => {
    const { parent } = await seedTreeWithDepth3();
    // Archive a second leaf under the same parent.
    const hidden = await repo.addCategoryNode({
      name: "Hidden Diner",
      icon: "utensils",
      colorHex: "#888888",
      parentId: null,
      orderIndex: 1,
    });
    void parent;
    await repo.updateCategoryNode(hidden.id, { isArchived: true });

    const user = userEvent.setup();
    act(() => useAppStore.getState().openQuickLog());
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("browse-toggle")).toBeInTheDocument());
    await user.click(screen.getByTestId("browse-toggle"));

    expect(screen.queryByText("Hidden Diner")).not.toBeInTheDocument();
  }, 30000);

  it("empty parents render disabled and cannot be opened", async () => {
    await seedTreeWithDepth3();
    const emptyParent = await repo.addCategoryNode({
      name: "Empty Parent",
      icon: "gift",
      colorHex: "#AF52DE",
      parentId: null,
      orderIndex: 9,
    });

    const user = userEvent.setup();
    act(() => useAppStore.getState().openQuickLog());
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("browse-toggle")).toBeInTheDocument());
    await user.click(screen.getByTestId("browse-toggle"));

    const emptyTile = screen
      .getAllByTestId("browse-parent")
      .find((el) => el.getAttribute("data-category-id") === emptyParent.id);
    expect(emptyTile).toBeDisabled();

    // Clicking a disabled tile navigates nowhere.
    await user.click(emptyTile!);
    expect(screen.queryAllByTestId("browse-leaf")).toHaveLength(0);
  }, 30000);

  it("breadcrumb back-tracking preserves the entered amount", async () => {
    await seedTreeWithDepth3();
    const user = userEvent.setup();

    act(() => useAppStore.getState().openQuickLog());
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("numpad")).toBeInTheDocument());
    await user.click(screen.getByTestId("key-4"));
    await user.click(screen.getByTestId("key-2"));

    await user.click(screen.getByTestId("browse-toggle"));
    await user.click(screen.getAllByTestId("browse-parent")[0]);
    // Leaf scope shows the breadcrumb trail with a Categories root crumb.
    expect(screen.getByRole("button", { name: "Categories" })).toBeInTheDocument();

    // Back out via breadcrumb root → root grid renders again.
    await user.click(screen.getByRole("button", { name: "Categories" }));
    expect(screen.getAllByTestId("browse-parent").length).toBeGreaterThan(0);

    // The AMOUNT survived the whole navigation round-trip.
    expect(screen.getByTestId("amount-display")).toHaveTextContent("42");

    // Leaving browse resets the scope: re-entering lands at root, not the
    // previously open parent.
    await user.click(screen.getByTestId("browse-toggle")); // back to chips
    await user.click(screen.getByTestId("browse-toggle")); // into browse again
    expect(screen.getAllByTestId("browse-parent").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("browse-leaf")).not.toBeInTheDocument();
  }, 30000);
});
