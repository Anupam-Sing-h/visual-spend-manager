"use client";

import { useAppStore } from "@/stores/useAppStore";
import { cn } from "@/lib/cn";

/** Faint heat bands for the ghost preview (aria-hidden decoration). */
const GHOST_BANDS = [
  "heat-band-1",
  "heat-band-1",
  "heat-band-2",
  "heat-band-1",
  "heat-band-3",
  "heat-band-2",
  "heat-band-1",
  "heat-band-2",
  "heat-band-3",
  "heat-band-over",
  "heat-band-2",
  "heat-band-1",
  "heat-band-1",
  "heat-band-2",
] as const;

/**
 * No-budget nudge (PREMIUM_UX_ROADMAP P1-09): a ghost heatmap behind
 * "Set a budget to light up your calendar", with one CTA that reopens
 * onboarding at the budget step. Renders only when the visible month has
 * no budget row — including fresh months for returning users.
 */
export function BudgetGhostCard() {
  const openOnboarding = useAppStore((s) => s.openOnboarding);

  return (
    <section
      aria-label="Set a monthly budget"
      data-testid="budget-ghost"
      className="rounded-card border border-dashed border-hairline bg-card p-card-padding text-center"
    >
      <div
        aria-hidden="true"
        className="mx-auto grid max-w-[220px] grid-cols-7 gap-1 opacity-60"
      >
        {GHOST_BANDS.map((band, i) => (
          <span
            key={i}
            className={cn(
              "aspect-square rounded-md",
              band === "heat-band-over" ? "heat-over" : band
            )}
          />
        ))}
      </div>
      <p className="mt-3 text-title text-text-primary">
        Set a budget to light up your calendar
      </p>
      <p className="mt-1 text-body text-text-secondary">
        The heatmap calibrates to your monthly cap — overspending glows coral.
      </p>
      <button
        type="button"
        data-testid="budget-ghost-cta"
        onClick={openOnboarding}
        className="mt-stack-gap inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 text-body font-semibold text-on-accent shadow-md transition-all active:scale-(--press-scale)"
      >
        Set a budget
      </button>
    </section>
  );
}
