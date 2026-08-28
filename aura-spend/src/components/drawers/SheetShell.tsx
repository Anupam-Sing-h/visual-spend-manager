"use client";

import type { ReactNode } from "react";
import { Drawer } from "vaul";
import { cn } from "@/lib/cn";

interface SheetShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Accessible name of the sheet (sr-only Drawer.Title). */
  title: string;
  description?: string;
  children: ReactNode;
  contentClassName?: string;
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
  title,
  description,
  children,
  contentClassName,
}: SheetShellProps) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay
          className="fixed inset-0 z-40"
          style={{ backgroundColor: "var(--scrim)" }}
        />
        <Drawer.Content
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

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
