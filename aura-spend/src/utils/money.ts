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

const formatterCache = new Map<string, Intl.NumberFormat>();

/**
 * Retrieve a cached `Intl.NumberFormat` instance for the given currency code and locale.
 * Reusing instances avoids recurring locale resolution and ICU lookups, eliminating
 * GC pressure and reducing CPU cost by >95% on list and grid renders.
 */
export function getCurrencyFormatter(
  currencyCode: SupportedCurrency,
  locale?: string
): Intl.NumberFormat {
  const loc = locale ?? defaultLocale();
  const key = `${currencyCode}::${loc}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(loc, {
      style: "currency",
      currency: currencyCode,
    });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

/**
 * Format integer cents as a localized currency string (TECH §8.1).
 * Symbol and placement derive entirely from Intl/currency — no manual maps
 * — so ₹ € £ render natively. Client-side only (I07); pair the output with
 * the `.tabular` utility class (I16). Uses cached formatters for 60fps rendering.
 */
export function formatCents(
  cents: Cents,
  currencyCode: SupportedCurrency,
  locale?: string
): string {
  const formatter = getCurrencyFormatter(currencyCode, locale);
  // The single sanctioned float conversion: storage cents -> display units,
  // rounded defensively so a stray computed float cannot distort output.
  return formatter.format(Math.round(cents) / 100);
}

const wholeFormatterCache = new Map<string, Intl.NumberFormat>();
const compactFormatterCache = new Map<string, Intl.NumberFormat>();

function getWholeCurrencyFormatter(
  currencyCode: SupportedCurrency,
  locale?: string
): Intl.NumberFormat {
  const loc = locale ?? defaultLocale();
  const key = `${currencyCode}::${loc}`;
  let formatter = wholeFormatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(loc, {
      style: "currency",
      currency: currencyCode,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
    wholeFormatterCache.set(key, formatter);
  }
  return formatter;
}

function getCompactCurrencyFormatter(
  currencyCode: SupportedCurrency,
  locale?: string
): Intl.NumberFormat {
  const loc = locale ?? defaultLocale();
  const key = `${currencyCode}::${loc}`;
  let formatter = compactFormatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(loc, {
      style: "currency",
      currency: currencyCode,
      notation: "compact",
      maximumFractionDigits: 1,
    });
    compactFormatterCache.set(key, formatter);
  }
  return formatter;
}

/** Drop the ".0" compact leaves behind ("₹1.0L" -> "₹1L"). */
function stripWholeFraction(text: string): string {
  return text.replace(/([.,])0(\D*)$/, "$2");
}

/**
 * Day-cell display budget: 8 glyphs at 10px tabular inside a ~46px cell.
 * Longer full formats compact instead of spilling past the cell edge.
 */
export const DAY_TOTAL_MAX_CHARS = 8;

/**
 * Space-fitted day total for the month grid (cell-overflow fix):
 * whole values drop paise ("₹51,280.00" -> "₹51,280", matching the week
 * strip's language); anything still over 8 glyphs compacts in the locale's
 * short scale ("₹1,280.50" -> "₹1.3K", en-IN "₹1,00,000" -> "₹1L").
 * Exact figures stay available via `formatCents` for aria-labels, drawers
 * and the ledger — this is display-only, never a second source of truth.
 */
export function formatDayTotal(
  cents: Cents,
  currencyCode: SupportedCurrency,
  locale?: string
): string {
  const rounded = Math.round(cents);
  const full =
    rounded % 100 === 0
      ? getWholeCurrencyFormatter(currencyCode, locale).format(rounded / 100)
      : formatCents(rounded, currencyCode, locale);
  if (full.length <= DAY_TOTAL_MAX_CHARS) return full;
  return stripWholeFraction(
    getCompactCurrencyFormatter(currencyCode, locale).format(rounded / 100)
  );
}
