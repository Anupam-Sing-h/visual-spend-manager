import type { AppSettings, Cents, CurrencyCode } from "@/types/models";
import type { CurrencyConverter } from "@/utils/money";

/** Keypad/input upper bound (9 integer digits + 2 decimals in minor units). */
export const MAX_LARGE_AMOUNT_THRESHOLD_CENTS: Cents = 99_999_999_999;

/**
 * Currency-aware default thresholds in minor units (issue #20).
 * INR defaults to ₹10,000; USD/EUR/GBP default to 200 major units.
 */
export const DEFAULT_LARGE_AMOUNT_THRESHOLD_CENTS: Record<CurrencyCode, Cents> = {
  INR: 1_000_000,
  USD: 20_000,
  EUR: 20_000,
  GBP: 20_000,
};

export interface ResolvedLargeAmountThreshold {
  effectiveCents: Cents;
  isDefault: boolean;
  isDisabled: boolean;
}

export interface ConvertedThresholdResult {
  thresholdCents: Cents | undefined;
  overflow: boolean;
  clamped: boolean;
}

/** Return the built-in default threshold (minor units) for a currency. */
export function defaultLargeAmountThresholdCents(currencyCode: CurrencyCode): Cents {
  return DEFAULT_LARGE_AMOUNT_THRESHOLD_CENTS[currencyCode];
}

/**
 * Resolve the effective Quick-Log confirmation threshold from settings:
 * - missing settings -> disabled until settings hydrate
 * - `undefined` -> currency-aware default
 * - `0` -> disabled (`never`)
 * - positive integer -> explicit custom minor units
 */
export function resolveLargeAmountThreshold(
  settings: Pick<AppSettings, "currencyCode" | "largeAmountConfirmThresholdCents"> | undefined
): ResolvedLargeAmountThreshold {
  if (!settings) {
    return { effectiveCents: 0, isDefault: true, isDisabled: true };
  }
  const stored = settings.largeAmountConfirmThresholdCents;
  if (stored === undefined) {
    return {
      effectiveCents: defaultLargeAmountThresholdCents(settings.currencyCode),
      isDefault: true,
      isDisabled: false,
    };
  }
  if (stored <= 0) {
    return { effectiveCents: 0, isDefault: false, isDisabled: true };
  }
  return { effectiveCents: stored, isDefault: false, isDisabled: false };
}

/** True when `amountCents` meets or exceeds an active threshold. */
export function shouldConfirmLargeAmount(
  amountCents: Cents,
  settings: Pick<AppSettings, "currencyCode" | "largeAmountConfirmThresholdCents"> | undefined
): boolean {
  if (!settings || !Number.isSafeInteger(amountCents) || amountCents <= 0) {
    return false;
  }
  const { effectiveCents, isDisabled } = resolveLargeAmountThreshold(settings);
  if (isDisabled) {
    return false;
  }
  return amountCents >= effectiveCents;
}

/**
 * Convert a stored threshold during `convertVaultCurrency`:
 * - `undefined` remains `undefined` (automatically adopts target currency default)
 * - `0` remains `0` (disabled stays disabled)
 * - positive custom thresholds convert via integer BigInt `convert`, clamping tiny
 *   positive results to `1` minor unit so conversion never silently disables the guard.
 */
export function convertLargeAmountThreshold(
  thresholdCents: Cents | undefined,
  convert: CurrencyConverter
): ConvertedThresholdResult {
  if (thresholdCents === undefined) {
    return { thresholdCents: undefined, overflow: false, clamped: false };
  }
  if (thresholdCents === 0) {
    return { thresholdCents: 0, overflow: false, clamped: false };
  }
  if (!Number.isSafeInteger(thresholdCents) || thresholdCents < 0) {
    return { thresholdCents: undefined, overflow: true, clamped: false };
  }
  const converted = convert(thresholdCents);
  if (converted === null || converted > MAX_LARGE_AMOUNT_THRESHOLD_CENTS) {
    return { thresholdCents: undefined, overflow: true, clamped: false };
  }
  if (converted <= 0) {
    return { thresholdCents: 1, overflow: false, clamped: true };
  }
  return { thresholdCents: converted, overflow: false, clamped: false };
}

/**
 * Reset a customized positive threshold back to target currency's default on an
 * empty-vault currency switch while preserving an explicit `0` (never confirm).
 */
export function resetCustomThresholdForEmptySwitch(
  thresholdCents: Cents | undefined
): Cents | undefined {
  return thresholdCents === 0 ? 0 : undefined;
}

/** Format integer minor units into decimal input text without float arithmetic. */
export function formatThresholdInputValue(cents: Cents): string {
  if (!Number.isSafeInteger(cents) || cents <= 0) return "0";
  const frac = cents % 100;
  const whole = (cents - frac) / 100;
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, "0")}`;
}
