import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabaseForTests } from "./DexieDatabase";
import { DexieRepository } from "./DexieRepository";
import {
  ensureSystemCategory,
  UNCATEGORIZED_NAME,
  UNCATEGORIZED_SYSTEM_KEY,
} from "./systemCategory";

describe("ensureSystemCategory (#12)", () => {
  let repo: DexieRepository;

  beforeEach(async () => {
    await resetDatabaseForTests();
    repo = new DexieRepository();
  });

  it("creates one cap-less root and reuses it", async () => {
    const first = await ensureSystemCategory(repo);
    const second = await ensureSystemCategory(repo);

    expect(second.id).toBe(first.id);
    expect(first.systemKey).toBe(UNCATEGORIZED_SYSTEM_KEY);
    expect(first.parentId).toBeNull();
    expect(first.monthlyBudgetCapCents).toBeUndefined();
    expect(first.name).toBe(UNCATEGORIZED_NAME);
    expect(await repo.getAllCategoryNodes()).toHaveLength(1);
  });

  it("uses a collision-free name when a user root already owns Uncategorized", async () => {
    const user = await repo.addCategoryNode({
      name: UNCATEGORIZED_NAME,
      icon: "tag",
      colorHex: "#8E8E93",
      parentId: null,
      orderIndex: 0,
    });
    const system = await ensureSystemCategory(repo);

    expect(system.id).not.toBe(user.id);
    expect(system.systemKey).toBe(UNCATEGORIZED_SYSTEM_KEY);
    expect(system.name).toBe(`${UNCATEGORIZED_NAME} (system)`);
  });

  it("is read-only and cannot gain children", async () => {
    const system = await ensureSystemCategory(repo);
    const other = await repo.addCategoryNode({
      name: "Other",
      icon: "tag",
      colorHex: "#8E8E93",
      parentId: null,
      orderIndex: 0,
    });

    await expect(
      repo.updateCategoryNode(system.id, { name: "Changed" })
    ).rejects.toThrow(/read-only/);
    await expect(repo.deleteCategoryNode(system.id)).rejects.toThrow(
      /read-only/
    );
    await expect(
      repo.reparentCategoryNode(other.id, system.id, 0)
    ).rejects.toThrow(/cannot have children/);
    await expect(
      repo.addCategoryNode({
        name: "Child",
        icon: "tag",
        colorHex: "#8E8E93",
        parentId: system.id,
        orderIndex: 0,
      })
    ).rejects.toThrow(/cannot have children/);
    await expect(
      repo.reparentCategoryNode(system.id, other.id, 0)
    ).rejects.toThrow(/read-only/);
    await expect(
      repo.updateCategoryNode(other.id, {
        systemKey: UNCATEGORIZED_SYSTEM_KEY,
      })
    ).rejects.toThrow(/immutable/);
  });

  it("rejects a second system marker", async () => {
    await ensureSystemCategory(repo);

    await expect(
      repo.addCategoryNode({
        name: "Another",
        icon: "tag",
        colorHex: "#8E8E93",
        parentId: null,
        orderIndex: 1,
        systemKey: UNCATEGORIZED_SYSTEM_KEY,
      })
    ).rejects.toThrow(/already exists/);
    await expect(
      repo.addCategoryNode({
        name: "Capped system",
        icon: "tag",
        colorHex: "#8E8E93",
        parentId: null,
        orderIndex: 2,
        monthlyBudgetCapCents: 100,
        systemKey: UNCATEGORIZED_SYSTEM_KEY,
      })
    ).rejects.toThrow(/uncapped roots/);
  });
});
