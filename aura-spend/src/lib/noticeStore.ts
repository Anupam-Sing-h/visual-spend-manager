/**
 * In-flow notice store (Issue #73 A1).
 *
 * Sonner painted toasts as a fixed top-center overlay, which sat directly on
 * top of the calendar header's Next month button at 360/390px. Notices now
 * render through NoticeHost in normal page flow below each page header, so
 * actionable notices reserve layout space instead of intercepting header taps.
 *
 * While a modal sheet or custom modal is open, its own in-flow NoticeHost
 * (rendered inside the overlay) displays notices instead of the page host that
 * sits behind the scrim. Notices stay in this store across an overlay close,
 * so a notice raised after the close starts surfaces on the page host.
 *
 * The store is framework-free; only the `@/lib/toast` shim is dynamically
 * imported by call sites, while NoticeHost itself is part of the page shell.
 */

export type NoticeTone = "neutral" | "success" | "error" | "info";

export interface NoticeAction {
  label: string;
  onClick: () => void;
}

export interface NoticeOptions {
  id?: string;
  description?: string;
  /** Milliseconds before auto-dismiss; `Infinity` keeps the notice until dismissed. */
  duration?: number;
  action?: NoticeAction;
  /** Secondary action (Sonner's `cancel` action slot). */
  cancel?: NoticeAction;
  variant?: NoticeTone;
  onAutoClose?: () => void;
  onDismiss?: () => void;
}

export interface Notice {
  id: string;
  message: string;
  description?: string;
  tone: NoticeTone;
  duration: number;
  action?: NoticeAction;
  cancel?: NoticeAction;
  onAutoClose?: () => void;
  onDismiss?: () => void;
}

const DEFAULT_DURATION_MS = 5000;
const EMPTY: Notice[] = [];

let notices: Notice[] = EMPTY;
let nextId = 0;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();
const activeOverlayHosts: string[] = [];

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeNotices(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getNotices(): Notice[] {
  return notices;
}

export function getServerNotices(): Notice[] {
  return EMPTY;
}

/** Id of the topmost open overlay's notice host, or null for page hosts. */
export function getActiveOverlayHostId(): string | null {
  return activeOverlayHosts[activeOverlayHosts.length - 1] ?? null;
}

export function getServerActiveOverlayHostId(): string | null {
  return null;
}

function clearTimer(id: string): void {
  const timer = timers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    timers.delete(id);
  }
}

function removeNotice(id: string, reason: "auto" | "manual"): void {
  const notice = notices.find((candidate) => candidate.id === id);
  if (notice === undefined) return;
  clearTimer(id);
  notices = notices.filter((candidate) => candidate.id !== id);
  emit();
  if (reason === "auto") notice.onAutoClose?.();
  else notice.onDismiss?.();
}

/**
 * Register an open overlay's in-flow notice host. While registered it becomes
 * the surface for notices instead of the page host.
 */
export function registerOverlayHost(hostId: string): () => void {
  activeOverlayHosts.push(hostId);
  emit();
  return () => {
    const index = activeOverlayHosts.lastIndexOf(hostId);
    if (index !== -1) activeOverlayHosts.splice(index, 1);
    emit();
  };
}

export function pushNotice(message: string, options: NoticeOptions = {}): string {
  const id = options.id ?? `notice-${++nextId}`;
  clearTimer(id);

  const duration = options.duration ?? DEFAULT_DURATION_MS;
  const notice: Notice = {
    id,
    message,
    description: options.description,
    tone: options.variant ?? "neutral",
    duration,
    action: options.action,
    cancel: options.cancel,
    onAutoClose: options.onAutoClose,
    onDismiss: options.onDismiss,
  };

  notices = [...notices.filter((candidate) => candidate.id !== id), notice];
  emit();

  if (Number.isFinite(duration) && duration > 0) {
    timers.set(
      id,
      setTimeout(() => {
        timers.delete(id);
        removeNotice(id, "auto");
      }, duration)
    );
  }

  return id;
}

export function dismissNotice(id?: string): void {
  if (id === undefined) {
    for (const notice of [...notices]) removeNotice(notice.id, "manual");
    return;
  }
  removeNotice(id, "manual");
}
