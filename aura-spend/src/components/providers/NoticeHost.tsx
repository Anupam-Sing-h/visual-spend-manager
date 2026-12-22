"use client";

import { useEffect, useId, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  dismissNotice,
  getActiveOverlayHostId,
  getNotices,
  getServerActiveOverlayHostId,
  getServerNotices,
  registerOverlayHost,
  subscribeNotices,
  type NoticeTone,
} from "@/lib/noticeStore";

const EMPTY_NOTICES: never[] = [];

const TONE_BORDER: Record<NoticeTone, string> = {
  neutral: "border-hairline",
  success: "border-accent/40",
  error: "border-coral/50",
  info: "border-hairline",
};

/**
 * In-flow notice host (Issue #73 A1).
 *
 * The page-scoped host renders below each page header, inside normal page
 * flow, so notices never cover the header's month/week navigation. It is not
 * portaled, so Privacy Shield (A2) can mask its copy with the page subtree.
 *
 * Overlay primitives (SheetShell and the custom modals/drawers) mount a
 * second host with `scope="overlay"` inside their portal. While it is
 * registered with `active`, notices render in that overlay host instead of
 * behind the scrim; when the overlay closes, remaining notices return to the
 * page host for the rest of their duration. Portal-based overlays (SheetShell,
 * CategoryEditDrawer, NodeInspectorSheet, MoveCategorySheet, DeleteGuardSheet)
 * mount their host in a <body> portal, so A2's shared masking layer must cover
 * both host scopes; both carry `data-notice-surface="in-flow"` and render
 * below the app-switcher overlay.
 */
export function NoticeHost({
  className,
  scope = "page",
  active = true,
}: {
  className?: string;
  scope?: "page" | "overlay";
  active?: boolean;
}) {
  const hostId = useId();
  const overlayHostId = scope === "overlay" ? hostId : undefined;

  useEffect(() => {
    if (overlayHostId === undefined || !active) return;
    return registerOverlayHost(overlayHostId);
  }, [overlayHostId, active]);

  const notices = useSyncExternalStore(
    subscribeNotices,
    getNotices,
    getServerNotices
  );
  const activeOverlayHostId = useSyncExternalStore(
    subscribeNotices,
    getActiveOverlayHostId,
    getServerActiveOverlayHostId
  );
  const visibleNotices =
    scope === "overlay"
      ? activeOverlayHostId === hostId
        ? notices
        : EMPTY_NOTICES
      : activeOverlayHostId === null
        ? notices
        : EMPTY_NOTICES;

  // Keep the live region mounted even when empty so screen readers announce
  // additions to an already-present region. `sr-only` takes it out of flow,
  // so an empty host adds no spacing to flex or block parents.
  return (
    <section
      data-testid={scope === "overlay" ? "overlay-notice-host" : "notice-host"}
      data-notice-scope={scope}
      data-notice-surface={
        visibleNotices.length > 0 ? "in-flow" : undefined
      }
      aria-label="Notifications"
      aria-live="polite"
      aria-relevant="additions text"
      aria-atomic="false"
      className={
        visibleNotices.length === 0
          ? "sr-only"
          : cn("flex flex-col gap-2", className)
      }
    >
      {visibleNotices.map((notice) => (
        <div
          key={notice.id}
          data-notice=""
          data-notice-id={notice.id}
          data-notice-tone={notice.tone}
          role={notice.tone === "error" ? "alert" : undefined}
          className={cn(
            "flex items-start gap-2 rounded-card border bg-card p-3 shadow-sm",
            TONE_BORDER[notice.tone]
          )}
        >
          <div className="min-w-0 flex-1">
            <p className="text-body text-text-primary">{notice.message}</p>
            {notice.description !== undefined && notice.description !== "" && (
              <p className="mt-0.5 text-label text-text-secondary">
                {notice.description}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {notice.cancel !== undefined && (
              <button
                type="button"
                onClick={() => {
                  dismissNotice(notice.id);
                  notice.cancel?.onClick();
                }}
                className="min-h-11 rounded-full px-3 text-label font-medium text-text-secondary transition-colors hover:bg-hairline/40"
              >
                {notice.cancel.label}
              </button>
            )}
            {notice.action !== undefined && (
              <button
                type="button"
                onClick={() => {
                  dismissNotice(notice.id);
                  notice.action?.onClick();
                }}
                className="min-h-11 rounded-full px-3 text-label font-semibold text-accent transition-colors hover:bg-hairline/40"
              >
                {notice.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label={`Dismiss notification: ${notice.message}`}
              onClick={() => dismissNotice(notice.id)}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-hairline/40"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
