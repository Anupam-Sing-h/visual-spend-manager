"use client";

import { useEffect, useState } from "react";
import { WifiOff, X } from "lucide-react";
import { usePWA } from "@/components/providers/PWAProvider";

/**
 * OfflinePill (P1-11 · F14).
 *
 * Calm connectivity status: renders nothing while online; when
 * `PWAProvider.isOnline` flips false it shows a single neutral pill —
 * "Offline — everything still works". Deliberately neutral (not coral):
 * offline is a normal state for an offline-first app, not an alarm.
 *
 * Removal (owner request): the pill is transient reassurance, not a
 * permanent badge.
 * - Manual: an X button (44 pt target, `aria-label`) dismisses it.
 * - Automatic: it fades from state after `AUTO_HIDE_MS`.
 * - Either dismissal lasts only for the current offline episode — the next
 *   online→offline transition re-shows it.
 *
 * The pill never steals layout or focus otherwise: fixed above the tab bar /
 * FAB clearance (P0-09), pointer events only on the pill itself, and instant
 * appear/disappear by design (no motion to reduce).
 */
export const OFFLINE_PILL_AUTO_HIDE_MS = 10_000;

export function OfflinePill() {
  const { isOnline } = usePWA();
  const [dismissed, setDismissed] = useState(false);

  // Each fresh offline episode re-arms the pill.
  useEffect(() => {
    if (isOnline) setDismissed(false);
  }, [isOnline]);

  // Automatic removal after a calm beat.
  useEffect(() => {
    if (isOnline || dismissed) return;
    const timer = setTimeout(() => setDismissed(true), OFFLINE_PILL_AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [isOnline, dismissed]);

  if (isOnline || dismissed) return null;

  return (
    <div
      data-testid="offline-pill"
      role="status"
      className="pointer-events-none fixed bottom-28 left-1/2 z-40 -translate-x-1/2 mb-[env(safe-area-inset-bottom)]"
    >
      <span className="pointer-events-auto flex items-center gap-2 rounded-full border border-hairline bg-card py-1.5 pl-3.5 pr-1.5 text-[13px] font-medium text-text-secondary shadow-lg">
        <WifiOff size={15} strokeWidth={2} aria-hidden="true" />
        Offline — 
        everything still works
        <button
          type="button"
          data-testid="offline-pill-dismiss"
          aria-label="Dismiss offline notice"
          onClick={() => setDismissed(true)}
          className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary transition-opacity hover:opacity-70"
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}
