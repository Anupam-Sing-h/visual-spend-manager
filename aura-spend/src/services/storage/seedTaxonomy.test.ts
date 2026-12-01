import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabaseForTests } from "./DexieDatabase";
import { DexieRepository, DuplicateCategoryError } from "./DexieRepository";
import { SEED_TAXONOMY, ensureSeedTaxonomy } from "./seedTaxonomy";

/** Premium UX P1-08a: seed-once starter taxonomy. */
describe("ensureSeedTaxonomy", () => {
  let repo: DexieRepository;

  beforeEach(async () => {
    await resetDatabaseForTests();
    repo = new DexieRepository();
  });

  it("seeds the starter taxonomy on a fresh vault and stamps the marker", async () => {
    const result = await ensureSeedTaxonomy(repo);
    expect(result.seeded).toBe(true);

    const nodes = await repo.getAllCategoryNodes();
    // 6 parents + 4 leaves.
    expect(nodes).toHaveLength(10);
    const roots = nodes.filter((n) => n.parentId === null);
    expect(roots.map((n) => n.name).sort()).toEqual(
      SEED_TAXONOMY.map((p) => p.name).sort()
    );
    const food = roots.find((n) => n.name === "Food & Dining")!;
    const kids = nodes.filter((n) => n.parentId === food.id);
    expect(kids.map((n) => n.name).sort()).toEqual(["Groceries", "Restaurants"]);

    const settings = await repo.getSettings();
    expect(settings.taxonomySeededAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("keeps stored preferences when it stamps the marker", async () => {
    await repo.updateSettings({
      theme: "oled-black",
      accentColor: "violet",
      currencyCode: "USD",
    });

    const result = await ensureSeedTaxonomy(repo);

    expect(result.seeded).toBe(true);
    const settings = await repo.getSettings();
    expect(settings.theme).toBe("oled-black");
    expect(settings.accentColor).toBe("violet");
    expect(settings.currencyCode).toBe("USD");
    expect(settings.taxonomySeededAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("gives Restaurants and Groceries distinct icons (P1-10)", async () => {
    await ensureSeedTaxonomy(repo);
    const nodes = await repo.getAllCategoryNodes();
    const byName = new Map(nodes.map((n) => [n.name, n]));
    const restaurants = byName.get("Restaurants")!;
    const groceries = byName.get("Groceries")!;
    expect(restaurants.icon).toBeDefined();
    expect(groceries.icon).toBeDefined();
    expect(restaurants.icon).not.toBe(groceries.icon);
  });

  it("is a no-op on the second run (marker guards reseeding)", async () => {
    await ensureSeedTaxonomy(repo);
    const again = await ensureSeedTaxonomy(repo);
    expect(again.seeded).toBe(false);
    expect(await repo.getAllCategoryNodes()).toHaveLength(10);
  });

  it("never resurrects deletions: empty taxonomy WITH marker stays empty", async () => {
    await ensureSeedTaxonomy(repo);
    const nodes = await repo.getAllCategoryNodes();
    // Leaves first — parents with children are delete-guarded.
    const leaves = nodes.filter((n) => n.parentId !== null);
    const roots = nodes.filter((n) => n.parentId === null);
    for (const node of [...leaves, ...roots]) {
      await repo.deleteCategoryNode(node.id);
    }
    expect(await repo.getAllCategoryNodes()).toHaveLength(0);
    const result = await ensureSeedTaxonomy(repo);
    expect(result.seeded).toBe(false);
    expect(await repo.getAllCategoryNodes()).toHaveLength(0);
  });

  it("seeds the starter taxonomy when only the system category exists", async () => {
    await repo.addCategoryNode({
      name: "Uncategorized",
      icon: "tag",
      colorHex: "#8E8E93",
      parentId: null,
      orderIndex: 0,
      systemKey: "uncategorized",
    });

    const result = await ensureSeedTaxonomy(repo);
    expect(result.seeded).toBe(true);
    const nodes = await repo.getAllCategoryNodes();
    expect(nodes.filter((n) => n.systemKey === undefined)).toHaveLength(10);
  });

  it("adopts vaults with history but no marker (no seed, marker stamped)", async () => {
    const cat = await repo.addCategoryNode({
      name: "Mine",
      icon: "tag",
      colorHex: "#8E8E93",
      parentId: null,
      orderIndex: 0,
    });
    await repo.addTransaction({
      amountCents: 1000,
      type: "expense",
      date: "2026-08-01",
      categoryId: cat.id,
      isRecurring: false,
    });
    const result = await ensureSeedTaxonomy(repo);
    expect(result.seeded).toBe(false);
    // Only the user's own category exists — no starters injected.
    expect(await repo.getAllCategoryNodes()).toHaveLength(1);
    expect((await repo.getSettings()).taxonomySeededAt).toBeDefined();
  });

  it("adopts a vault whose only history is a budget (issue #56 freshness)", async () => {
    await repo.setMonthlyBudget({
      monthYear: "2026-08",
      totalBudgetCapCents: 50000,
    });

    const result = await ensureSeedTaxonomy(repo);
    expect(result.seeded).toBe(false);
    expect(await repo.getAllCategoryNodes()).toHaveLength(0);
    expect((await repo.getSettings()).taxonomySeededAt).toBeDefined();
  });

  it("leaves an unmarked partial taxonomy as adopted, without duplicating it", async () => {
    // Legacy vault state: four of six parents, no marker. Issue #56 cannot
    // repair it safely (a prefix of the seed is indistinguishable from a
    // deliberate deletion of the tail), so the starter set is NOT completed.
    for (const [index, parent] of [...SEED_TAXONOMY.slice(0, 4).entries()]) {
      await repo.addCategoryNode({
        name: parent.name,
        icon: parent.icon,
        colorHex: parent.colorHex,
        parentId: null,
        orderIndex: index,
      });
    }

    const result = await ensureSeedTaxonomy(repo);
    expect(result.seeded).toBe(false);

    const nodes = await repo.getAllCategoryNodes();
    expect(nodes.map((node) => node.name).sort()).toEqual(
      SEED_TAXONOMY.slice(0, 4).map((parent) => parent.name).sort()
    );
    expect((await repo.getSettings()).taxonomySeededAt).toBeDefined();
  });

  it("writes nothing when a root insert fails mid-install, then completes next call", async () => {
    const clashing = [
      ...SEED_TAXONOMY,
      {
        name: "Food & Dining",
        icon: "utensils",
        colorHex: "#FF9500",
        children: [],
      },
    ];

    await expect(repo.seedStarterTaxonomy(clashing)).rejects.toThrow(
      DuplicateCategoryError
    );

    // Atomicity proof: the failed attempt left no nodes AND no marker, so the
    // vault is still a clean fresh vault rather than a partial seed.
    expect(await repo.getAllCategoryNodes()).toHaveLength(0);
    expect((await repo.getSettings()).taxonomySeededAt).toBeUndefined();

    const result = await ensureSeedTaxonomy(repo);
    expect(result.seeded).toBe(true);
    expect(await repo.getAllCategoryNodes()).toHaveLength(10);
  });

  it("writes nothing when a leaf insert fails mid-install", async () => {
    const clashing = [
      {
        name: "Only Root",
        icon: "tag",
        colorHex: "#8E8E93",
        children: [
          { name: "Twin", icon: "tag", colorHex: "#8E8E93" },
          { name: "Twin", icon: "tag", colorHex: "#8E8E93" },
        ],
      },
    ];

    await expect(repo.seedStarterTaxonomy(clashing)).rejects.toThrow(
      DuplicateCategoryError
    );
    expect(await repo.getAllCategoryNodes()).toHaveLength(0);
    expect((await repo.getSettings()).taxonomySeededAt).toBeUndefined();
  });

  it("seeds once when two callers race on a fresh vault", async () => {
    // Two booting tabs (or a StrictMode double effect) both see no marker and
    // both request an install; the in-transaction marker check serialises them.
    const results = await Promise.all([
      ensureSeedTaxonomy(repo),
      ensureSeedTaxonomy(repo),
    ]);

    expect(results.filter((result) => result.seeded)).toHaveLength(1);
    expect(await repo.getAllCategoryNodes()).toHaveLength(10);
    expect((await repo.getSettings()).taxonomySeededAt).toBeDefined();
  });

  it("creates the settings row from defaults when none exists yet", async () => {
    // The boot settings read and the seed both run on mount, so the install can
    // land first. It must create a valid row instead of failing on a missing
    // one; `ensureSeedTaxonomy` cannot reach this path because it reads settings
    // before seeding, so the repository method is called directly.
    const result = await repo.seedStarterTaxonomy(SEED_TAXONOMY);

    expect(result.seeded).toBe(true);
    expect(await repo.getAllCategoryNodes()).toHaveLength(10);
    const settings = await repo.getSettings();
    expect(settings.theme).toBe("frost-light");
    expect(settings.accentColor).toBe("emerald");
    expect(settings.currencyCode).toBe("INR");
    expect(settings.currencyRevision).toBeDefined();
    expect(settings.taxonomySeededAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("does not install again when the marker landed before the transaction", async () => {
    await ensureSeedTaxonomy(repo);
    const before = await repo.getAllCategoryNodes();

    const again = await repo.seedStarterTaxonomy(SEED_TAXONOMY);

    expect(again.seeded).toBe(false);
    expect(await repo.getAllCategoryNodes()).toHaveLength(before.length);
  });

  it("keeps the pre-#56 insertion order across roots and leaves", async () => {
    await ensureSeedTaxonomy(repo);
    const nodes = await repo.getAllCategoryNodes();

    const roots = nodes
      .filter((node) => node.parentId === null)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    expect(roots.map((node) => node.name)).toEqual(
      SEED_TAXONOMY.map((parent) => parent.name)
    );
    expect(roots.map((node) => node.orderIndex)).toEqual([0, 3, 6, 7, 8, 9]);

    const leaves = nodes
      .filter((node) => node.parentId !== null)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    expect(leaves.map((node) => node.name)).toEqual([
      "Groceries",
      "Restaurants",
      "Fuel",
      "Public Transit",
    ]);
    expect(leaves.map((node) => node.orderIndex)).toEqual([1, 2, 4, 5]);
  });
});
