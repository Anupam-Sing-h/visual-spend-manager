"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Crosshair, Expand, FoldVertical, Minus, Plus, Shrink } from "lucide-react";
import type { SupportedCurrency } from "@/utils/money";
import type { CategoryTreeItem, UUID } from "@/types/models";
import { computeTreeLayout, CONNECTOR_SPAN, FOLDED_W, NODE_H, NODE_W } from "./layout";
import { BranchConnector } from "./BranchConnector";
import { TreeNodeRow } from "./TreeNodeRow";
import { NodeInspectorSheet } from "./NodeInspectorSheet";
import {
  collectSpotParentIds,
  computeSpotlightPlan,
} from "./spotlight";
import {
  clampRenderScale,
  DEFAULT_ZOOM_INDEX,
  ZOOM_STEPS,
  zoomAtPoint,
  type ZoomPoint,
} from "./zoom";

interface LinearTreeGraphProps {
  roots: readonly CategoryTreeItem[];
  currency: SupportedCurrency;
  /** Month total for the "% of monthly spend" accessible names. */
  grandSpentCents: number;
  onEditRequest?: (id: UUID) => void;
  onDeleteRequest?: (id: UUID) => void;
}


/**
 * Smallest automatic fit-to-width scale. At 0.5 a 44pt hit zone spans 88
 * layout px — still inside the 90px row pitch, so neighbouring nodes'
 * enlarged targets never overlap. Wider forests pan rather than shrink.
 */
export const MIN_FIT_SCALE = 0.5;

/**
 * Screen 8 — spatial horizontal-tree canvas (S04-T05): flat node cards over
 * an SVG bezier layer, drag-to-pan, zoom steps, tap-to-inspect Liquid Glass
 * drawer. Depths march rightward (parents left, children right) so portrait
 * phones grow along the natural vertical axis; expand/collapse animates via
 * transform/opacity only and honors prefers-reduced-motion (I17); the
 * component lives behind the categories route so its cost never enters
 * other bundles (I21).
 *
 * Expansion model: folded-first — every branch starts COLLAPSED (product
 * direction: calm parent column on entry); `collapsed` holds the ids whose
 * subtrees are folded away, and Reset refolds everything.
 */
export function LinearTreeGraph({
  roots,
  currency,
  grandSpentCents,
  onEditRequest,
  onDeleteRequest,
}: LinearTreeGraphProps) {
  const reduceMotion = useReducedMotion();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  // Folded-first (product direction): branches start collapsed so the
  // initial view is one calm parent column — never the 25-node wall.
  // Auto-applies once per mount when the first live roots land (roots
  // arrive async); later user toggles are never overridden. Layout effect,
  // not a passive one: the fold commits BEFORE the browser paints, so the
  // unfolded forest never flashes for a frame on entry.
  const autoFoldedRef = useRef(false);
  const parentIdsKey = useMemo(
    () => collectParentIds(roots).sort().join(","),
    [roots]
  );
  useLayoutEffect(() => {
    if (!autoFoldedRef.current && parentIdsKey !== "") {
      autoFoldedRef.current = true;
      setCollapsed(new Set(parentIdsKey.split(",")));
    }
  }, [parentIdsKey]);
  const [selectedId, setSelectedId] = useState<UUID | null>(null);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  // Live mirror for the native wheel listener (avoids stale closures).
  const panLiveRef = useRef(pan);
  panLiveRef.current = pan;
  // P2-06 pinch zoom (D11): continuous multiplier composed under the step
  // zoom. Single pointer pans (existing path); two pointers pinch with
  // focal-stable math (zoomAtPoint). No animation — direct manipulation is
  // inherently reduced-motion-safe.
  const [pinch, setPinch] = useState(1);
  const pointersRef = useRef(new Map<number, ZoomPoint>());
  const pinchBaseRef = useRef<{
    dist: number;
    scale: number;
    pan: ZoomPoint;
    focal: ZoomPoint;
  } | null>(null);
  const panRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  // P2-06 folded stretch: parents render FOLDED_W wide so names survive
  // untruncated — folded AND expanded alike (owner call: expanding must
  // never shrink the card). Read from the UNPRUNED forest (pruning wipes
  // children) and thread through layout's widthOf so anchors + fit-scale
  // stay truthful.
  const parentIdSet = useMemo(
    () => new Set(collectParentIds(roots)),
    [roots]
  );
  const widthOf = useMemo(
    () => (id: string) => (parentIdSet.has(id) ? FOLDED_W : NODE_W),
    [parentIdSet]
  );

  // P2-06 collapse exit: CSS-only closing state mirroring the Categories
  // search precedent (no AnimatePresence — same chunk, same ~2.5KB reason).
  // `collapsed` takes its TARGET immediately; `closingParents` keeps those
  // parents rendered open (inert, fading toward the parent) for CLOSING_MS
  // before the commit clears the set and the subtree unmounts. One
  // generation id guards all timers so rapid toggles/Resets can never
  // strand nodes. Instant under reduced motion. NOTE: this ends the old
  // synchronous-prune contract — collapse assertions must poll with
  // waitFor, never synchronously.
  const CLOSING_MS = 120;
  const [closingParents, setClosingParents] = useState<ReadonlySet<string>>(new Set());
  const closingRef = useRef<ReadonlySet<string>>(new Set());
  const cascadeDelaysRef = useRef<ReadonlyMap<string, number>>(new Map());
  const [cascadeDelays, setCascadeDelays] = useState<ReadonlyMap<string, number>>(new Map());
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeGeneration = useRef(0);
  useEffect(() => {
    const timer = closeTimer.current;
    return () => {
      if (timer !== null) clearTimeout(timer);
    };
  }, []);

  function commitClosing(gen: number): void {
    if (closeGeneration.current !== gen) return;
    closingRef.current = new Set();
    setClosingParents(new Set());
    cascadeDelaysRef.current = new Map();
    setCascadeDelays(new Map());
  }

  function scheduleCloseParents(
    ids: ReadonlySet<string>,
    delays?: ReadonlyMap<string, number>
  ): void {
    if (ids.size === 0) return;
    const gen = closeGeneration.current + 1;
    closeGeneration.current = gen;
    closingRef.current = ids;
    setClosingParents(ids);
    const table = delays ?? new Map();
    cascadeDelaysRef.current = table;
    setCascadeDelays(table);
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    let maxDelay = 0;
    for (const d of table.values()) maxDelay = Math.max(maxDelay, d);
    closeTimer.current = setTimeout(() => commitClosing(gen), CLOSING_MS + maxDelay);
  }

  /** Visible descendants of a parent in the CURRENT visible forest. */
  function visibleDescendants(parentId: string, forest: CategoryTreeItem[]): string[] {
    const parent = findIn(forest, parentId);
    if (parent === null) return [];
    const ids: string[] = [];
    const walk = (nodes: readonly CategoryTreeItem[]): void => {
      for (const n of nodes) {
        ids.push(n.id);
        walk(n.children);
      }
    };
    walk(parent.children);
    return ids;
  }

  const visibleRoots = useMemo(() => {
    if (closingParents.size === 0) return pruneCollapsed(roots, collapsed);
    const stillOpen = new Set(collapsed);
    for (const id of closingParents) stillOpen.delete(id);
    return pruneCollapsed(roots, stillOpen);
  }, [roots, collapsed, closingParents]);
  // Descendants currently riding a closing exit (for row data-state/delay).
  const closingDescendants = useMemo(() => {
    const ids = new Set<string>();
    for (const parentId of closingParents) {
      for (const d of visibleDescendants(parentId, visibleRoots)) ids.add(d);
    }
    return ids;
  }, [closingParents, visibleRoots]);
  const layout = useMemo(
    () => computeTreeLayout(visibleRoots, widthOf),
    [visibleRoots, widthOf]
  );

  // Inspector reads the UNPRUNED forest: folding is a canvas concern, so
  // a collapsed parent still reveals its children + rollups here.
  const selected =
    selectedId !== null ? findIn(roots, selectedId) : null;

  // Ancestor chain of the selection (selected + every parent up to its
  // root): the whole lineage glows accent so the eye can trace a deep
  // pick back to its parent at a glance. Siblings stay hairline.
  const lineage = useMemo(
    () => (selectedId === null ? null : collectLineage(roots, selectedId)),
    [roots, selectedId]
  );

  // The canvas hugs short forests (480 floor) and grows with tall ones up
  // to 560. Default is MINIMIZED (owner call, 300px): compact by default,
  // Expand reveals the full forest. Always starts minimized on every visit
  // (no persistence: predictable, one tap to expand). Content stays mounted
  // in both states.
  const MINIMIZED_H = 300;
  const [canvasCollapsed, setCanvasCollapsed] = useState(true);
  const canvasHeight = canvasCollapsed
    ? MINIMIZED_H
    : Math.min(560, Math.max(480, layout.height || 480));

  // P2-06 spotlight ("show me the damage"): auto-expands exactly the
  // over-budget paths (category ladder, ratio > 1), dims the rest, pans to
  // the first offender. Own overlay on top of `collapsed`: off restores the
  // snapshot, so user folds are never destroyed. Off by default (the
  // lineage test locks the undimmed calm entry).
  const [spotOn, setSpotOn] = useState(false);
  const spotPrevRef = useRef<ReadonlySet<string> | null>(null);
  const spotPlan = useMemo(() => computeSpotlightPlan(roots), [roots]);
  const spotKeep = spotOn ? spotPlan.keepIds : null;

  function applyCollapseTarget(target: ReadonlySet<string>): void {
    const freshParents = [...target].filter(
      (id) => !collapsed.has(id) && !closingRef.current.has(id)
    );
    setCollapsed(target);
    if (!reduceMotion && freshParents.length > 0) {
      scheduleCloseParents(new Set(freshParents));
    }
  }

  function setSpotlight(on: boolean): void {
    if (on) {
      spotPrevRef.current = collapsed;
      const target = new Set<string>();
      for (const id of collectSpotParentIds(roots)) {
        if (!spotPlan.keepIds.has(id)) target.add(id);
      }
      applyCollapseTarget(target);
      setSpotOn(true);
    } else {
      applyCollapseTarget(
        spotPrevRef.current ?? new Set(collectParentIds(roots))
      );
      spotPrevRef.current = null;
      setSpotOn(false);
    }
  }

  const spotTargetId = spotOn ? (spotPlan.overIds[0] ?? null) : null;

  // Fit-to-width: 1× always shows both columns fully on any phone, so
  // children are never clipped behind the canvas edge and nobody needs
  // the zoom-out button just to see them. The ± steps multiply around
  // the fit; measured once per resize, 1 in tests (no ResizeObserver).
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  useEffect(() => {
    const el = canvasRef.current;
    if (el === null || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry !== undefined) setCanvasWidth(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Floored at MIN_FIT_SCALE: below it the ≥44pt hit zones TreeNodeRow
  // projects (44px / --tree-scale) would overlap the next row's node
  // (row pitch NODE_H + H_GAP = 90 layout px), so deeper forests pan instead.
  const fitScale =
    canvasWidth > 0 && layout.width > 0
      ? Math.max(MIN_FIT_SCALE, Math.min(1, (canvasWidth - 8) / layout.width))
      : 1;
  // D11 bounds apply to the effective scale, not the pinch multiplier.
  // A narrow fitted canvas may need a multiplier >1.5 to reach 1.5×.
  const baseScale = fitScale * ZOOM_STEPS[zoomIndex]!;
  const renderScale =
    Math.round(clampRenderScale(baseScale * pinch) * 1e4) /
    1e4;
  const scaleLiveRef = useRef(renderScale);
  scaleLiveRef.current = renderScale;
  const baseScaleLiveRef = useRef(baseScale);
  baseScaleLiveRef.current = baseScale;

  const applyGestureZoom = useCallback((scale: number, nextPan: ZoomPoint): void => {
    scaleLiveRef.current = scale;
    panLiveRef.current = nextPan;
    setPinch(scale / baseScaleLiveRef.current);
    setPan(nextPan);
  }, []);

  // Spotlight camera: pan to the first offender once layout + scale settle.
  useEffect(() => {
    if (!spotOn || spotTargetId === null) return;
    const box = layout.nodes.find((n) => n.id === spotTargetId);
    if (box === undefined) return;
    setPan({
      x: -box.x * renderScale + 24,
      y: -box.y * renderScale + canvasHeight / 2 - NODE_H / 2,
    });
  }, [spotOn, spotTargetId, layout, renderScale, canvasHeight]);

  function resetPinch(): void {
    setPinch(1);
    pinchBaseRef.current = null;
    pointersRef.current.clear();
  }

  function toggle(id: string): void {
    if (closingRef.current.has(id)) {
      // Reopen mid-exit: rescue the parent, its subtree stays mounted.
      const next = new Set(closingRef.current);
      next.delete(id);
      closingRef.current = next;
      setClosingParents(next);
      setCollapsed((prev) => {
        if (!prev.has(id)) return prev;
        const healed = new Set(prev);
        healed.delete(id);
        return healed;
      });
      return;
    }
    if (collapsed.has(id)) {
      // Expand: instant (the mount entrance animates).
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      return;
    }
    // Collapse: set the target now, exit the open subtree (instant under
    // reduced motion).
    setCollapsed((prev) => new Set(prev).add(id));
    if (!reduceMotion) scheduleCloseParents(new Set([id]));
  }

  function pinchDist(): number {
    const [a, b] = [...pointersRef.current.values()];
    if (a === undefined || b === undefined) return 0;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function pinchFocal(): ZoomPoint {
    const [a, b] = [...pointersRef.current.values()];
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((a?.x ?? 0) + (b?.x ?? 0)) / 2 - rect.left,
      y: ((a?.y ?? 0) + (b?.y ?? 0)) / 2 - rect.top,
    };
  }

  function onPointerDown(e: React.PointerEvent): void {
    if ((e.target as HTMLElement).closest("button")) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      // Second finger lands: freeze pan, snapshot the pinch baseline so the
      // gesture opens without a lurch.
      dragState.current = null;
      pinchBaseRef.current = {
        dist: pinchDist(),
        scale: scaleLiveRef.current,
        pan: panLiveRef.current,
        focal: pinchFocal(),
      };
      return;
    }
    if (pointersRef.current.size !== 1) return;
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: panLiveRef.current.x,
      baseY: panLiveRef.current.y,
    };
    panRef.current?.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent): void {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const base = pinchBaseRef.current;
    if (pointersRef.current.size === 2 && base !== null && base.dist > 0) {
      const focal = pinchFocal();
      const next = zoomAtPoint({
        scale: base.scale,
        pan: base.pan,
        focal: base.focal,
        factor: pinchDist() / base.dist,
      });
      // Follow midpoint travel as well as spreading, from one fixed baseline.
      applyGestureZoom(next.scale, {
        x: next.pan.x + focal.x - base.focal.x,
        y: next.pan.y + focal.y - base.focal.y,
      });
      return;
    }
    const d = dragState.current;
    if (!d) return;
    setPan({
      x: d.baseX + (e.clientX - d.startX),
      y: d.baseY + (e.clientY - d.startY),
    });
  }

  function evictPointer(e: React.PointerEvent): void {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchBaseRef.current = null;
    if (pointersRef.current.size === 1) {
      // Rebase the surviving finger so release never jumps.
      const [survivor] = [...pointersRef.current.values()];
      dragState.current = {
        startX: survivor!.x,
        startY: survivor!.y,
        baseX: panLiveRef.current.x,
        baseY: panLiveRef.current.y,
      };
    } else if (pointersRef.current.size === 0) {
      dragState.current = null;
    }
  }

  function endDrag(e?: React.PointerEvent): void {
    if (e !== undefined) {
      evictPointer(e);
      return;
    }
    dragState.current = null;
  }

  // Trackpad pinch (ctrl/meta + wheel) shares the zoomAtPoint core, anchored
  // at the cursor. Native non-passive listener: React onWheel is passive
  // and cannot preventDefault the page zoom-scroll. Plain wheel passes
  // through untouched.
  useEffect(() => {
    const el = canvasRef.current;
    if (el === null) return;
    const onWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const next = zoomAtPoint({
        scale: scaleLiveRef.current,
        pan: panLiveRef.current,
        focal: { x: e.clientX - rect.left, y: e.clientY - rect.top },
        factor: Math.exp(-e.deltaY * 0.01),
      });
      applyGestureZoom(next.scale, next.pan);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyGestureZoom]);

  function resetZoom(): void {
    resetPinch();
    setZoomIndex(DEFAULT_ZOOM_INDEX);
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Counts live in the PageHeader chip — no duplicate stats line here.
          Sticky (owner call): spotlight + zoom stay reachable while the
          forest scrolls beneath on small screens. Solid canvas bg — no
          new material. */}
      <div
        data-testid="tree-toolbar"
        className="sticky top-0 z-20 -mx-1 bg-canvas px-1 py-1"
      >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          data-testid="tree-spotlight"
          aria-pressed={spotOn}
          disabled={spotPlan.overIds.length === 0}
          title={
            spotPlan.overIds.length === 0
              ? "No over-target paths — all clear"
              : spotOn
                ? `Showing ${spotPlan.overIds.length} over-target ${
                    spotPlan.overIds.length === 1 ? "path" : "paths"
                  }. Activate to restore your folds.`
                : `Show ${spotPlan.overIds.length} over-target ${
                    spotPlan.overIds.length === 1 ? "path" : "paths"
                  }`
          }
          onClick={() => setSpotlight(!spotOn)}
          className="flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-card px-3 text-body text-text-secondary transition-colors hover:text-text-primary disabled:opacity-40"
        >
          <Crosshair size={16} strokeWidth={1.5} aria-hidden="true" />
          {spotOn ? `Showing ${spotPlan.overIds.length}` : "Spotlight"}
        </button>
        <div className="flex items-center gap-1">
          <div
            role="group"
            aria-label="Canvas zoom"
            className="flex items-center rounded-full border border-hairline bg-card"
          >
            <button
              type="button"
              aria-label="Zoom out"
              data-testid="zoom-out"
              disabled={zoomIndex === 0}
              onClick={() => {
                resetPinch();
                setZoomIndex((i) => Math.max(0, i - 1));
              }}
              className="flex h-11 w-11 items-center justify-center rounded-l-full text-text-primary disabled:opacity-40"
            >
              <Minus size={16} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              aria-label={`Reset zoom to ${ZOOM_STEPS[DEFAULT_ZOOM_INDEX]! * 100} percent`}
              data-testid="zoom-percent"
              onClick={resetZoom}
              className="min-h-11 min-w-11 px-1 text-body tabular text-text-secondary transition-colors hover:text-text-primary"
            >
              {Math.round(renderScale * 100)}%
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              data-testid="zoom-in"
              disabled={zoomIndex === ZOOM_STEPS.length - 1}
              onClick={() => {
                resetPinch();
                setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1));
              }}
              className="flex h-11 w-11 items-center justify-center rounded-r-full text-text-primary disabled:opacity-40"
            >
              <Plus size={16} strokeWidth={1.5} />
            </button>
          </div>
          <button
            type="button"
            aria-label="Refold all"
            data-testid="zoom-reset"
            onClick={() => {
              setZoomIndex(DEFAULT_ZOOM_INDEX);
              setPan({ x: 0, y: 0 });
              resetPinch();
              setSpotOn(false);
              spotPrevRef.current = null;
              const allParents = new Set(collectParentIds(roots));
              if (reduceMotion) {
                setCollapsed(allParents);
                return;
              }
              // Domino fold (P2-06): expanded parents cascade leaves-inward
              // with per-depth delays, then a single commit refolds all.
              const expanded = [...allParents].filter(
                (id) => !collapsed.has(id) && !closingRef.current.has(id)
              );
              if (expanded.length === 0) {
                setCollapsed(allParents);
                return;
              }
              const depthOf = new Map<string, number>();
              const walkDepth = (
                nodes: readonly CategoryTreeItem[],
                depth: number
              ): void => {
                for (const n of nodes) {
                  depthOf.set(n.id, depth);
                  walkDepth(n.children, depth + 1);
                }
              };
              walkDepth(roots, 0);
              const parentDelays = cascadeDelaysFor(expanded, depthOf);
              const delays = new Map<string, number>();
              for (const id of expanded) {
                const delay = parentDelays.get(id) ?? 0;
                for (const d of visibleDescendants(id, visibleRoots)) {
                  delays.set(d, Math.max(delays.get(d) ?? 0, delay));
                }
              }
              setCollapsed(allParents);
              scheduleCloseParents(new Set(expanded), delays);
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-card text-text-primary"
          >
            <FoldVertical size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>
      </div>

      <div
        ref={canvasRef}
        data-testid="tree-canvas"
        data-no-swipe="true"
        role="tree"
        aria-label="Category tree"
        aria-orientation="horizontal"
        className="relative overflow-hidden rounded-card border border-hairline bg-card select-none touch-none"
        style={{ height: canvasHeight }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          data-testid="tree-canvas-toggle"
          aria-expanded={!canvasCollapsed}
          aria-label={canvasCollapsed ? "Expand canvas" : "Collapse canvas"}
          title={canvasCollapsed ? "Expand canvas" : "Collapse canvas"}
          onClick={() => setCanvasCollapsed((v) => !v)}
          className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-card/95 text-text-secondary transition-colors hover:text-text-primary"
        >
          {canvasCollapsed ? (
            <Expand size={16} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Shrink size={16} strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>
        {canvasCollapsed && (
          <span
            aria-hidden="true"
            data-testid="tree-canvas-fade"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-16 bg-gradient-to-t from-card to-transparent"
          />
        )}
        <div
          ref={panRef}
          data-testid="tree-pan-layer"
          className="absolute left-0 top-0 origin-top-left touch-none"
          style={{
            width: layout.width || "100%",
            height: layout.height || "100%",
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${renderScale})`,
            transition: reduceMotion ? "none" : undefined,
            // Consumed by TreeNodeRow hit zones: they grow by 1/scale so a
            // fitted (shrunken) canvas still yields ≥44pt touch targets.
            ["--tree-scale" as string]: renderScale,
          }}
        >
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            width={layout.width}
            height={layout.height}
          >
          {layout.connectors.map((c) => {
            const [fromId, toId] = c.id.split("->");
            return (
              <BranchConnector
                key={c.id}
                connector={c}
                active={isActiveEdge(c, lineage)}
                dimmed={
                  spotKeep !== null &&
                  !(spotKeep.has(fromId!) && spotKeep.has(toId!))
                }
              />
            );
          })}
        </svg>

          {(() => {
            // Sibling order per parent for the capped entrance stagger.
            const siblingIndex = new Map<string, number>();
            const seenParents = new Map<string, number>();
            for (const c of layout.connectors) {
              const [parentId] = c.id.split("->");
              const n = seenParents.get(parentId!) ?? 0;
              siblingIndex.set(c.id.split("->")[1]!, n);
              seenParents.set(parentId!, n + 1);
            }
            layout.nodes
              .filter((box) => box.depth === 0)
              .forEach((box, i) => siblingIndex.set(box.id, i));
            return layout.nodes.map((box) => {
              const item = findIn(visibleRoots, box.id)!;
              const original = findIn(roots, box.id);
              const childCount = original?.children.length ?? 0;
              const isFolded = collapsed.has(box.id) && childCount > 0;
              return (
                <TreeNodeRow
                  key={box.id}
                  item={original ?? item}
                  x={box.x}
                  y={box.y}
                  w={box.w}
                  selected={box.id === selectedId}
                  expanded={!collapsed.has(box.id)}
                  hasChildren={childCount > 0}
                  folded={isFolded}
                  childCount={childCount}
                  staggerIndex={siblingIndex.get(box.id) ?? 0}
                  enterDx={box.depth === 0 ? -10 : -CONNECTOR_SPAN}
                  closing={closingDescendants.has(box.id)}
                  cascadeDelay={cascadeDelays.get(box.id) ?? 0}
                  dimmed={spotKeep !== null && !spotKeep.has(box.id)}
                  spendSharePercent={
                    grandSpentCents > 0
                      ? Math.round(
                          (item.totalMonthlySpentCents / grandSpentCents) * 100
                        )
                      : null
                  }
                  currency={currency}
                  onSelect={() => setSelectedId(box.id)}
                  onToggleExpand={() => toggle(box.id)}
                />
              );
            });
          })()}
        </div>

        {visibleRoots.length === 0 && (
          <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-body text-text-secondary">
            No categories to chart yet — create one from the List tab.
          </p>
        )}
      </div>

      {selected && (
        <NodeInspectorSheet
          item={selected}
          currency={currency}
          onClose={() => setSelectedId(null)}
          onEdit={() => {
            onEditRequest?.(selected.id);
            setSelectedId(null);
          }}
          onDelete={() => {
            onDeleteRequest?.(selected.id);
            setSelectedId(null);
          }}
          readOnly={selected.systemKey !== undefined}
        />
      )}
    </div>
  );
}

/** An edge glows when both ends sit on the selected lineage. */
function isActiveEdge(
  c: { id: string },
  lineage: ReadonlySet<string> | null
): boolean {
  if (lineage === null) return false;
  const [fromId, toId] = c.id.split("->");
  return lineage.has(fromId) && lineage.has(toId);
}

/** Selected id plus every ancestor up to its root (empty when absent). */
function collectLineage(
  roots: readonly CategoryTreeItem[],
  selectedId: UUID
): ReadonlySet<string> {
  const chain: string[] = [];
  if (findPath(roots, selectedId, chain)) return new Set(chain);
  return new Set();
}

function findPath(
  nodes: readonly CategoryTreeItem[],
  id: UUID,
  trail: string[]
): boolean {
  for (const n of nodes) {
    trail.push(n.id);
    if (n.id === id) return true;
    if (findPath(n.children, id, trail)) return true;
    trail.pop();
  }
  return false;
}

function pruneCollapsed(
  roots: readonly CategoryTreeItem[],
  collapsed: ReadonlySet<string>
): CategoryTreeItem[] {
  return roots.map((root) => {
    if (collapsed.has(root.id)) return { ...root, children: [] };
    return { ...root, children: pruneCollapsed(root.children, collapsed) };
  });
}

/** Ids of every node that owns children — the folded-first default set. */
function collectParentIds(roots: readonly CategoryTreeItem[]): string[] {
  const ids: string[] = [];
  const walk = (nodes: readonly CategoryTreeItem[]): void => {
    for (const n of nodes) {
      if (n.children.length > 0) ids.push(n.id);
      walk(n.children);
    }
  };
  walk(roots);
  return ids;
}

function findIn(
  nodes: readonly CategoryTreeItem[],
  id: UUID
): CategoryTreeItem | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const hit = findIn(n.children, id);
    if (hit) return hit;
  }
  return null;
}

/**
 * Domino-fold cascade delays (P2-06): expanded parents close leaves-inward
 * at 40 ms per depth step, deepest first. Pure for unit-testing; the Reset
 * handler fans parent delays onto descendant rows.
 */
export function cascadeDelaysFor(
  expandedIds: readonly string[],
  depthOf: ReadonlyMap<string, number>
): ReadonlyMap<string, number> {
  const delays = new Map<string, number>();
  if (expandedIds.length === 0) return delays;
  const maxDepth = Math.max(
    ...expandedIds.map((id) => depthOf.get(id) ?? 0)
  );
  for (const id of expandedIds) {
    delays.set(id, (maxDepth - (depthOf.get(id) ?? 0)) * 40);
  }
  return delays;
}
