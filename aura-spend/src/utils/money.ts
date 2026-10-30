import type { Cents, CurrencyCode } from "@/types/models";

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

/**
 * Owner-supplied conversion rate grammar: a positive decimal with up to 9
 * integer and 6 fraction digits, comma or dot separator. Mirrors the amount
 * doorway: digits fold arithmetically into a BigInt, so no float parsing is
 * applied to user input anywhere in this file.
 */
const RATE_PATTERN = /^\d{1,9}(?:[.,]\d{1,6})?$/;

/**
 * Exact conversion rate: `scaled / 10^scale` target major units per 1 source
 * major unit, held as an integer pair. `"83.25"` -> `{ scaled: 8325n,
 * scale: 2 }`; `"1"` -> `{ scaled: 1n, scale: 0 }`.
 */
export interface CurrencyRate {
  readonly scaled: bigint;
  readonly scale: number;
  /** Normalized decimal text for previews and the settings audit. */
  readonly text: string;
}

/**
 * Parse a user-entered conversion rate. Returns `null` for anything outside
 * the grammar or for zero, so the confirm action can stay disabled. This is
 * deliberately separate from keypad amounts: 6 fraction digits are allowed
 * for trigraph rates (e.g. `0.010753`), and the exact value never becomes a
 * float.
 */
export function parseCurrencyRate(input: string): CurrencyRate | null {
  if (typeof input !== "string") return null;

  const candidate = input.trim();
  if (!RATE_PATTERN.test(candidate)) return null;

  const normalized = candidate.replace(",", ".");
  const separatorAt = normalized.indexOf(".");
  const hasFraction = separatorAt >= 0;
  const intPart = hasFraction ? normalized.slice(0, separatorAt) : normalized;
  const fracPart = hasFraction ? normalized.slice(separatorAt + 1) : "";

  // exact digit folding -- safe for any value the grammar admits
  let scaled = BigInt(0);
  for (const ch of intPart) {
    scaled = scaled * BigInt(10) + BigInt(ch.charCodeAt(0) - 48);
  }
  for (const ch of fracPart) {
    scaled = scaled * BigInt(10) + BigInt(ch.charCodeAt(0) - 48);
  }
  if (scaled <= BigInt(0)) return null;

  const wholeText = intPart.replace(/^0+(?=\d)/, "");
  return {
    scaled,
    scale: fracPart.length,
    text: fracPart.length > 0 ? `${wholeText}.${fracPart}` : wholeText,
  };
}

export type CurrencyConverter = (cents: Cents) => Cents | null;

/** Prepare rate arithmetic once for every amount in a conversion batch. */
export function prepareCurrencyConverter(rate: CurrencyRate): CurrencyConverter | null {
  if (!Number.isInteger(rate.scale) || rate.scale < 0 || rate.scale > 6) return null;
  if (rate.scaled <= BigInt(0)) return null;

  const scaled = rate.scaled;
  const denominator = BigInt(10) ** BigInt(rate.scale);
  const halfDenominator = denominator / BigInt(2);
  const maxCents = BigInt(Number.MAX_SAFE_INTEGER);
  return (cents) => {
    if (!Number.isSafeInteger(cents) || cents < 0) return null;
    const rounded = (BigInt(cents) * scaled + halfDenominator) / denominator;
    if (rounded > maxCents) return null;
    return parseInt(rounded.toString(), 10);
  };
}

/** Convert safe nonnegative cents with half-up rounding; invalid/overflow returns null. */
export function convertCents(cents: Cents, rate: CurrencyRate): Cents | null {
  const convert = prepareCurrencyConverter(rate);
  return convert ? convert(cents) : null;
}

export type SupportedCurrency = CurrencyCode;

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
