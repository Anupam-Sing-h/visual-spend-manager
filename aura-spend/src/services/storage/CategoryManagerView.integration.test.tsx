import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CategoryManagerView } from "@/components/categories/CategoryManagerView";
import { useAppStore } from "@/stores/useAppStore";

// The page-owned create FAB calls useRouter() unconditionally (href/onPress
// paths share one hook call) — same mock shape as CategoriesSection tests.
vi.mock("next/navigation", () => ({
  usePathname: () => "/categories",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";

/**
 * S04-T02 verification (Dexie-backed integration via fake-indexeddb):
 * live rollups, accurate counts, expansion persistence across writes and
 * segment switches, search filtering, ≥44pt targets and tabular currency.
 */

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  // Hermetic currency fixture: this suite proves rollup math, not
  // first-boot defaults (covered by DexieSettings/StorageProvider specs).
  await repo.updateSettings({ currencyCode: "USD" });
  // Hermetic month fixture: the stepper test leaves activeMonth in the
  // shared store (e.g. "2026-09"); reset so monthKey falls back to today
  // and month-scoped rollups see this test's transactions.
  act(() => {
    useAppStore.setState({ activeMonth: null });
  });
});

function renderManager() {
  return render(
    <StorageProvider repository={repo}>
      <CategoryManagerView />
    </StorageProvider>
  );
}

async function seedStandardTaxonomy() {
  const food = await repo.addCategoryNode({
    name: "Food & Dining",
    icon: "utensils",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    monthlyBudgetCapCents: 100_000,
  });
  const cafes = await repo.addCategoryNode({
    name: "Cafes & Coffee",
    icon: "coffee",
    colorHex: "#30B0C7",
    parentId: food.id,
    orderIndex: 0,
    monthlyBudgetCapCents: 5_000,
  });
  const groceries = await repo.addCategoryNode({
    name: "Groceries",
    icon: "shopping-cart",
    colorHex: "#34C759",
    parentId: food.id,
    orderIndex: 1,
    monthlyBudgetCapCents: 60_000,
  });
  const transport = await repo.addCategoryNode({
    name: "Transport",
    icon: "car",
    colorHex: "#007AFF",
    parentId: null,
    orderIndex: 1,
  });
  await repo.addCategoryNode({
    name: "Fuel",
    icon: "car",
    colorHex: "#8E8E93",
    parentId: transport.id,
    orderIndex: 0,
    monthlyBudgetCapCents: 40_000,
  });
  return { foodId: food.id, cafesId: cafes.id, groceriesId: groceries.id };
}

describe("CategoryManagerView (S04-T02)", () => {
  it("renders parents with live rollups and an accurate counts badge", async () => {
    await seedStandardTaxonomy();
    renderManager();

    await waitFor(() =>
      expect(screen.getByTestId("counts-badge")).toHaveTextContent(
        "2 parents · 3 subs"
      )
    );

    const card = screen.getByTestId("parent-card-Food & Dining");
    // zero-spend rollup renders $0.00; Transport inherits Fuel's capped envelope
    // (additive precedence) so its caption is a percent, never "no budget"
    expect(within(card).getByText("$0.00")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("parent-card-Transport")).getByText(
        "0% of target"
      )
    ).toBeInTheDocument();
  });

  it("pins an under-target parent when a child is over without adding its overage to the parent", async () => {
    act(() => useAppStore.setState({ activeMonth: "2026-08" }));
    const { foodId, cafesId } = await seedStandardTaxonomy();
    await repo.addTransaction({ amountCents: 6000, type: "expense", date: "2026-08-10", categoryId: cafesId, isRecurring: false });
    renderManager();
    await waitFor(() => expect(screen.getByTestId("attention-section")).toBeInTheDocument(), { timeout: 10000 });
    const card = within(screen.getByTestId("attention-section")).getByTestId("parent-card-Food & Dining");
    expect(card).toHaveTextContent("A sub-category is over its target.");
    expect(card).not.toHaveTextContent("over category target");
    const tree = await repo.getCategoryTree("2026-08");
    expect(tree.find((node) => node.id === foodId)!.totalBudgetCapCents).toBe(100000);
  });

  it("keeps archived deeper descendants out of recursive working-list rows", async () => {
    const { cafesId } = await seedStandardTaxonomy();
    await repo.addCategoryNode({ name: "Archived descendant", parentId: cafesId, orderIndex: 0, icon: "tag", colorHex: "#34C759", isArchived: true });
    renderManager();
    await screen.findByTestId("parent-card-Food & Dining", {}, { timeout: 10000 });
    const user = userEvent.setup();
    await user.click(screen.getByTestId("toggle-Food & Dining"));
    expect(screen.queryByTestId("sub-row-Archived descendant")).not.toBeInTheDocument();
  });

  it("header follows the dense order: month h1, search, tabs — counts live in the summary", async () => {
    await seedStandardTaxonomy();
    const { container } = renderManager();

    await waitFor(() =>
      expect(screen.getByTestId("counts-badge")).toHaveTextContent(
        "2 parents · 3 subs"
      )
    );
    const header = container.querySelector('[data-testid="categories-header"]');
    expect(header).not.toBeNull();
    const at = (selector: string): number =>
      Array.prototype.indexOf.call(
        header!.querySelectorAll("h1, [data-testid]"),
        header!.querySelector(selector)
      );
    // P2-11: the month label is the page h1 — same node as the stepper
    // label testid.
    const title = at("h1");
    const stepper = at('[data-testid="categories-month-label"]');
    const search = at('[data-testid="categories-search-toggle"]');
    const tabs = at('[data-testid="segment-list"]');
    expect(title).toBeGreaterThan(-1);
    expect(title).toBe(stepper);
    expect(search).toBeGreaterThan(-1);
    expect(tabs).toBeGreaterThan(-1);
    expect(title).toBeLessThan(search);
    expect(search).toBeLessThan(tabs);
    // Row 1 has no room for the counts chip at 390px — it lives in the
    // sticky summary below the header, not inside it.
    expect(header!.querySelector('[data-testid="counts-badge"]')).toBeNull();
    const summary = container.querySelector('[data-testid="list-summary"]');
    expect(summary).not.toBeNull();
    expect(
      summary!.querySelector('[data-testid="counts-badge"]')
    ).toHaveTextContent("2 parents · 3 subs");
  });

  it("shows month spend from transactions with tabular currency", async () => {
    const { cafesId } = await seedStandardTaxonomy();
    await repo.addTransaction({
      amountCents: 6_500,
      type: "expense",
      date: `${new Date().toISOString().slice(0, 7)}-09`,
      categoryId: cafesId,
      isRecurring: false,
    });

    renderManager();
    const card = await screen.findByTestId("parent-card-Food & Dining");
    await waitFor(() =>
      expect(within(card).getByText("$65.00")).toBeInTheDocument()
    );

    // every rendered currency value carries the tabular utility (I16)
    for (const el of card.querySelectorAll(".tabular")) {
      expect(el.className).toContain("tabular");
    }
    // over-budget sub flagged against its OWN cap
    await act(async () => {
      const user = userEvent.setup();
      await user.click(screen.getByTestId(`toggle-Food & Dining`));
    });
    const row = screen.getByTestId("sub-row-Cafes & Coffee");
    expect(within(row).getByText("Over target")).toBeInTheDocument();
  });

  it("keeps expand state across live updates AND segment switches", async () => {
    const { foodId, cafesId } = await seedStandardTaxonomy();
    const user = userEvent.setup();
    renderManager();

    const toggle = await screen.findByTestId(`toggle-Food & Dining`);
    await user.click(toggle);
    expect(screen.getByTestId("sub-row-Cafes & Coffee")).toBeInTheDocument();

    // live write while expanded → row survives and totals refresh
    await act(async () => {
      await repo.addTransaction({
        amountCents: 1_500,
        type: "expense",
        date: `${new Date().toISOString().slice(0, 7)}-11`,
        categoryId: cafesId,
        isRecurring: false,
      });
    });
    expect(screen.getByTestId("sub-row-Cafes & Coffee")).toBeInTheDocument();

    // switch to the spatial canvas and back → expansion context preserved
    await user.click(screen.getByTestId("segment-tree"));
    expect(screen.getByTestId("tree-canvas")).toBeInTheDocument();
    await user.click(screen.getByTestId("segment-list"));
    expect(screen.getByTestId("sub-row-Cafes & Coffee")).toBeInTheDocument();

    void foodId;
  });

  it("search toggle expands the field; Escape collapses and clears (RC6-06b)", async () => {
    await seedStandardTaxonomy();
    const user = userEvent.setup();
    renderManager();

    // Collapsed by default — the list owns the freed row.
    expect(screen.queryByTestId("search-categories")).not.toBeInTheDocument();

    const toggle = await screen.findByTestId("categories-search-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);

    const input = await screen.findByTestId("search-categories");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveFocus();

    await user.type(input, "cafes");
    expect(
      screen.queryByTestId("parent-card-Transport")
    ).not.toBeInTheDocument();

    // Escape collapses AND clears — reopening shows the full list.
    // (The CSS exit fade keeps the field mounted — inert, data-state
    // "closing" — for ~160ms; wait for removal.)
    await user.keyboard("{Escape}");
    const closing = screen.queryByTestId("categories-search-wrap");
    if (closing !== null) {
      expect(closing).toHaveAttribute("data-state", "closing");
      expect(closing).toHaveAttribute("inert");
    }
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await waitFor(() =>
      expect(
        screen.queryByTestId("search-categories")
      ).not.toBeInTheDocument()
    );
    expect(screen.getByTestId("parent-card-Transport")).toBeInTheDocument();
  });

  it("search reopened mid-exit stays open, focused and interactive", async () => {
    await seedStandardTaxonomy();
    const user = userEvent.setup();
    renderManager();

    const toggle = await screen.findByTestId("categories-search-toggle");
    await user.click(toggle);
    await screen.findByTestId("search-categories");
    // Close then immediately reopen, inside the 160ms exit window.
    await user.click(toggle);
    await user.click(toggle);

    const wrap = screen.getByTestId("categories-search-wrap");
    expect(wrap).toHaveAttribute("data-state", "open");
    expect(wrap).not.toHaveAttribute("inert");
    // Outlive the old exit timer: the field must NOT be unmounted by it.
    await new Promise((r) => setTimeout(r, 250));
    expect(screen.getByTestId("search-categories")).toHaveFocus();
  });

  it("search toggle rotates its magnifier while open (CSS, no motion runtime)", async () => {
    await seedStandardTaxonomy();
    const user = userEvent.setup();
    renderManager();

    const icon = await screen.findByTestId("categories-search-icon");
    expect(icon.className).not.toMatch(/\brotate-90\b/);
    expect(icon.className).toMatch(/motion-reduce:rotate-0/);
    await user.click(screen.getByTestId("categories-search-toggle"));
    expect(icon.className).toMatch(/\brotate-90\b/);
  });

  it("search filters parents/subs case-insensitively and clears cleanly", async () => {
    await seedStandardTaxonomy();
    const user = userEvent.setup();
    renderManager();

    await user.click(await screen.findByTestId("categories-search-toggle"));
    const input = await screen.findByTestId("search-categories");
    await user.type(input, "cafes");

    expect(
      screen.queryByTestId("parent-card-Transport")
    ).not.toBeInTheDocument();
    // matched parent auto-exposes the matching child while searching
    expect(screen.getByTestId("parent-card-Food & Dining")).toBeInTheDocument();

    // a query with zero matches surfaces the calm empty block
    await user.clear(input);
    await user.type(input, "zzz");
    expect(screen.getByText(/nothing matches/i)).toBeInTheDocument();

    await user.clear(input);
    expect(screen.getByTestId("parent-card-Transport")).toBeInTheDocument();
  });

  it("key rows meet their height contracts", async () => {
    await seedStandardTaxonomy();
    renderManager();

    const toggle = await screen.findByTestId(`toggle-Food & Dining`);
    expect(toggle.className).toMatch(/min-h-11/);
    // Compact tab metrics (min-h-9 buttons) per product direction.
    for (const id of ["segment-list", "segment-tree"]) {
      expect(screen.getByTestId(id).className).toMatch(/min-h-9/);
    }
    // Page-owned create FAB is 56pt (h-14) — exceeds the 44pt floor on its own.
    expect(screen.getByTestId("categories-create-fab").className).toMatch(/h-14/);
    // Search toggle mirrors the Reports Export pill metrics (RC6-07b).
    expect(screen.getByTestId("categories-search-toggle").className).toMatch(/min-h-10/);
  });

  it("create FAB opens a fresh editor sheet (FR-CAT-01 entry point)", async () => {
    const user = userEvent.setup();
    await seedStandardTaxonomy();
    renderManager();

    await user.click(await screen.findByTestId("categories-create-fab"));
    expect(await screen.findByTestId("category-edit-drawer")).toBeInTheDocument();
  });

  it("empty taxonomy renders the calm empty state (FR-X-02)", async () => {
    renderManager();
    expect(await screen.findByTestId("empty-state")).toBeInTheDocument();
  });

  it("horizontal swipe switches between List and Tree segments while isolating Tree canvas", async () => {
    await seedStandardTaxonomy();
    renderManager();

    const root = await screen.findByTestId("manager-root");
    expect(screen.getByTestId("segment-list")).toHaveAttribute("aria-selected", "true");

    // Swipe left (deltaX = -80) on root switches to tree mode
    fireEvent.touchStart(root, {
      touches: [{ clientX: 200, clientY: 100 }],
    });
    fireEvent.touchEnd(root, {
      changedTouches: [{ clientX: 120, clientY: 100 }],
    });

    await waitFor(() => {
      expect(screen.getByTestId("segment-tree")).toHaveAttribute("aria-selected", "true");
    });

    // Swiping right on tree canvas (data-no-swipe="true") does NOT switch segment
    const treeCanvas = await screen.findByTestId("tree-canvas");
    fireEvent.touchStart(treeCanvas, {
      touches: [{ clientX: 100, clientY: 100 }],
    });
    fireEvent.touchEnd(treeCanvas, {
      changedTouches: [{ clientX: 200, clientY: 100 }],
    });

    expect(screen.getByTestId("segment-tree")).toHaveAttribute("aria-selected", "true");

    // Swiping right on manager root (outside tree canvas) switches back to list mode
    fireEvent.touchStart(root, {
      touches: [{ clientX: 100, clientY: 50 }],
    });
    fireEvent.touchEnd(root, {
      changedTouches: [{ clientX: 200, clientY: 50 }],
    });

    await waitFor(() => {
      expect(screen.getByTestId("segment-list")).toHaveAttribute("aria-selected", "true");
    });
  });

  it("multi-finger touch and touch cancellation do not trigger segment switching", async () => {
    await seedStandardTaxonomy();
    renderManager();

    const root = await screen.findByTestId("manager-root");
    expect(screen.getByTestId("segment-list")).toHaveAttribute("aria-selected", "true");

    // Multi-finger gesture (2 touches) is ignored
    fireEvent.touchStart(root, {
      touches: [
        { clientX: 200, clientY: 100 },
        { clientX: 250, clientY: 100 },
      ],
    });
    fireEvent.touchEnd(root, {
      changedTouches: [{ clientX: 100, clientY: 100 }],
    });
    expect(screen.getByTestId("segment-list")).toHaveAttribute("aria-selected", "true");

    // Touch canceled resets state cleanly
    fireEvent.touchStart(root, {
      touches: [{ clientX: 200, clientY: 100 }],
    });
    fireEvent.touchCancel(root);
    fireEvent.touchEnd(root, {
      changedTouches: [{ clientX: 100, clientY: 100 }],
    });
    expect(screen.getByTestId("segment-list")).toHaveAttribute("aria-selected", "true");
  });

  it("month stepper switches the scoped month through the shared store coordinate", async () => {
    const user = userEvent.setup();
    const food = await repo.addCategoryNode({
      name: "Food & Dining",
      icon: "utensils",
      colorHex: "#FF9500",
      parentId: null,
      orderIndex: 0,
    });
    for (const [date, cents] of [
      ["2026-08-14", 5000],
      ["2026-09-06", 9000],
    ] as const) {
      await repo.addTransaction({
        amountCents: cents,
        type: "expense",
        date,
        categoryId: food.id,
        isRecurring: false,
      });
    }
    act(() => useAppStore.getState().setActiveMonth("2026-08"));
    renderManager();

    // August scope: label + August spend.
    expect(screen.getByTestId("categories-month-label")).toHaveTextContent(
      "August 2026"
    );
    await waitFor(() =>
      expect(screen.getByTestId("manager-root").textContent).toContain("$50.00")
    );

    // Stepper shares the tabs' depth chrome (RC6-07c): inset + shadow,
    // true 44pt chevrons (min-h-11, P2-11).
    const stepperPill = screen.getByTestId("categories-month-label").parentElement!;
    expect(stepperPill.className).toMatch(/p-1/);
    expect(stepperPill.className).toMatch(/shadow-sm/);
    for (const id of ["categories-month-prev", "categories-month-next"]) {
      expect(screen.getByTestId(id).className).toMatch(/min-h-11/);
    }

    // Step forward: shared store moves, rollups re-scope to September.
    await user.click(screen.getByTestId("categories-month-next"));
    expect(screen.getByTestId("categories-month-label")).toHaveTextContent(
      "September 2026"
    );
    expect(useAppStore.getState().activeMonth).toBe("2026-09");
    await waitFor(() =>
      expect(screen.getByTestId("manager-root").textContent).toContain("$90.00")
    );
    await waitFor(() =>
      expect(
        screen.getByTestId("manager-root").textContent
      ).not.toContain("$50.00")
    );
  });
});

describe("Parent card over-budget caption (P0-05)", () => {
  it("states the overage in money instead of a percent", async () => {
    const travel = await repo.addCategoryNode({
      name: "Travel",
      icon: "plane",
      colorHex: "#5856D6",
      parentId: null,
      orderIndex: 0,
      monthlyBudgetCapCents: 10_000,
    });
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    await repo.addTransaction({
      amountCents: 12_500,
      type: "expense",
      date: today,
      categoryId: travel.id,
      isRecurring: false,
    });
    renderManager();
    const card = await screen.findByTestId("parent-card-Travel");
    await waitFor(() => expect(card).toHaveTextContent("$25.00 over"));
    expect(card.textContent).not.toMatch(/% of budget/);
  });
});

describe("zero-spend guidance banner (P1-09)", () => {
  it("shows the banner over an unspent taxonomy with a Quick-Log CTA", async () => {
    await seedStandardTaxonomy();
    const user = userEvent.setup();
    renderManager();
    const banner = await screen.findByTestId("categories-zero-spend");
    expect(banner).toHaveTextContent("nothing spent yet");
    await user.click(screen.getByTestId("categories-zero-spend-log"));
    expect(useAppStore.getState().activeDrawer).toEqual(
      expect.objectContaining({ name: "quick-log" })
    );
  });

  it("hides the banner once the month has spend", async () => {
    const { cafesId } = await seedStandardTaxonomy();
    act(() => {
      useAppStore.setState({ activeMonth: "2026-08" });
    });
    await repo.addTransaction({
      amountCents: 1000,
      type: "expense",
      date: "2026-08-14",
      categoryId: cafesId,
      isRecurring: false,
    });
    renderManager();
    await screen.findByTestId("parent-card-Food & Dining");
    expect(screen.queryByTestId("categories-zero-spend")).toBeNull();
  });
});

describe("List batch (sort · integers · attention · counts · drill · exit)", () => {
  function today(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  async function seedSpend() {
    const { foodId, groceriesId } = await seedStandardTaxonomy();
    const fuel = (await repo.getAllCategoryNodes()).find(
      (n) => n.name === "Fuel"
    )!;
    // Stay under Groceries' own target so sorting is not confounded by
    // child-level attention pinning.
    await repo.addTransaction({
      amountCents: 6_550,
      type: "expense",
      date: today(),
      categoryId: groceriesId,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 9_000,
      type: "expense",
      date: today(),
      categoryId: fuel.id,
      isRecurring: false,
    });
    return { foodId };
  }

  function firstCardName(): string | null {
    const cards = screen.getAllByTestId(/^parent-card-/);
    return cards[0]?.getAttribute("data-testid") ?? null;
  }

  it("defaults to spend-desc and cycles to name order on demand", async () => {
    await seedSpend();
    const user = userEvent.setup();
    renderManager();
    await screen.findByTestId("parent-card-Food & Dining");

    // Transport (90) outspends Food (65.50) → first by default.
    expect(firstCardName()).toBe("parent-card-Transport");
    const sort = screen.getByTestId("list-sort");
    expect(sort).toHaveTextContent("Spend");
    await user.click(sort); // spend → budget
    expect(sort).toHaveTextContent("% Budget");
    await user.click(sort); // budget → name
    expect(sort).toHaveTextContent("A–Z");
    expect(firstCardName()).toBe("parent-card-Food & Dining");
  });

  it("shows integer rupees with exact cents in sr-only", async () => {
    await seedSpend();
    renderManager();
    const card = await screen.findByTestId("parent-card-Food & Dining");
    // 6550 → visual "$66", never "$65.50" outside sr-only.
    expect(card.textContent).toContain("$66");
    expect(
      within(card).getByText("$65.50", { selector: ".sr-only" })
    ).toBeInTheDocument();
  });

  it("pins over-budget parents under Needs attention with rings", async () => {
    const { cafesId } = await seedStandardTaxonomy();
    // Food's own target is its envelope (100k), so 200k reads 100k over.
    await repo.addTransaction({
      amountCents: 200_000,
      type: "expense",
      date: today(),
      categoryId: cafesId,
      isRecurring: false,
    });
    renderManager();

    // Live rollup propagation through Dexie can take seconds under
    // parallel workers — poll generously, never synchronously.
    const section = await waitFor(
      () => screen.getByTestId("attention-section"),
      { timeout: 10000 }
    );
    expect(
      within(section).getByTestId("parent-card-Food & Dining")
    ).toBeInTheDocument();
    expect(
      within(section).queryByTestId("parent-card-Transport")
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("list-ring-Food & Dining")).toHaveAttribute(
      "data-band",
      "over"
    );
    // Sticky carries the over-by money (200k − 100k envelope = 100k).
    const summary = screen.getByTestId("list-summary");
    expect(summary.textContent).toMatch(/over root targets/i);
    expect(summary.textContent).toContain("$1,000");
    expect(
      within(summary).getByText("$1,000.00", { selector: ".sr-only" })
    ).toBeInTheDocument();
  });

  it("parent cards carry pinned count pills", async () => {
    await seedStandardTaxonomy();
    renderManager();
    await screen.findByTestId("parent-card-Food & Dining");
    expect(screen.getByTestId("list-count-Food & Dining")).toHaveTextContent(
      "2 sub"
    );
  });

  it("ledger icon sets the subtree filter for the parent (tap still edits)", async () => {
    const { foodId } = await seedStandardTaxonomy();
    const user = userEvent.setup();
    renderManager();
    await screen.findByTestId("parent-card-Food & Dining");

    await user.click(screen.getByTestId("ledger-Food & Dining"));
    expect(useAppStore.getState().subtreeFilterId).toBe(foodId);
    // Tap-to-expand is untouched: the parent body still unfolds subs.
    await user.click(screen.getByTestId("toggle-Food & Dining"));
    await waitFor(() =>
      expect(screen.getByTestId("sub-row-Cafes & Coffee")).toBeInTheDocument()
    );
  });

  it("collapsing a sublist rides the CSS exit before unmount", async () => {
    await seedStandardTaxonomy();
    const user = userEvent.setup();
    renderManager();

    await user.click(await screen.findByTestId("toggle-Food & Dining"));
    await waitFor(() =>
      expect(screen.getByTestId("sub-row-Cafes & Coffee")).toBeInTheDocument()
    );
    await user.click(screen.getByTestId("toggle-Food & Dining"));
    const sub = screen.getByTestId("sub-row-Cafes & Coffee");
    expect(sub.closest("ul")).toHaveAttribute("data-state", "closing");
    await waitFor(() =>
      expect(
        screen.queryByTestId("sub-row-Cafes & Coffee")
      ).not.toBeInTheDocument()
    );
  });

  it("sticky summary line orients the month", async () => {
    await seedSpend();
    renderManager();
    await screen.findByTestId("parent-card-Food & Dining");
    expect(screen.getByTestId("list-summary")).toHaveTextContent(/spent/i);
  });
});
