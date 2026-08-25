import type { CategoryTreeItem } from "@/types/models";

/**
 * Spatial tree layout math (S04-T05 · PRD FR-CAT-05) — PURE functions, no
 * React/DOM. Golden-tested so connector endpoints provably anchor to node
 * boxes across 1/2/3-tier fixtures and rows never overlap.
 *
 * Model: a tidy vertical org-chart. Every visible node occupies NODE_W ×
 * NODE_H; a subtree's horizontal extent equals its leaf span (parents center
 * over their children); levels stack vertically, reserving CONNECTOR_SPAN
 * between rows for the bezier links.
 */

export interface NodeBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
}

export interface Connector {
  id: string; // `${parentId}->${childId}`
  /** parent bottom-center anchor */
  from: { x: number; y: number };
  /** child top-center anchor */
  to: { x: number; y: number };
}

export interface TreeLayout {
  nodes: NodeBox[];
  connectors: Connector[];
  width: number;
  height: number;
}

export const NODE_W = 156;
export const NODE_H = 62;
export const H_GAP = 28;
export const CONNECTOR_SPAN = 58;
export const CANVAS_PADDING = 24;

interface Measured {
  item: CategoryTreeItem;
  /** horizontal extent of this subtree incl. inter-child gaps */
  span: number;
  y: number;
  children: Measured[];
}

function measure(item: CategoryTreeItem, depth: number): Measured {
  const children = item.children.map((child) => measure(child, depth + 1));
  const childSpan =
    children.length === 0
      ? 0
      : children.reduce((sum, c) => sum + c.span, 0) +
        H_GAP * (children.length - 1);
  return {
    item,
    span: Math.max(NODE_W, childSpan),
    y: depth * (NODE_H + CONNECTOR_SPAN),
    children,
  };
}

/** Bottom-center → top-center cubic bezier path (stitch screen-8 shape). */
export function connectorPath(
  from: Connector["from"],
  to: Connector["to"]
): string {
  const midY = (from.y + to.y) / 2;
  return `M ${from.x} ${from.y} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y}`;
}

/**
 * Compute positions for the given VISIBLE roots. Collapsed subtrees are
 * pruned by the caller — layout treats childless nodes as leaves.
 */
export function computeTreeLayout(
  visibleRoots: readonly CategoryTreeItem[]
): TreeLayout {
  if (visibleRoots.length === 0) {
    return { nodes: [], connectors: [], width: 0, height: 0 };
  }

  const measuredRoots = visibleRoots.map((root) => measure(root, 0));

  const nodes: NodeBox[] = [];
  const links: Array<{ parentId: string; childId: string }> = [];

  // Top-down placement: a subtree renders at [offsetX, offsetX+span);
  // the node centers inside its span; children inherit the same origin.
  const place = (
    m: Measured,
    offsetX: number,
    parentId: string | null
  ): void => {
    const box: NodeBox = {
      id: m.item.id,
      x: offsetX + (m.span - NODE_W) / 2,
      y: m.y,
      w: NODE_W,
      h: NODE_H,
      depth: m.item.depth,
    };
    nodes.push(box);
    if (parentId !== null) links.push({ parentId, childId: box.id });
    let childOffset = offsetX;
    for (const child of m.children) {
      place(child, childOffset, m.item.id);
      childOffset += child.span + H_GAP;
    }
  };

  let rootOffset = 0;
  for (const root of measuredRoots) {
    place(root, rootOffset, null);
    rootOffset += root.span + H_GAP;
  }

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const connectors: Connector[] = links.map(({ parentId, childId }) => {
    const parent = byId.get(parentId)!;
    const child = byId.get(childId)!;
    return {
      id: `${parentId}->${childId}`,
      from: { x: parent.x + NODE_W / 2, y: parent.y + NODE_H },
      to: { x: child.x + NODE_W / 2, y: child.y },
    };
  });

  const maxX = Math.max(...nodes.map((n) => n.x + n.w));
  const maxY = Math.max(...nodes.map((n) => n.y + n.h));
  return {
    nodes,
    connectors,
    width: maxX + CANVAS_PADDING,
    height: maxY + CANVAS_PADDING,
  };
}
