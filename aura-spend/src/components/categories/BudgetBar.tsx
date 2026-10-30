"use client";

import {
  budgetProgress,
  fillPercent,
  type BudgetBand,
} from "@/utils/budgetProgress";

interface BudgetBarProps {
  spentCents: number;
  capCents: number;
  /** Owner name for the accessible label (e.g. "Food & Dining"). */
  label: string;
  /** List position for the 30 ms mount stagger (P2-05, capped at 8). */
  staggerIndex?: number;
}

const BAND_FILL_VAR: Record<BudgetBand, string> = {
  under: "var(--tint-mint-fg)",
  near: "var(--tint-amber-fg)",
  limit: "var(--tint-coral-fg)",
  over: "var(--tint-coral-fg)",
};

/**
 * Flat budget-health bar (I18 — solid fills + hairline track, zero blur).
 * Band colors come exclusively from the theme's reserved budget-health
 * tokens; "no budget context" renders an inert muted track.
 *
 * P2-05 charts motion: the fill mounts from 0 (scaleX, transform-only) and
 * list siblings stagger via an optional `staggerIndex` (30 ms steps, capped
 * at 8). Over-budget shows the overflow INSTEAD of silently clamping: the
 * track stays full coral and an overshoot nub marks the spill, while
 * aria-valuenow/max carry the TRUE percent (P0-05 money-first honesty).
 * The `fillPercent` util itself stays clamped — overflow is presentation
 * only, so the 100%-branch-gated `budgetProgress.ts` is untouched.
 */
export function BudgetBar({ spentCents, capCents, label, staggerIndex }: BudgetBarProps) {
  const progress = budgetProgress(spentCents, capCents);
  const width = `${fillPercent(progress)}%`;
  const truePercent = progress.percent ?? 0;
  const overflows = progress.band === "over" && truePercent > 100;

  if (progress.band === null) {
    return (
      <div
        aria-hidden="true"
        data-band="none"
        data-testid={`budget-bar-${label}`}
        className="h-1.5 w-full overflow-hidden rounded-full bg-hairline"
      />
    );
  }

  return (
    <div
      role="progressbar"
      aria-label={`${label}: ${progress.percent}% of category target${
        progress.band === "over" ? " (over category target)" : progress.band === "limit" ? " (at limit)" : ""
      }`}
      aria-valuemin={0}
      aria-valuemax={Math.max(100, truePercent)}
      aria-valuenow={truePercent}
      data-band={progress.band}
      data-overflow={overflows ? "true" : "false"}
      data-testid={`budget-bar-${label}`}
      className="relative h-1.5 w-full rounded-full bg-hairline"
    >
      <div
        className="chart-fill-x h-full overflow-hidden rounded-full"
        style={{
          width,
          ...(staggerIndex !== undefined
            ? { animationDelay: `${Math.min(staggerIndex, 7) * 30}ms` }
            : null),
        }}
      >
        <div
          className="h-full w-full rounded-full transition-[width] duration-300"
          style={{ backgroundColor: BAND_FILL_VAR[progress.band] }}
        />
      </div>
      {overflows && (
        <span
          aria-hidden="true"
          data-testid={`budget-bar-${label}-overflow`}
          className="absolute top-1/2 -right-0.5 h-2.5 w-1.5 -translate-y-1/2 rounded-full"
          style={{ backgroundColor: BAND_FILL_VAR.over }}
        />
      )}
    </div>
  );
}
