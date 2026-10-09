"use client";

import { Fragment } from "react";
import { formatCents, getCurrencyFormatter, type SupportedCurrency } from "@/utils/money";
import { cn } from "@/lib/cn";

export interface MoneyProps {
  /** Integer cents (I01 — display only, never a second source of truth). */
  cents: number;
  currency: SupportedCurrency;
  /**
   * `"auto"` hides `.00` in summaries; `"exact"` always shows decimals
   * (ledger rows, drawers).
   */
  precision?: "auto" | "exact";
  /** BCP-47 locale override (defaults to the device locale; tests use en-IN). */
  locale?: string;
  /**
   * Cents announced to screen readers. Defaults to the displayed cents;
   * pass the FINAL figure when the display rolls towards it (§7.1: screen
   * readers get final values only).
   */
  srCents?: number;
  className?: string;
  testId?: string;
}

/** True minus (U+2212) — hyphen-minus never reaches the UI (§6). */
function withTrueMinus(text: string): string {
  return text.replace(/-/g, "−");
}

/**
 * Money display (PREMIUM_UX_ROADMAP §6, P1-02). Built on
 * `Intl.NumberFormat.formatToParts`: symbol at 0.8em secondary, integer at
 * inherited weight, decimals at 0.75em secondary, tabular numerals (I16).
 * Screen readers get the exact amount via an sr-only node; the split
 * visual parts are aria-hidden.
 */
export function Money({
  cents,
  currency,
  precision = "auto",
  locale,
  srCents,
  className,
  testId,
}: MoneyProps) {
  const rounded = Math.round(cents);
  const exact = withTrueMinus(formatCents(Math.round(srCents ?? cents), currency, locale));
  const parts = getCurrencyFormatter(currency, locale).formatToParts(rounded / 100);
  const fractionText = parts
    .filter((p) => p.type === "fraction")
    .map((p) => p.value)
    .join("");
  const hideFraction = precision === "auto" && !/[1-9]/.test(fractionText);

  return (
    <span className={cn("tabular", className)} data-testid={testId}>
      <span aria-hidden="true">
        {parts.map((part, i) => {
          if (part.type === "currency") {
            return (
              <span key={i} className="text-[0.8em] text-text-secondary">
                {part.value}
              </span>
            );
          }
          if (part.type === "fraction" || part.type === "decimal") {
            if (hideFraction) return null;
            return (
              <Fragment key={i}>
                <span className="text-[0.75em] text-text-secondary">{withTrueMinus(part.value)}</span>
              </Fragment>
            );
          }
          if (part.type === "minusSign") {
            return <span key={i}>−</span>;
          }
          return <span key={i}>{withTrueMinus(part.value)}</span>;
        })}
      </span>
      <span className="sr-only">{exact}</span>
    </span>
  );
}
