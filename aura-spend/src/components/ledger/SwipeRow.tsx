"use client";

import { useEffect, useRef, useState } from "react";

/** Width of each revealed side action (Edit leading, Delete trailing). */
export const SWIPE_ACTION_PX = 80;
/** Release travel that snaps the row open instead of back shut. */
export const SWIPE_COMMIT_PX = 40;
/** Finger drift below this is a tap, never a drag. */
export const SWIPE_SLOP_PX = 10;

interface SwipeRowProps {
  rowId: string;
  /** Id of the currently open row in this list (null = all shut). */
  openRowId: string | null;
  onOpenChange: (rowId: string | null) => void;
  /** Revealed by swiping right. Rendered only while open or dragging. */
  leadingAction: React.ReactNode;
  /** Revealed by swiping left. Rendered only while open or dragging. */
  trailingAction: React.ReactNode;
  /** Fired once when the row newly snaps open (haptic tick). */
  onReveal?: () => void;
  children: React.ReactNode;
}

interface DragState {
  startX: number;
  startY: number;
  /** Translate the row already rests at (open-side offset, else 0). */
  base: number;
  locked: "x" | "y" | null;
  moved: boolean;
  live: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Pointer-events swipe row (P2-02, ledger-only): swipe left reveals the
 * trailing action (Delete), swipe right the leading one (Edit). Zero
 * dependencies (I12); transform-only motion; the release snap rides the
 * `--dur-quick` / `--ease-out` tokens and dies instantly under the global
 * reduced-motion kill-switch.
 *
 * Gesture hygiene: `touch-pan-y` keeps vertical scrolling native (a
 * vertical lock abandons the drag to the scroller); a horizontal lock
 * claims the gesture; pointercancel and leaving the row revert to the
 * pre-drag snap (a leave NEVER commits); a moved drag suppresses the
 * row's click through capture (same pattern as `useLongPress`). Actions
 * render only while open or dragging, so closed rows add zero tab stops —
 * the row tap → editor path stays the keyboard/AT route.
 */
export function SwipeRow({
  rowId,
  openRowId,
  onOpenChange,
  leadingAction,
  trailingAction,
  onReveal,
  children,
}: SwipeRowProps) {
  const [side, setSide] = useState<-1 | 0 | 1>(0);
  const [dragging, setDragging] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressedRef = useRef(false);
  const sideRef = useRef(side);
  sideRef.current = side;

  const applyTranslate = (px: number) => {
    const el = contentRef.current;
    if (el !== null) el.style.transform = `translateX(${px}px)`;
  };

  // Exclusivity: another row opened, or the list shut us (filter change,
  // scroll, Escape) — snap closed.
  useEffect(() => {
    if (openRowId !== rowId && sideRef.current !== 0) {
      sideRef.current = 0;
      setSide(0);
    }
  }, [openRowId, rowId]);

  const finishDrag = (abandon: boolean) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (drag === null || !drag.moved) return;
    suppressedRef.current = true;
    const next =
      abandon || Math.abs(drag.live) < SWIPE_COMMIT_PX
        ? Math.sign(drag.base)
        : Math.sign(drag.live);
    const nextSide = (next === 0 ? 0 : next > 0 ? 1 : -1) as -1 | 0 | 1;
    if (nextSide !== 0 && sideRef.current === 0) onReveal?.();
    sideRef.current = nextSide;
    setSide(nextSide);
    if (nextSide === 0) {
      if (openRowId === rowId) onOpenChange(null);
    } else {
      onOpenChange(rowId);
    }
  };

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!event.isPrimary) return;
    // A fresh press is a genuine new gesture: only the browser's immediate
    // post-drag ghost click is ever swallowed (see onClickCapture).
    suppressedRef.current = false;
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      base: sideRef.current * SWIPE_ACTION_PX,
      locked: null,
      moved: false,
      live: 0,
    };
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (drag === null) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (drag.locked === null) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_SLOP_PX) return;
      if (Math.abs(dx) <= Math.abs(dy)) {
        // Vertical: abandon to the scroller, keep the pre-drag snap.
        dragRef.current = null;
        return;
      }
      drag.locked = "x";
      drag.moved = true;
      setDragging(true);
    }
    if (drag.locked !== "x") return;
    drag.live = clamp(drag.base + dx, -SWIPE_ACTION_PX, SWIPE_ACTION_PX);
    applyTranslate(drag.live);
  };

  const onClickCapture = (event: React.SyntheticEvent) => {
    if (suppressedRef.current) {
      suppressedRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const open = side !== 0;

  return (
    <div
      data-testid="swipe-row"
      data-row-id={rowId}
      data-side={side}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => finishDrag(false)}
      onPointerCancel={() => finishDrag(true)}
      onPointerLeave={() => {
        if (dragRef.current?.moved === true) finishDrag(true);
      }}
      onClickCapture={onClickCapture}
      className="relative touch-pan-y overflow-hidden select-none"
    >
      {(open || dragging) && (
        <>
          <div className="absolute inset-y-0 left-0 flex">
            {leadingAction}
          </div>
          <div className="absolute inset-y-0 right-0 flex">
            {trailingAction}
          </div>
        </>
      )}
      <div
        ref={contentRef}
        style={
          dragging
            ? undefined
            : {
                transform: `translateX(${side * SWIPE_ACTION_PX}px)`,
                transition: "transform var(--dur-quick) var(--ease-out)",
              }
        }
      >
        {children}
      </div>
    </div>
  );
}
