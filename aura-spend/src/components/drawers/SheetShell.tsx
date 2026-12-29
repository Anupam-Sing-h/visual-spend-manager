"use client";

import type { ReactNode } from "react";
import { Drawer } from "vaul";
import { cn } from "@/lib/cn";
import { NoticeHost } from "@/components/providers/NoticeHost";

interface SheetShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Let a nested confirmation consume Escape before modal dismissal. */
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  /** Accessible name of the sheet (sr-only Drawer.Title). */
  title: string;
  description?: string;
  children: ReactNode;
  contentClassName?: string;
  /**
   * Opt-in Vaul snap points (P2-03, Day Detail only). When undefined the
   * sheet keeps today's uncontrolled single-height behavior byte-identical.
   * When set, `fadeFromIndex` (required by Vaul) rides along and dismissal
   * stays enabled so a half sheet can never trap the user.
   */
  snapPoints?: (string | number)[];
  activeSnapPoint?: string | number | null;
  onSnapPointChange?: (snapPoint: string | number | null) => void;
}

/**
 * Liquid Glass bottom-sheet primitive (stitch screens 3/4/5/6 · I18).
 *
 * Exactly ONE backdrop-filter layer per open sheet; the scrim is flat
 * black at 35% (no blur) so stacked-glass depth never exceeds the I19
 * budget. Drag handle + Escape both dismiss (radix dialog underneath);
 * focus is trapped inside while open and restored by the drawer host.
 */
export function SheetShell({
  open,
  onOpenChange,
  onEscapeKeyDown,
  title,
  description,
  children,
  contentClassName,
  snapPoints,
  activeSnapPoint,
  onSnapPointChange,
}: SheetShellProps) {
  // Vaul types snap-vs-plain Roots as a discriminated union: the two
  // variants need separate JSX branches (a conditional prop spread cannot
  // satisfy WithoutFadeFromProps). Empty snap arrays fall back to the
  // uncontrolled single-height sheet.
  const body = (
    <Drawer.Portal>
      <Drawer.Overlay
        className="fixed inset-0 z-40"
        style={{ backgroundColor: "var(--scrim)" }}
      />
      <Drawer.Content
        onEscapeKeyDown={(event) => {
          if (event.target instanceof HTMLElement && event.target.closest("[data-escape-contained]")) {
            event.preventDefault();
          }
          onEscapeKeyDown?.(event);
        }}
        data-testid="sheet-content"
        className={cn(
          "glass-material specular-top safe-bottom fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] max-w-md flex-col overflow-hidden rounded-t-[28px] outline-none",
          contentClassName
        )}
        style={{
          // I19 — GPU isolation for the composited glass surface.
          transform: "translateZ(0)",
          contain: "paint",
          boxShadow: "0 -8px 32px rgba(0, 0, 0, 0.22)",
        }}
      >
        {/* Visually hidden accessible identity (WCAG dialog pattern). */}
        <Drawer.Title className="sr-only">{title}</Drawer.Title>
        {description !== undefined && (
          <Drawer.Description className="sr-only">
            {description}
          </Drawer.Description>
        )}

        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-hairline"
        />

        <NoticeHost
          scope="overlay"
          active={open}
          className="shrink-0 px-container-margin pt-2"
        />

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </Drawer.Content>
    </Drawer.Portal>
  );

  if (
    snapPoints === undefined ||
    snapPoints.length === 0 ||
    onSnapPointChange === undefined
  ) {
    return (
      <Drawer.Root open={open} onOpenChange={onOpenChange}>
        {body}
      </Drawer.Root>
    );
  }
  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      snapPoints={snapPoints}
      activeSnapPoint={activeSnapPoint ?? snapPoints[0] ?? null}
      setActiveSnapPoint={onSnapPointChange}
      fadeFromIndex={snapPoints.length - 1}
    >
      {body}
    </Drawer.Root>
  );
}
