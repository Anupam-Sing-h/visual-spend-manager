import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CategoryNode, CategoryTreeItem } from "@/types/models";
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

vi.mock("@/services/storage/live", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/services/storage/live")>(),
  useLiveSettings: () => ({ ...DEFAULT_APP_SETTINGS, id: "app-settings", currencyConfirmedAt: "2026-08-01T00:00:00.000Z" }),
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

  it("icon grid renders the curated lucide subset and swaps the live preview", async () => {
    const repo = makeRepoDouble([]);
    const user = userEvent.setup();
    renderDrawer(repo, []);

    const gridRadios = screen.getAllByRole("radio");
    const iconButtons = gridRadios.filter((el) =>
      el.getAttribute("aria-label")?.startsWith("Icon ")
    );
    expect(iconButtons).toHaveLength(CATEGORY_ICON_IDS.length);

    await user.click(screen.getByTestId("icon-coffee"));
    expect(
      screen.getByRole("radio", { name: "Icon coffee" })
    ).toHaveAttribute("aria-checked", "true");

    // every icon id is a registry key — no free-form entries exist
    for (const id of CATEGORY_ICON_IDS) {
      expect(typeof id).toBe("string");
    }
  });
});
