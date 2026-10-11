import { describe, expect, it } from "vitest";
import type { CategoryTreeItem } from "@/types/models";
import {
  CANVAS_PADDING,
  CONNECTOR_SPAN,
  FOLDED_W,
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

describe("computeTreeLayout — golden geometry (S04-T05, horizontal)", () => {
  it("single node sits at the padding origin with no connectors", () => {
    const layout = computeTreeLayout([leaf("Solo")]);
    expect(layout.connectors).toHaveLength(0);
    expect(layout.nodes).toHaveLength(1);
    const box = layout.nodes[0]!;
    // single leaf: span == NODE_H → y == 0, x == depth-0 column
    expect(box.x).toBe(0);
    expect(box.y).toBe(0);
    expect(layout.width).toBe(NODE_W + CANVAS_PADDING);
    expect(layout.height).toBe(NODE_H + CANVAS_PADDING);
  });

  it("1-tier: parent centers beside evenly stacked children; anchors exact", () => {
    const kids = [leaf("A"), leaf("B"), leaf("C")];
    const root = withChildren(leaf("Root"), kids);
    const layout = computeTreeLayout([root]);

    expect(layout.nodes).toHaveLength(4);
    expect(layout.connectors).toHaveLength(3);

    const rootNode = layout.nodes[0]!;
    const childNodes = layout.nodes.slice(1);

    // children: top-to-bottom, exactly one gap apart, same column
    expect(childNodes[1]!.y - childNodes[0]!.y).toBe(NODE_H + H_GAP);
    expect(childNodes[2]!.y - childNodes[1]!.y).toBe(NODE_H + H_GAP);
    expect(new Set(childNodes.map((c) => c.x))).toEqual(
      new Set([NODE_W + CONNECTOR_SPAN])
    );

    // parent center == mean of child centers (perfect tidy centering)
    const meanChildCenter =
      childNodes.reduce((s, c) => s + c.y + NODE_H / 2, 0) / 3;
    expect(rootNode.y + NODE_H / 2).toBeCloseTo(meanChildCenter, 6);

    // connector endpoints anchor EXACTLY at box edges
    for (const c of layout.connectors) {
      expect(c.from.x).toBe(rootNode.x + NODE_W); // parent right edge
      const child = childNodes.find(
        (k) => k.y + NODE_H / 2 === c.to.y
      )!;
      expect(c.to.x).toBe(child.x); // child left edge
      expect(c.from.y).toBe(rootNode.y + NODE_H / 2);
    }
  });

  it("2-tier chain anchors across all three depth columns", () => {
    const grand = leaf("Grand");
    const mid = withChildren(leaf("Mid"), [grand]);
    const root = withChildren(leaf("Root"), [mid]);
    const layout = computeTreeLayout([root]);

    const cols = new Set(layout.nodes.map((n) => n.x));
    expect(cols.size).toBe(3);

    for (const c of layout.connectors) {
      // anchors span exactly the reserved connector band between columns
      expect(c.to.x - c.from.x).toBe(CONNECTOR_SPAN);
    }

    // grandchild centered beside Mid (single-child chains stay aligned)
    const midBox = layout.nodes[1]!;
    const grandBox = layout.nodes[2]!;
    expect(grandBox.y + NODE_H / 2).toBe(midBox.y + NODE_H / 2);
  });

  it("multiple roots are laid out as stacked sibling subtrees", () => {
    const a = withChildren(leaf("A"), [leaf("a1"), leaf("a2")]);
    const b = leaf("B");
    const layout = computeTreeLayout([a, b]);

    expect(layout.nodes).toHaveLength(4);
    // B starts after A's whole span plus the inter-root gap (vertical)
    const aSpan = NODE_H * 2 + H_GAP;
    const bBox = layout.nodes.find((n) => n.id === b.id)!;
    expect(bBox.y).toBe(aSpan + H_GAP);
    // roots share the depth-0 column
    expect(bBox.x).toBe(0);
  });
});

describe("computeTreeLayout — no-overlap invariants", () => {
  it("sibling boxes never intersect; every next column clears the previous", () => {
    const tree = withChildren(leaf("R"), [
      withChildren(leaf("L"), [leaf("L1"), leaf("L2")]),
      leaf("M"),
      withChildren(leaf("Rt"), [leaf("R1")]),
    ]);
    const layout = computeTreeLayout([tree]);

    const byCol = new Map<number, typeof layout.nodes>();
    for (const n of layout.nodes) {
      const col = byCol.get(n.x) ?? [];
      col.push(n);
      byCol.set(n.x, col);
    }
    for (const [, col] of byCol) {
      const sorted = [...col].sort((p, q) => p.y - q.y);
      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i]!.y).toBeGreaterThanOrEqual(
          sorted[i - 1]!.y + NODE_H
        );
      }
    }
    const xs = [...byCol.keys()].sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]! - xs[i - 1]!).toBe(NODE_W + CONNECTOR_SPAN);
    }
  });
});

describe("connectorPath", () => {
  it("emits a cubic bezier through horizontal midpoints", () => {
    const d = connectorPath({ x: 62, y: 100 }, { x: 120, y: 40 });
    expect(d).toBe("M 62 100 C 91 100, 91 40, 120 40");
  });
});

describe("computeTreeLayout — folded widths (P2-06 widthOf)", () => {
  it("default widthOf reproduces the fixed NODE_W stride exactly", () => {
    const root = withChildren(leaf("Root"), [leaf("A")]);
    const layout = computeTreeLayout([root]);
    for (const n of layout.nodes) expect(n.w).toBe(NODE_W);
    expect(layout.width).toBe(NODE_W + CONNECTOR_SPAN + NODE_W + CANVAS_PADDING);
  });

  it("folded nodes stretch to FOLDED_W; anchors follow the wider box", () => {
    const kids = [leaf("A"), leaf("B")];
    const root = withChildren(leaf("Root"), kids);
    const byId = new Map(
      [root, ...kids].map((n) => [n.id, n.id === root.id ? FOLDED_W : NODE_W])
    );
    const layout = computeTreeLayout([root], (id) => byId.get(id) ?? NODE_W);

    const rootBox = layout.nodes[0]!;
    expect(rootBox.w).toBe(FOLDED_W);
    // Children start after the stretched box plus the connector band.
    for (const c of layout.nodes.slice(1)) {
      expect(c.x).toBe(FOLDED_W + CONNECTOR_SPAN);
      expect(c.w).toBe(NODE_W);
    }
    // Anchors span exactly the reserved band from the WIDER edge.
    for (const c of layout.connectors) {
      expect(c.from.x).toBe(rootBox.x + FOLDED_W);
      expect(c.to.x - c.from.x).toBe(CONNECTOR_SPAN);
    }
    expect(layout.width).toBe(
      FOLDED_W + CONNECTOR_SPAN + NODE_W + CANVAS_PADDING
    );
  });

  it("mixed widths keep columns non-overlapping", () => {
    const wide = withChildren(leaf("W"), [leaf("W1")]);
    const narrow = withChildren(leaf("N"), [leaf("N1")]);
    const wideIds = new Set([wide.id]);
    const layout = computeTreeLayout(
      [wide, narrow],
      (id) => (wideIds.has(id) ? FOLDED_W : NODE_W)
    );
    // Depth-1 column starts after the WIDEST depth-0 card.
    const kids = layout.nodes.filter((n) => n.depth === 1);
    for (const k of kids) expect(k.x).toBe(FOLDED_W + CONNECTOR_SPAN);
    const xs = [...new Set(layout.nodes.map((n) => n.x))].sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(
        NODE_W + CONNECTOR_SPAN
      );
    }
  });
});
