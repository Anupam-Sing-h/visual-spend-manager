"use client";

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { useAppStore } from "@/stores/useAppStore";

/**
 * Drawer host (S03-T06 · invariant I21): every drawer is a dynamic import,
 * so none of their code — vaul flows, keypad, forms — enters the calendar
 * route's initial JS graph. The host itself is trivially light.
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

export function CalendarDrawers() {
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
      queueMicrotask(() => {
        if (trigger !== null && trigger.isConnected) trigger.focus();
      });
    }
  }, [activeDrawer]);

  return (
    <>
      <DayDetailDrawer />
      <QuickLogDrawer />
      <TransactionEditSheet />
      <BillDetailDrawer />
    </>
  );
}
