import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppSettings, CategoryNode, CategoryTreeItem } from "@/types/models";
import {
  flattenCategoryTree,
  hydrateCategoryTree,
} from "@/utils/categoryTree";
import { CATEGORY_PALETTE } from "@/lib/categoryPalette";
import { CATEGORY_ICON_IDS } from "@/lib/categoryIcons";
import { parseAmountToCents } from "@/utils/money";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { DEFAULT_APP_SETTINGS } from "@/services/storage/DexieRepository";
import {
  CategoryEditDrawer,
  type CategoryEditorTarget,
} from "./CategoryEditDrawer";

const mockLiveSettings = vi.hoisted(() =>
  vi.fn(() => ({
    ...DEFAULT_APP_SETTINGS,
    id: "app-settings",
    currencyConfirmedAt: "2026-08-01T00:00:00.000Z" as string | undefined,
  }))
);

vi.mock("@/services/storage/live", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/services/storage/live")>(),
  useLiveSettings: () => mockLiveSettings(),
}));

/**
 * S04-T03 form-boundary verification. Uses an interface-typed repository
 * double (I10): persistence semantics are proven at the Dexie layer in
 * DexieCategories.test.ts — this suite proves the FORM enforces every rule
 * before the repository ever sees a payload.
 */

let seq = 0;
function node(overrides: Partial<CategoryNode> = {}): CategoryNode {
  seq += 1;
  const n = seq;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    name: `Node ${n}`,
    icon: "tag",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    ...overrides,
  };
}

function makeRepoDouble(existing: CategoryNode[] = []): IExpenseRepository {
  const store = [...existing];
  const repo: IExpenseRepository = {
    getSettings: vi.fn(async () => ({ ...DEFAULT_APP_SETTINGS, id: "app-settings", currencyConfirmedAt: "2026-08-01T00:00:00.000Z" })),
    withCurrencyGuard: vi.fn(() => repo),
    addCategoryNode: vi.fn(async (input) => {
      const record: CategoryNode = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: "2026-08-25T00:00:00.000Z",
        updatedAt: "2026-08-25T00:00:00.000Z",
        isDeleted: false,
        syncStatus: "local_only",
        version: 1,
      };
      store.push(record);
      return record;
    }),
    updateCategoryNode: vi.fn(async (id, updates) => {
      const current = store.find((n) => n.id === id);
      if (!current) throw new Error("not found");
      const next = { ...current, ...updates, id };
      Object.assign(current, next);
      return { ...current };
    }),
  } as unknown as IExpenseRepository;
  return repo;
}

function treePieces(nodes: CategoryNode[]): {
  roots: CategoryTreeItem[];
  flat: CategoryTreeItem[];
} {
  const roots = hydrateCategoryTree(nodes);
  return { roots, flat: flattenCategoryTree(roots) };
}

function renderDrawer(
  repo: IExpenseRepository,
  nodes: CategoryNode[] = [],
  target: CategoryEditorTarget = { editingId: null, initialParentId: null }
) {
  const { roots, flat } = treePieces(nodes);
  return render(
    <StorageProvider repository={repo}>
      <CategoryEditDrawer
        open
        onClose={() => undefined}
        target={target}
        nodes={roots}
        flatNodes={flat}
      />
    </StorageProvider>
  );
}

let fixtures: { food: CategoryNode; cafes: CategoryNode; groceries: CategoryNode };

beforeEach(() => {
  mockLiveSettings.mockReturnValue({
    ...DEFAULT_APP_SETTINGS,
    id: "app-settings",
    currencyConfirmedAt: "2026-08-01T00:00:00.000Z",
  });
  fixtures = {
    food: node({ name: "Food & Dining", icon: "utensils" }),
    cafes: node({
      name: "Cafes & Coffee",
      parentId: "",
      monthlyBudgetCapCents: 5_000,
    }),
    groceries: node({ name: "Groceries", parentId: "" }),
  };
  fixtures.cafes.parentId = fixtures.food.id;
  fixtures.groceries.parentId = fixtures.food.id;
});

describe("CategoryEditDrawer — name uniqueness (FR-CAT-01)", () => {
  it("rejects a duplicate name within the same branch inline", async () => {
    const repo = makeRepoDouble(Object.values(fixtures));
    const user = userEvent.setup();
    renderDrawer(repo, Object.values(fixtures), {
      editingId: null,
      initialParentId: fixtures.food.id, // "+" opened from inside Food & Dining
    });

    await user.type(screen.getByTestId("drawer-name"), "groceries");
    await waitFor(() =>
      expect(screen.getByTestId("drawer-error")).toHaveTextContent(
        /already exists/i
      )
    );
    expect(screen.getByTestId("drawer-save")).toBeDisabled();
    expect(repo.addCategoryNode).not.toHaveBeenCalled();
  });

  it("allows the same name under a DIFFERENT branch", async () => {
    const repo = makeRepoDouble(Object.values(fixtures));
    const transport = node({ name: "Transport", orderIndex: 1 });
    const user = userEvent.setup();
    renderDrawer(repo, [...Object.values(fixtures), transport]);

    await user.type(screen.getByTestId("drawer-name"), "Groceries");
    // switch branch to Transport — the clash disappears
    await user.selectOptions(
      screen.getByTestId("drawer-parent"),
      transport.id
    );
    expect(screen.queryByTestId("drawer-error")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("drawer-save"));
    await waitFor(() =>
      expect(repo.addCategoryNode).toHaveBeenCalledTimes(1)
    );
  });

  it("editing tolerates its own name but blocks clashes with siblings", async () => {
    const repo = makeRepoDouble(Object.values(fixtures));
    const user = userEvent.setup();
    renderDrawer(
      repo,
      Object.values(fixtures),
      { editingId: fixtures.cafes.id, initialParentId: null }
    );

    const nameInput = screen.getByTestId("drawer-name");
    expect(nameInput).toHaveValue("Cafes & Coffee");
    await user.clear(nameInput);
    await user.type(nameInput, "groceries");
    expect(await screen.findByTestId("drawer-error")).toBeInTheDocument();

    await user.clear(nameInput);
    await user.type(nameInput, "Espresso Bars");
    expect(screen.queryByTestId("drawer-error")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("drawer-save"));
    await waitFor(() =>
      expect(repo.updateCategoryNode).toHaveBeenCalledWith(
        fixtures.cafes.id,
        expect.objectContaining({ name: "Espresso Bars" }),
        fixtures.cafes.version
      )
    );
  });
});

describe("CategoryEditDrawer — cap intake through parseAmountToCents (I01)", () => {
  it("shows the exact integer-cent storage preview for valid keypad input", async () => {
    const repo = makeRepoDouble([]);
    const user = userEvent.setup();
    renderDrawer(repo);

    await user.type(screen.getByTestId("drawer-cap"), "42.5");
    expect(screen.getByText(/4,250¢/)).toBeInTheDocument(); // "42.5" -> 4250
  });

  it("blocks save with a friendly message for grammar violations", async () => {
    const repo = makeRepoDouble([]);
    const user = userEvent.setup();
    renderDrawer(repo);

    await user.type(screen.getByTestId("drawer-name"), "Tea");
    await user.type(screen.getByTestId("drawer-cap"), "12.555");
    expect(screen.getByTestId("drawer-error")).toHaveTextContent(/positive amount/i);
    expect(screen.getByTestId("drawer-save")).toBeDisabled();

    await user.clear(screen.getByTestId("drawer-cap"));
    await user.type(screen.getByTestId("drawer-cap"), "1234567890"); // 10 int digits
    expect(screen.getByTestId("drawer-save")).toBeDisabled();
  });

  it("zero targets cannot be saved; clearing leaves the category uncapped", async () => {
    const repo = makeRepoDouble([]);
    const user = userEvent.setup();
    renderDrawer(repo);
    await user.type(screen.getByTestId("drawer-name"), "Tea");
    await user.type(screen.getByTestId("drawer-cap"), "0");
    expect(screen.getByTestId("drawer-save")).toBeDisabled();
    await user.clear(screen.getByTestId("drawer-cap"));
    expect(screen.getByTestId("drawer-save")).toBeEnabled();
  });

  it("FUZZ: preview always equals parseAmountToCents — floats impossible", () => {
    const repo = makeRepoDouble([]);
    renderDrawer(repo);

    const alphabet = "0123456789.,ab";
    let seeded = 42;
    const rnd = () => {
      seeded = (seeded * 1103515245 + 12345) % 2147483648;
      return seeded / 2147483648;
    };

    const capInput = screen.getByTestId("drawer-cap");
    for (let i = 0; i < 120; i++) {
      const len = Math.floor(rnd() * 9);
      let candidate = "";
      for (let j = 0; j < len; j++) {
        candidate += alphabet[Math.floor(rnd() * alphabet.length)];
      }

      fireEvent.change(capInput, { target: { value: candidate } });

      const expected = parseAmountToCents(candidate);
      const bodyText = document.body.textContent ?? "";
      if (expected !== null) {
        expect(
          screen.getByText(new RegExp(`${expected.toLocaleString("en-US")}¢`))
        ).toBeInTheDocument();
        // storage contract: the displayed value is a bare integer, no dot
        expect(bodyText).not.toMatch(/\d+\.\d+¢/);
      }
    }
  });

  it("empty cap clears any previous limit (undefined patch path)", async () => {
    const repo = makeRepoDouble(Object.values(fixtures));
    const user = userEvent.setup();
    renderDrawer(
      repo,
      Object.values(fixtures),
      { editingId: fixtures.cafes.id, initialParentId: null }
    );

    await user.clear(screen.getByTestId("drawer-cap"));
    await user.click(screen.getByTestId("drawer-save"));
    await waitFor(() =>
      expect(repo.updateCategoryNode).toHaveBeenCalledWith(
        fixtures.cafes.id,
        expect.objectContaining({ monthlyBudgetCapCents: undefined }),
        fixtures.cafes.version
      )
    );
  });
});

describe("CategoryEditDrawer — curated universe (FR-CAT-01)", () => {
  it("parent selector offers Top level + roots only for NEW nodes", () => {
    const repo = makeRepoDouble([]);
    renderDrawer(repo, Object.values(fixtures));

    const select = screen.getByTestId("drawer-parent") as HTMLSelectElement;
    const labels = Array.from(select.options).map((o) => o.textContent);
    expect(labels).toEqual(["Top level (new group)", "Food & Dining"]);
  });

  it("edit mode shows the immutable current branch (moves go through S04-T07)", () => {
    const repo = makeRepoDouble(Object.values(fixtures));
    renderDrawer(
      repo,
      Object.values(fixtures),
      { editingId: fixtures.cafes.id, initialParentId: null }
    );
    expect(screen.getByTestId("branch-current")).toHaveTextContent(
      "Food & Dining > Cafes & Coffee"
    );
  });

  it("renders the curated palette swatches", () => {
    const repo = makeRepoDouble([]);
    renderDrawer(repo, []);
    const group = screen.getByTestId("palette-group");
    const swatches = within(group).getAllByRole("radio");
    expect(swatches).toHaveLength(CATEGORY_PALETTE.length);
    expect(swatches.map((s) => s.getAttribute("aria-label"))).toEqual(
      CATEGORY_PALETTE.map((c) => `Color ${c.id}`)
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("icon grid renders a 2-row horizontal radiogroup, swaps preview, and shows the tapped icon label", async () => {
    const repo = makeRepoDouble([]);
    const user = userEvent.setup();
    renderDrawer(repo, []);

    const grid = screen.getByTestId("icon-grid");
    expect(grid.className).toContain("grid-flow-col");
    expect(grid.className).toContain("grid-rows-2");
    expect(grid.className).toContain("overflow-x-auto");

    const iconButtons = within(grid).getAllByRole("radio");
    expect(iconButtons).toHaveLength(CATEGORY_ICON_IDS.length);
    expect(screen.getByTestId("selected-icon-label")).toHaveTextContent("Utensils");

    await user.click(screen.getByTestId("icon-coffee"));
    expect(
      screen.getByRole("radio", { name: "Icon coffee" })
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("selected-icon-label")).toHaveTextContent("Coffee");

    await user.click(screen.getByTestId("icon-shopping-cart"));
    expect(screen.getByTestId("selected-icon-label")).toHaveTextContent("Shopping cart");

    await user.click(screen.getByTestId("icon-gamepad"));
    expect(screen.getByTestId("selected-icon-label")).toHaveTextContent("Gamepad");

    // every icon id is a registry key — no free-form entries exist
    for (const id of CATEGORY_ICON_IDS) {
      expect(typeof id).toBe("string");
    }
  });

  it("supports roving tabIndex and arrow-key navigation across the 2-row icon grid, including boundary wraps", () => {
    const repo = makeRepoDouble([]);
    renderDrawer(repo, []);

    const utensils = screen.getByTestId("icon-utensils");
    const coffee = screen.getByTestId("icon-coffee");
    const cart = screen.getByTestId("icon-shopping-cart");
    const phone = screen.getByTestId("icon-phone");
    const receipt = screen.getByTestId("icon-receipt");

    expect(utensils).toHaveAttribute("tabindex", "0");
    expect(coffee).toHaveAttribute("tabindex", "-1");

    utensils.focus();
    fireEvent.keyDown(utensils, { key: "ArrowDown" });
    expect(coffee).toHaveFocus();
    expect(coffee).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("selected-icon-label")).toHaveTextContent("Coffee");

    fireEvent.keyDown(coffee, { key: "ArrowRight" });
    const bag = screen.getByTestId("icon-shopping-bag");
    expect(bag).toHaveFocus();
    expect(bag).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("selected-icon-label")).toHaveTextContent("Shopping bag");

    fireEvent.keyDown(bag, { key: "ArrowUp" });
    expect(cart).toHaveFocus();
    expect(screen.getByTestId("selected-icon-label")).toHaveTextContent("Shopping cart");

    // ArrowLeft from row 0 wraps to last row-0 icon (index 32 = receipt);
    // ArrowLeft from row 1 wraps to last row-1 icon (index 31 = phone).
    fireEvent.keyDown(utensils, { key: "ArrowLeft" });
    expect(receipt).toHaveFocus();
    expect(screen.getByTestId("selected-icon-label")).toHaveTextContent("Receipt");

    // Trailing single column (index 32) wraps ArrowRight back to index 0 (utensils).
    fireEvent.keyDown(receipt, { key: "ArrowRight" });
    expect(utensils).toHaveFocus();

    fireEvent.keyDown(coffee, { key: "ArrowLeft" });
    expect(phone).toHaveFocus();
    expect(screen.getByTestId("selected-icon-label")).toHaveTextContent("Phone");

    // Row 1 last column (index 31) wraps ArrowRight back to row 1 start (coffee).
    fireEvent.keyDown(phone, { key: "ArrowRight" });
    expect(coffee).toHaveFocus();

    fireEvent.keyDown(coffee, { key: "End" });
    expect(receipt).toHaveFocus();

    fireEvent.keyDown(receipt, { key: "Home" });
    expect(utensils).toHaveFocus();
    expect(utensils).toHaveAttribute("tabindex", "0");
    expect(receipt).toHaveAttribute("tabindex", "-1");
  });

  it("initializes dialog focus on heading during open, then moves to name input after settle", () => {
    vi.useFakeTimers();
    const repo = makeRepoDouble([]);
    renderDrawer(repo, []);

    const heading = screen.getByRole("heading", { name: "New Category" });
    const nameInput = screen.getByTestId("drawer-name");
    expect(heading).toHaveFocus();
    expect(nameInput).not.toHaveFocus();

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(nameInput).not.toHaveFocus();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(nameInput).toHaveFocus();
  });

  it("focuses name input after confirming CurrencyEntryGate on an unconfirmed fresh vault", async () => {
    vi.useFakeTimers();
    mockLiveSettings.mockReturnValue({
      ...DEFAULT_APP_SETTINGS,
      id: "app-settings",
      currencyConfirmedAt: undefined,
    });
    const repo = {
      ...makeRepoDouble([]),
      getSettings: vi.fn(async () => ({
        ...DEFAULT_APP_SETTINGS,
        id: "app-settings",
        currencyConfirmedAt: undefined,
      })),
      getCurrencyAmountSummary: vi.fn(async () => ({
        transactionCount: 0,
        liveTransactionCount: 0,
        categoryCapCount: 0,
        budgetCount: 0,
        billCount: 0,
      })),
      updateSettings: vi.fn(async (patch: Partial<AppSettings>) => ({
        ...DEFAULT_APP_SETTINGS,
        id: "app-settings",
        ...patch,
      })),
    } as unknown as IExpenseRepository;
    repo.withCurrencyGuard = vi.fn(() => repo);

    renderDrawer(repo, []);

    // Wait for CurrencyEntryGate async getSettings/summary load while flushing promises.
    await act(async () => {
      for (let i = 0; i < 6; i++) {
        await Promise.resolve();
      }
    });
    const confirmBtn = screen.getByTestId("currency-confirm");
    // Let the initial 520ms sheet settle complete while CurrencyEntryGate is visible.
    act(() => {
      vi.advanceTimersByTime(600);
    });

    await act(async () => {
      fireEvent.click(confirmBtn);
      for (let i = 0; i < 6; i++) {
        await Promise.resolve();
      }
    });

    const nameInput = screen.getByTestId("drawer-name");
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(nameInput).toHaveFocus();
  });

  it("normalizes legacy alias icons in Edit mode, reveals them via scrollIntoView, and keeps focus off name input", () => {
    vi.useFakeTimers();
    const origScrollIntoView = Element.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    try {
      const legacyCategory = node({
        name: "Legacy Market",
        icon: "cart",
        parentId: fixtures.food.id,
      });
      const repo = makeRepoDouble([...Object.values(fixtures), legacyCategory]);
      renderDrawer(repo, [...Object.values(fixtures), legacyCategory], {
        editingId: legacyCategory.id,
        initialParentId: null,
      });

      const cartBtn = screen.getByTestId("icon-shopping-cart");
      expect(cartBtn).toHaveAttribute("aria-checked", "true");
      expect(cartBtn).toHaveAttribute("tabindex", "0");
      expect(screen.getByTestId("selected-icon-label")).toHaveTextContent(
        "Shopping cart"
      );
      expect(scrollIntoView).toHaveBeenCalledWith({
        inline: "nearest",
        block: "nearest",
        behavior: "auto",
      });

      act(() => {
        vi.advanceTimersByTime(600);
      });
      act(() => {
        vi.advanceTimersByTime(20);
      });
      expect(screen.getByTestId("drawer-name")).not.toHaveFocus();
    } finally {
      Element.prototype.scrollIntoView = origScrollIntoView;
    }
  });

  it("focuses name input immediately after drawer slide animationend event", () => {
    vi.useFakeTimers();
    const repo = makeRepoDouble([]);
    renderDrawer(repo, []);

    const drawer = screen.getByTestId("category-edit-drawer");
    const nameInput = screen.getByTestId("drawer-name");
    expect(nameInput).not.toHaveFocus();

    const animEvent = new Event("animationend", { bubbles: true });
    Object.defineProperty(animEvent, "animationName", { value: "slideFromBottom" });
    act(() => {
      drawer.dispatchEvent(animEvent);
    });
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(nameInput).toHaveFocus();
  });

  it("focuses name input on the reduced-motion path without waiting for the 520ms settle timer", () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
        onchange: null,
      }))
    );

    const repo = makeRepoDouble([]);
    renderDrawer(repo, []);

    const nameInput = screen.getByTestId("drawer-name");
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(nameInput).toHaveFocus();
  });

  it("aborts deferred name focus if the user interacts with another control first, and never auto-focuses Edit mode", () => {
    vi.useFakeTimers();
    const repo = makeRepoDouble(Object.values(fixtures));
    const { unmount } = renderDrawer(repo, []);

    const capInput = screen.getByTestId("drawer-cap");
    fireEvent.pointerDown(capInput);
    capInput.focus();

    act(() => {
      vi.advanceTimersByTime(600);
    });
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(screen.getByTestId("drawer-name")).not.toHaveFocus();
    expect(capInput).toHaveFocus();

    unmount();
    renderDrawer(repo, Object.values(fixtures), {
      editingId: fixtures.cafes.id,
      initialParentId: null,
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(screen.getByTestId("drawer-name")).not.toHaveFocus();
  });
});
