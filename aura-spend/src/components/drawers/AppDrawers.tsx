"use client";

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { useAppStore } from "@/stores/useAppStore";

/**
 * App-wide drawer host (S03-T06 · invariant I21 · P1-09 fix): every drawer
 * is a dynamic import, so none of their code — vaul flows, keypad, forms —
 * enters any route's initial JS graph. The host itself is trivially light.
 *
 * Mounted once in the shell layout (NOT per route): Quick-Log, day detail,
 * the transaction editor, bill detail and the overspend quick-adjust sheet
 * must open from every tab — reports, ledger and categories empty states
 * all deep-link here. Mounting
 * per route left those CTAs flipping store state that nothing rendered.
 *
 * Focus management (a11y): the element that triggered the drawer is
 * captured on open and restored on close (FR-DAY-01 focus-return contract).
 */
const DayDetailDrawer = dynamic(() =>
  import("./DayDetailDrawer").then((m) => m.DayDetailDrawer)
);
const QuickLogDrawer = dynamic(() =>
  import("./QuickLogDrawer").then((m) => m.QuickLogDrawer)
);
const TransactionEditSheet = dynamic(() =>
  import("./TransactionEditSheet").then((m) => m.TransactionEditSheet)
);
const BillDetailDrawer = dynamic(() =>
  import("./BillDetailDrawer").then((m) => m.BillDetailDrawer)
);
const OverspendSheet = dynamic(() =>
  import("./OverspendSheet").then((m) => m.OverspendSheet)
);

export function AppDrawers() {
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const hadDrawerRef = useRef(false);

  useEffect(() => {
    if (activeDrawer !== null) {
      if (!hadDrawerRef.current) {
        // First frame of an open drawer: remember what launched it.
        restoreFocusRef.current =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        hadDrawerRef.current = true;
      }
      return;
    }

    if (hadDrawerRef.current) {
      hadDrawerRef.current = false;
      const trigger = restoreFocusRef.current;
      restoreFocusRef.current = null;
      // Return focus to the originating cell/row/button.
      requestAnimationFrame(() => {
        const target = trigger?.isConnected ? trigger : document.querySelector<HTMLElement>('[data-testid="fab"]');
        target?.focus();
      });
    }
  }, [activeDrawer]);

  return (
    <>
      <DayDetailDrawer />
      <QuickLogDrawer />
      <TransactionEditSheet />
      <BillDetailDrawer />
      <OverspendSheet />
    </>
  );
}
