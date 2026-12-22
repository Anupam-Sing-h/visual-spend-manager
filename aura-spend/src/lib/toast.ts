import {
  dismissNotice,
  pushNotice,
  type NoticeOptions,
} from "@/lib/noticeStore";

/**
 * Drop-in replacement for the subset of Sonner's `toast` API the app uses.
 * Calls render through the in-flow NoticeHost (Issue #73 A1) instead of a
 * fixed overlay.
 */
type NoticeToastFn = (message: string, options?: NoticeOptions) => string;

export interface ToastApi extends NoticeToastFn {
  success: NoticeToastFn;
  error: NoticeToastFn;
  info: NoticeToastFn;
  dismiss: (id?: string) => void;
}

export const toast: ToastApi = Object.assign(
  (message: string, options?: NoticeOptions) => pushNotice(message, options),
  {
    success: (message: string, options?: NoticeOptions) =>
      pushNotice(message, { ...options, variant: "success" }),
    error: (message: string, options?: NoticeOptions) =>
      pushNotice(message, { ...options, variant: "error" }),
    info: (message: string, options?: NoticeOptions) =>
      pushNotice(message, { ...options, variant: "info" }),
    dismiss: (id?: string) => dismissNotice(id),
  }
);
