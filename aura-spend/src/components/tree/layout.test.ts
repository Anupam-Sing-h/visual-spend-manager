import { describe, expect, it } from "vitest";
import type { CategoryTreeItem } from "@/types/models";
import {
  CANVAS_PADDING,
  CONNECTOR_SPAN,
  H_GAP,
  NODE_H,
  NODE_W,
  computeTreeLayout,
  connectorPath,
} from "./layout";

let seq = 0;
function leaf(name: string): CategoryTreeItem {
  seq += 1;
  return {
    id: `id-${seq}`,
    name,
    icon: "tag",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    depth: 0,
    path: name,
    children: [],
    totalMonthlySpentCents: 100,
    totalBudgetCapCents: 0,
  };
}

function withChildren(
  parent: CategoryTreeItem,
  children: CategoryTreeItem[]
): CategoryTreeItem {
  return { ...parent, children };
}

describe("computeTreeLayout — golden geometry (S04-T05)", () => {
  it("single node sits at the padding origin with no connectors", () => {
    const layout = computeTreeLayout([leaf("Solo")]);
    expect(layout.connectors).toHaveLength(0);
    expect(layout.nodes).toHaveLength(1);
    const box = layout.nodes[0]!;
    expect(box.x).toBe((layout.width - CANVAS_PADDING - NODE_W) / 2 + 0);
    // single leaf: span == NODE_W → x == 0
    expect(box.x).toBe(0);
    expect(box.y).toBe(0);
    expect(layout.height).toBe(NODE_H + CANVAS_PADDING);
  });

  it("1-tier: parent centers over evenly spread children; anchors exact", () => {
    const kids = [leaf("A"), leaf("B"), leaf("C")];
    const root = withChildren(leaf("Root"), kids);
    const layout = computeTreeLayout([root]);

    expect(layout.nodes).toHaveLength(4);
    expect(layout.connectors).toHaveLength(3);

    const rootNode = layout.nodes[0]!;
    const childNodes = layout.nodes.slice(1);

    // children: left-to-right, exactly one gap apart, same row
    expect(childNodes[1]!.x - childNodes[0]!.x).toBe(NODE_W + H_GAP);
    expect(childNodes[2]!.x - childNodes[1]!.x).toBe(NODE_W + H_GAP);
    expect(new Set(childNodes.map((c) => c.y))).toEqual(
      new Set([NODE_H + CONNECTOR_SPAN])
    );

    // parent center == mean of child centers (perfect tidy centering)
    const meanChildCenter =
      childNodes.reduce((s, c) => s + c.x + NODE_W / 2, 0) / 3;
    expect(rootNode.x + NODE_W / 2).toBeCloseTo(meanChildCenter, 6);

    // connector endpoints anchor EXACTLY at box edges
    for (const c of layout.connectors) {
      expect(c.from.y).toBe(rootNode.y + NODE_H); // parent bottom edge
      const child = childNodes.find(
        (k) => k.x + NODE_W / 2 === c.to.x
      )!;
      expect(c.to.y).toBe(child.y); // child top edge
      expect(c.from.x).toBe(rootNode.x + NODE_W / 2);
    }
  });

  it("2-tier chain anchors across all three depth levels", () => {
    const grand = leaf("Grand");
    const mid = withChildren(leaf("Mid"), [grand]);
    const root = withChildren(leaf("Root"), [mid]);
    const layout = computeTreeLayout([root]);

    const rows = new Set(layout.nodes.map((n) => n.y));
    expect(rows.size).toBe(3);

    for (const c of layout.connectors) {
      // anchors span exactly the reserved connector band between rows
      expect(c.to.y - c.from.y).toBe(CONNECTOR_SPAN);
    }

    // grandchild centered under Mid (single-child chains stay aligned)
    const midBox = layout.nodes[1]!;
    const grandBox = layout.nodes[2]!;
    expect(grandBox.x + NODE_W / 2).toBe(midBox.x + NODE_W / 2);
  });

  it("multiple roots are laid out as sibling subtrees", () => {
    const a = withChildren(leaf("A"), [leaf("a1"), leaf("a2")]);
    const b = leaf("B");
    const layout = computeTreeLayout([a, b]);

    expect(layout.nodes).toHaveLength(4);
    // B starts after A's whole span plus the inter-root gap
    const aSpan = NODE_W * 2 + H_GAP;
    const bBox = layout.nodes.find((n) => n.id === b.id)!;
    expect(bBox.x).toBe(aSpan + H_GAP);
  });
});

describe("computeTreeLayout — no-overlap invariants", () => {
  it("sibling boxes never intersect; every next row clears the previous", () => {
    const tree = withChildren(leaf("R"), [
      withChildren(leaf("L"), [leaf("L1"), leaf("L2")]),
      leaf("M"),
      withChildren(leaf("Rt"), [leaf("R1")]),
    ]);
    const layout = computeTreeLayout([tree]);

    const byRow = new Map<number, typeof layout.nodes>();
    for (const n of layout.nodes) {
      const row = byRow.get(n.y) ?? [];
      row.push(n);
      byRow.set(n.y, row);
    }
    for (const [, row] of byRow) {
      const sorted = [...row].sort((p, q) => p.x - q.x);
      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i]!.x).toBeGreaterThanOrEqual(
          sorted[i - 1]!.x + NODE_W
        );
      }
    }
    const ys = [...byRow.keys()].sort((p, q) => p - q);
    for (let i = 1; i < ys.length; i++) {
      expect(ys[i]! - ys[i - 1]!).toBe(NODE_H + CONNECTOR_SPAN);
    }
  });
});

describe("connectorPath", () => {
  it("emits a cubic bezier through vertical midpoints", () => {
    const d = connectorPath({ x: 100, y: 62 }, { x: 40, y: 120 });
    expect(d).toBe("M 100 62 C 100 91, 40 91, 40 120");
  });
});
