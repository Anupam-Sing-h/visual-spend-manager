import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabaseForTests } from "./DexieDatabase";
import { DexieRepository } from "./DexieRepository";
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
});
