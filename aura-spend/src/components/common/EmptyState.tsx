"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

interface EmptyStateProps {
  /** Stroke icon (lucide) — D4 forbids emoji/illustrations here. */
  icon: LucideIcon;
  title: string;
  body: string;
  /** Single next-step action (the discovery CTA). */
  actionLabel?: string;
  onAction?: () => void;
  actionTestId?: string;
  testId?: string;
  className?: string;
}

/**
 * Calm empty state (PREMIUM_UX_ROADMAP P1-09 · D4 · FR-X-02): a stroke-icon
 * composition in a soft accent wash, one title, one guidance line, and at
 * most one action that routes the user onward. Flat material only (I18).
 */
export function EmptyState({
  icon: Icon,
  title,
  body,
  actionLabel,
  onAction,
  actionTestId,
  testId,
  className,
}: EmptyStateProps) {
  return (
    <div
      data-testid={testId}
      className={cn(
        "rounded-card border border-hairline bg-card p-card-padding text-center",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent/10"
      >
        <Icon size={22} strokeWidth={1.5} className="text-accent" />
      </span>
      <p className="mt-3 text-title text-text-primary">{title}</p>
      <p className="mt-1 text-body text-text-secondary">{body}</p>
      {actionLabel !== undefined && onAction !== undefined && (
        <button
          type="button"
          data-testid={actionTestId}
          onClick={onAction}
          className="mt-stack-gap inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 text-body font-semibold text-on-accent shadow-md transition-all active:scale-(--press-scale)"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
