"use client";

import type { ReactNode } from "react";

interface PageHeaderProps {
  /** Page title (h1). */
  title: string;
  /** Optional caption under the title (e.g. "1 parents · 3 subs"). */
  eyebrow?: string;
  eyebrowTestId?: string;
  /** Month stepper control — always full-width row 2. */
  stepper: ReactNode;
  /** Optional action docked right inside the stepper row (e.g. Export). */
  trailing?: ReactNode;
  /** Optional segmented view switcher — always row 3. */
  tabs?: ReactNode;
  testId?: string;
}

/**
 * Canonical top-level page header (RC6-01 design-consistency system).
 *
 * Every month-scoped destination shares ONE skeleton so spatial memory and
 * thumb geography transfer across tabs:
 *
 *   Row 1: Title (+ optional eyebrow caption)
 *   Row 2: Month stepper, full-width (+ optional trailing action)
 *   Row 3: Segmented view switcher (optional)
 *
 * Internal rhythm is `gap-stack-gap` (12px) — identical to the legacy
 * Reports header (`gap-3`), so conforming screens render pixel-identical
 * spacing. Structure is unified; content stays per-screen (Export only on
 * Reports, search only on Categories). Flat material only (I18); the
 * component adds no blurred surfaces (Two-Material audit unaffected).
 */
export function PageHeader({
  title,
  eyebrow,
  eyebrowTestId,
  stepper,
  trailing,
  tabs,
  testId,
}: PageHeaderProps) {
  return (
    <header data-testid={testId} className="flex flex-col gap-stack-gap">
      <div>
        <h1 className="text-headline text-text-primary">{title}</h1>
        {eyebrow !== undefined && (
          <p
            data-testid={eyebrowTestId}
            className="mt-1 text-label uppercase text-text-secondary"
          >
            {eyebrow}
          </p>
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
