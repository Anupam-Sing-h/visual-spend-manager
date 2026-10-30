import { describe, expect, it } from "vitest";
import type { CategoryNode } from "@/types/models";
import { canAttachTo, parentOptionsFor } from "./parentOptions";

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

describe("parentOptionsFor (S04-T03/T07)", () => {
  it("NEW nodes: top level plus roots only — never sub-categories", () => {
    const food = node({ name: "Food", orderIndex: 1 });
    const transport = node({ name: "Transport", orderIndex: 0 });
    const cafes = node({ name: "Cafes", parentId: food.id });

    const options = parentOptionsFor([food, transport, cafes]);
    expect(options.map((o) => o.label)).toEqual([
      "Top level (new group)",
      "Transport",
      "Food",
    ]);
    expect(options.every((o) => o.id === null || o.id !== cafes.id)).toBe(true);
  });

  it("EDITING a root: offers every OTHER root and hides itself", () => {
    const a = node({ name: "A" });
    const b = node({ name: "B", orderIndex: 1 });
    const childOfB = node({ name: "B-child", parentId: b.id });

    const options = parentOptionsFor([a, b, childOfB], a.id);
    expect(options.map((o) => o.label)).toEqual([
      "Top level (new group)",
      "B",
    ]);
  });

  it("EDITING a sub: keeps its parent available; other subs are never options", () => {
    const food = node({ name: "Food" });
    const cafes = node({ name: "Cafes", parentId: food.id, orderIndex: 0 });
    const groceries = node({
      name: "Groceries",
      parentId: food.id,
      orderIndex: 1,
    });

    const labels = parentOptionsFor([food, cafes, groceries], groceries.id).map(
      (o) => o.label
    );
    expect(labels).toEqual(["Top level (new group)", "Food"]);
  });

  it("excludes the edited node's whole descendant set (UI cycle mirror)", () => {
    const a = node({ name: "A" });
    const b = node({ name: "B", parentId: a.id });
    const c = node({ name: "C", parentId: b.id });

    // hypothetical deeper tree: moving A must not offer B or C
    const excluded = [b.id, c.id];
    const options = parentOptionsFor([a, b, c], a.id);
    expect(options.some((o) => o.id !== null && excluded.includes(o.id))).toBe(
      false
    );
  });

  it("empty forest still yields the top-level escape hatch", () => {
    expect(parentOptionsFor([])).toEqual([
      { id: null, label: "Top level (new group)" },
    ]);
  });

  it("roots tied on orderIndex fall back to name ordering", () => {
    const zeta = node({ name: "Zeta", orderIndex: 0 });
    const alpha = node({ name: "Alpha", orderIndex: 0 });
    const options = parentOptionsFor([zeta, alpha]);
    expect(options.map((o) => o.label)).toEqual([
      "Top level (new group)",
      "Alpha",
      "Zeta",
    ]);
  });

  it("corrupted ancestry (missing parent id) does not crash the exclusion walk", () => {
    const root = node({ name: "Root" });
    const orphan = node({ name: "Orphan", parentId: "ffffffff-0000-4000-8000-000000000000" });
    const child = node({ name: "Child", parentId: orphan.id });

    // editing the orphan: walk hits the missing link and terminates safely
    const options = parentOptionsFor([root, orphan, child], orphan.id);
    expect(options.map((o) => o.label)).toEqual([
      "Top level (new group)",
      "Root",
    ]);
    expect(canAttachTo([root, orphan, child], orphan.id, root.id)).toBe(true);
  });

  it("never offers the system category as a parent", () => {
    const system = node({ name: "Uncategorized", systemKey: "uncategorized" });
    const food = node({ name: "Food" });

    expect(parentOptionsFor([system, food]).map((o) => o.label)).toEqual([
      "Top level (new group)",
      "Food",
    ]);
    expect(canAttachTo([system, food], food.id, system.id)).toBe(false);
  });

  it("canAttachTo mirrors the repository cycle guard", () => {
    const a = node({ name: "A" });
    const b = node({ name: "B", parentId: a.id });
    const c = node({ name: "C", parentId: b.id });

    expect(canAttachTo([a, b, c], a.id, null)).toBe(true); // to root: fine
    expect(canAttachTo([a, b, c], a.id, a.id)).toBe(false); // into self
    expect(canAttachTo([a, b, c], a.id, b.id)).toBe(false); // into subtree
    expect(canAttachTo([a, b, c], a.id, c.id)).toBe(false);
    expect(canAttachTo([a, b, c], c.id, a.id)).toBe(true); // leaf → anywhere legal
    expect(canAttachTo([a, b, c], c.id, b.id)).toBe(true); // its own parent stays legal
  });
});
