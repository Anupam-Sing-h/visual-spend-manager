import type { Cents } from "@/types/models";

/**
 * Money engine (TECH §8.1 · invariants I01/I07/I16).
 *
 * The ONLY doorway between human-entered amounts and stored integer cents,
 * and between stored cents and displayed currency. User input never touches
 * float parsing: `parseAmountToCents` folds ASCII digits arithmetically, so
 * the intake path is free of float-parsing calls entirely.
 */

/** Keypad grammar: 1–9 integer digits plus an optional , or . decimal part. */
const KEYPAD_PATTERN = /^\d{1,9}(?:[.,]\d{0,2})?$/;

/**
 * Parse a keypad amount string into integer cents.
 * `"42" -> 4200` · `"42.5" -> 4250` · `"42,55" -> 4255` · `"0.05" -> 5`.
 *
 * Anything outside the keypad grammar (empty, >9 integer digits, a third
 * decimal, signs, stray symbols) yields `null` so callers can keep the
 * save action disabled. Returns `null` rather than throwing: invalid
 * keypad state is a normal UI condition, not an exceptional one.
 */
export function parseAmountToCents(input: string): number | null {
  if (typeof input !== "string") return null;

  const candidate = input.trim();
  if (!KEYPAD_PATTERN.test(candidate)) return null;

  const normalized = candidate.replace(",", ".");
  const separatorAt = normalized.indexOf(".");
  const hasFraction = separatorAt >= 0;
  const intPart = hasFraction ? normalized.slice(0, separatorAt) : normalized;
  const fracRaw = hasFraction ? normalized.slice(separatorAt + 1) : "";
  // pad right to exactly two places ("5" -> "50", "" -> "00")
  const fracPart = (fracRaw + "00").slice(0, 2);

  // exact digit folding — safe for any value the grammar admits
  let whole = 0;
  for (const ch of intPart) whole = whole * 10 + (ch.charCodeAt(0) - 48);

  return whole * 100 + (fracPart.charCodeAt(0) - 48) * 10 + (fracPart.charCodeAt(1) - 48);
}

export type SupportedCurrency = "USD" | "EUR" | "GBP" | "INR";

function defaultLocale(): string {
  if (typeof navigator === "undefined") return "en-US";
  return navigator.language || "en-US";
}

/**
 * Format integer cents as a localized currency string (TECH §8.1).
 * Symbol and placement derive entirely from Intl/currency — no manual maps
 * — so ₹ € £ render natively. Client-side only (I07); pair the output with
 * the `.tabular` utility class (I16).
 */
export function formatCents(
  cents: Cents,
  currencyCode: SupportedCurrency,
  locale?: string
): string {
  const formatter = new Intl.NumberFormat(locale ?? defaultLocale(), {
    style: "currency",
    currency: currencyCode,
  });
  // The single sanctioned float conversion: storage cents -> display units,
  // rounded defensively so a stray computed float cannot distort output.
  return formatter.format(Math.round(cents) / 100);
}
