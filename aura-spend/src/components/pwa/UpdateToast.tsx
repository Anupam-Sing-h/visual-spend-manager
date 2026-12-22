"use client";

import { useEffect, useRef } from "react";
import { usePWA } from "@/components/providers/PWAProvider";
import { useAppStore } from "@/stores/useAppStore";

export const UPDATE_TOAST_ID = "auraspend-pwa-update-toast";

/**
 * UpdateToast (Sprint 07 · TECH §9.2 · Invariant I24 · PRD Audit #12).
 *
 * Rules:
 * 1. Prompt mode with explicit user consent: displays an actionable toast when
 *    a waiting service worker is detected.
 * 2. Interaction-state gate: SUPPRESSES/DEFERS the toast if the user is actively
 *    in the QuickLog drawer to prevent interrupting live financial entry.
 * 3. Never auto-reloads without user action.
 */
export function UpdateToast() {
  const { updateAvailable, applyUpdate } = usePWA();
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const isQuickLogActive = activeDrawer?.name === "quick-log";
  const hasShownToastRef = useRef<boolean>(false);

  useEffect(() => {
    if (!updateAvailable) {
      hasShownToastRef.current = false;
      return;
    }

    // Interaction-state gate: suppress while quick-log drawer is open
    if (isQuickLogActive) {
      // Defer toast until drawer closes
      return;
    }
    if (hasShownToastRef.current) return;

    let alive = true;
    void import("@/lib/toast")
      .then(({ toast }) => {
        if (!alive || hasShownToastRef.current) return;
        hasShownToastRef.current = true;

        toast.info("New version available", {
          id: UPDATE_TOAST_ID,
          description: "An update is ready. Reload to apply the latest changes.",
          duration: Infinity,
          action: {
            label: "Update",
            onClick: () => {
              toast.dismiss(UPDATE_TOAST_ID);
              applyUpdate();
            },
          },
          onDismiss: () => {
            // Allowed to dismiss and continue existing session
          },
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [updateAvailable, isQuickLogActive, applyUpdate]);

  return null;
}
