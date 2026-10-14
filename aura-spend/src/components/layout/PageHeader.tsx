"use client";

import type { ReactNode } from "react";

interface PageHeaderProps {
  /**
   * Page title (h1) — regular mode only. In dense mode the month label
   * inside `stepper` is the page h1, so title is omitted.
   */
  title?: string;
  /**
   * Optional count rendered as an inline chip beside the title
   * (e.g. "1 parents · 3 subs"). Inline — never a second row — so
   * Row 1 stays one text line on every screen and header heights
   * match by construction.
   */
  eyebrow?: string;
  eyebrowTestId?: string;
  /** Month stepper control — always full-width row 2. */
  stepper: ReactNode;
  /** Optional action docked right inside the stepper row (e.g. Export). */
  trailing?: ReactNode;
  /** Optional segmented view switcher — always row 3 (row 2 in dense). */
  tabs?: ReactNode;
  testId?: string;
  /**
   * P2-11 density (D8 revised, uniform on all month-scoped screens).
   * Regular keeps the RC6-01 skeleton (title → stepper → tabs). Dense
   * docks the stepper pill into row 1 — its label is the page h1 —
   * saving one row above the content.
   */
  density?: "regular" | "dense";
}

/**
 * Canonical top-level page header (RC6-01 design-consistency system).
 *
 * Every month-scoped destination shares ONE skeleton so spatial memory and
 * thumb geography transfer across tabs:
 *
 *   Row 1: Title (+ optional inline count chip)
 *   Row 2: Month stepper, full-width (+ optional trailing action)
 *   Row 3: Segmented view switcher (optional)
 *
 * Internal rhythm is `gap-stack-gap` (12px) — identical to the legacy
 * Reports header (`gap-3`), so conforming screens render pixel-identical
 * spacing. Structure is unified; content stays per-screen (Export only on
 * Reports, search only on Categories). Flat material only (I18); the
 * component adds no blurred surfaces (Two-Material audit unaffected).
 *
 * P2-11 dense mode renders ONE row (stepper pill + inline chip +
 * trailing) instead of title + stepper rows; tabs stay below. All
 * month-scoped screens use dense uniformly (D8 revised 2026-10-15).
 */
export function PageHeader({
  title,
  eyebrow,
  eyebrowTestId,
  stepper,
  trailing,
  tabs,
  testId,
  density = "regular",
}: PageHeaderProps) {
  // P2-11 dense: the stepper pill (whose label is the page h1) docks
  // into row 1 beside the inline chip + trailing — one row saved.
  if (density === "dense") {
    return (
      <header data-testid={testId} className="flex flex-col gap-stack-gap">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{stepper}</div>
          {eyebrow !== undefined && (
            <span
              data-testid={eyebrowTestId}
              className="inline-flex shrink-0 items-center rounded-full border border-hairline bg-card px-2.5 py-0.5 text-label uppercase tabular text-text-secondary"
            >
              {eyebrow}
            </span>
          )}
          {trailing}
        </div>
        {tabs}
      </header>
    );
  }
  return (
    <header data-testid={testId} className="flex flex-col gap-stack-gap">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h1 className="text-headline text-text-primary">{title}</h1>
        {eyebrow !== undefined && (
          <span
            data-testid={eyebrowTestId}
            className="inline-flex shrink-0 items-center rounded-full border border-hairline bg-card px-2.5 py-0.5 text-label uppercase tabular text-text-secondary"
          >
            {eyebrow}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">{stepper}</div>
        {trailing}
      </div>
      {tabs}
    </header>
  );
}
