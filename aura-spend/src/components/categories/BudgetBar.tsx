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
}

const BAND_FILL_VAR: Record<BudgetBand, string> = {
  under: "var(--tint-mint-fg)",
  near: "var(--tint-amber-fg)",
  over: "var(--tint-coral-fg)",
};

/**
 * Flat budget-health bar (I18 — solid fills + hairline track, zero blur).
 * Band colors come exclusively from the theme's reserved budget-health
 * tokens; "no budget context" renders an inert muted track.
 */
export function BudgetBar({ spentCents, capCents, label }: BudgetBarProps) {
  const progress = budgetProgress(spentCents, capCents);
  const width = `${fillPercent(progress)}%`;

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
      aria-label={`${label}: ${progress.percent}% of monthly budget${
        progress.band === "over" ? " (over budget)" : ""
      }`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, progress.percent!)}
      data-band={progress.band}
      data-testid={`budget-bar-${label}`}
      className="h-1.5 w-full overflow-hidden rounded-full bg-hairline"
    >
      <div
        className="h-full rounded-full transition-[width] duration-300"
        style={{ width, backgroundColor: BAND_FILL_VAR[progress.band] }}
      />
    </div>
  );
}
