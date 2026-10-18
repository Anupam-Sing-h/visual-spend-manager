import type { CategoryTreeItem } from "@/types/models";

/**
 * Spatial tree layout math (S04-T05 · PRD FR-CAT-05) — PURE functions, no
 * React/DOM. Golden-tested so connector endpoints provably anchor to node
 * boxes across 1/2/3-tier fixtures and columns never overlap.
 *
 * Model: a tidy HORIZONTAL (left-to-right) tree. Every visible node occupies
 * NODE_H tall and (via `widthOf`) NODE_W wide — folded nodes may stretch to
 * FOLDED_W; a subtree's vertical extent equals its leaf span (parents
 * center beside their children); depths march rightward, reserving
 * CONNECTOR_SPAN between columns for the bezier links; siblings stack with
 * H_GAP between rows. Transposed from the legacy top-down chart so portrait
 * phones grow along the natural vertical axis instead of overflowing
 * sideways past the viewport.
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
  /** parent right-center anchor */
  from: { x: number; y: number };
  /** child left-center anchor */
  to: { x: number; y: number };
}

export interface TreeLayout {
  nodes: NodeBox[];
  connectors: Connector[];
  width: number;
  height: number;
}

export const NODE_W = 156;
/** Visual width of a folded node card (P2-06): stretches into its (empty,
 *  since folded) connector band so names survive untruncated. Expanded
 *  nodes stay NODE_W. */
export const FOLDED_W = 232;
export const NODE_H = 62;
export const H_GAP = 28;
export const CONNECTOR_SPAN = 58;
export const CANVAS_PADDING = 24;

interface Measured {
  item: CategoryTreeItem;
  /** vertical extent of this subtree incl. inter-child gaps */
  span: number;
  depth: number;
  children: Measured[];
}

/** Per-node card width. Defaults to the fixed NODE_W stride so existing
 *  callers (and goldens) behave exactly as before. */
export type WidthOf = (id: string) => number;

function measure(item: CategoryTreeItem, depth: number): Measured {
  const children = item.children.map((child) => measure(child, depth + 1));
  const childSpan =
    children.length === 0
      ? 0
      : children.reduce((sum, c) => sum + c.span, 0) +
        H_GAP * (children.length - 1);
  return {
    item,
    span: Math.max(NODE_H, childSpan),
    depth,
    children,
  };
}

/** Left-center → right-center cubic bezier path (horizontal tree shape). */
export function connectorPath(
  from: Connector["from"],
  to: Connector["to"]
): string {
  const midX = (from.x + to.x) / 2;
  return `M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`;
}

/**
 * Compute positions for the given VISIBLE roots. Collapsed subtrees are
 * pruned by the caller — layout treats childless nodes as leaves.
 *
 * Columns are variable-width (P2-06): each depth column starts after the
 * widest card of the previous column plus CONNECTOR_SPAN, so folded
 * (wider) cards never overlap neighbours and anchors stay truthful.
 */
export function computeTreeLayout(
  visibleRoots: readonly CategoryTreeItem[],
  widthOf: WidthOf = () => NODE_W
): TreeLayout {
  if (visibleRoots.length === 0) {
    return { nodes: [], connectors: [], width: 0, height: 0 };
  }

  const measuredRoots = visibleRoots.map((root) => measure(root, 0));

  // Widest card per depth across the whole visible forest.
  const colWidths = new Map<number, number>();
  const collect = (m: Measured): void => {
    const w = widthOf(m.item.id);
    if (w > (colWidths.get(m.depth) ?? 0)) colWidths.set(m.depth, w);
    for (const child of m.children) collect(child);
  };
  for (const root of measuredRoots) collect(root);
  const colX = (depth: number): number => {
    let x = 0;
    for (let d = 0; d < depth; d++) {
      x += (colWidths.get(d) ?? NODE_W) + CONNECTOR_SPAN;
    }
    return x;
  };

  const nodes: NodeBox[] = [];
  const links: Array<{ parentId: string; childId: string }> = [];

  // Left-to-right placement: a subtree renders at [offsetY, offsetY+span);
  // the node centers inside its span; children inherit the same origin.
  const place = (
    m: Measured,
    offsetY: number,
    parentId: string | null
  ): void => {
    const w = widthOf(m.item.id);
    const box: NodeBox = {
      id: m.item.id,
      x: colX(m.depth),
      y: offsetY + (m.span - NODE_H) / 2,
      w,
      h: NODE_H,
      depth: m.item.depth,
    };
    nodes.push(box);
    if (parentId !== null) links.push({ parentId, childId: box.id });
    let childOffset = offsetY;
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
      from: { x: parent.x + parent.w, y: parent.y + NODE_H / 2 },
      to: { x: child.x, y: child.y + NODE_H / 2 },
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
