import { describe, expect, it } from "vitest";
import {
  DEFAULT_LARGE_AMOUNT_THRESHOLD_CENTS,
  MAX_LARGE_AMOUNT_THRESHOLD_CENTS,
  convertLargeAmountThreshold,
  defaultLargeAmountThresholdCents,
  formatThresholdInputValue,
  resetCustomThresholdForEmptySwitch,
  resolveLargeAmountThreshold,
  shouldConfirmLargeAmount,
} from "./largeAmountConfirm";
import { parseCurrencyRate, prepareCurrencyConverter } from "./money";

describe("large-amount confirmation helpers (#20)", () => {
  it("provides currency-aware defaults for every supported currency", () => {
    expect(defaultLargeAmountThresholdCents("INR")).toBe(1_000_000);
    expect(defaultLargeAmountThresholdCents("USD")).toBe(20_000);
    expect(defaultLargeAmountThresholdCents("EUR")).toBe(20_000);
    expect(defaultLargeAmountThresholdCents("GBP")).toBe(20_000);
    expect(DEFAULT_LARGE_AMOUNT_THRESHOLD_CENTS).toEqual({
      INR: 1_000_000,
      USD: 20_000,
      EUR: 20_000,
      GBP: 20_000,
    });
  });

  it("resolves unset, disabled (0), custom, and pre-hydration states", () => {
    expect(resolveLargeAmountThreshold(undefined)).toEqual({
      effectiveCents: 0,
      isDefault: true,
      isDisabled: true,
    });
    expect(resolveLargeAmountThreshold({ currencyCode: "INR" })).toEqual({
      effectiveCents: 1_000_000,
      isDefault: true,
      isDisabled: false,
    });
    expect(resolveLargeAmountThreshold({ currencyCode: "USD" })).toEqual({
      effectiveCents: 20_000,
      isDefault: true,
      isDisabled: false,
    });
    expect(
      resolveLargeAmountThreshold({
        currencyCode: "INR",
        largeAmountConfirmThresholdCents: 0,
      })
    ).toEqual({
      effectiveCents: 0,
      isDefault: false,
      isDisabled: true,
    });
    expect(
      resolveLargeAmountThreshold({
        currencyCode: "EUR",
        largeAmountConfirmThresholdCents: 35_000,
      })
    ).toEqual({
      effectiveCents: 35_000,
      isDefault: false,
      isDisabled: false,
    });
  });

  it("gates only at or above active thresholds and rejects invalid amounts", () => {
    expect(shouldConfirmLargeAmount(1_000_000, undefined)).toBe(false);
    expect(shouldConfirmLargeAmount(0, { currencyCode: "INR" })).toBe(false);
    expect(shouldConfirmLargeAmount(-100, { currencyCode: "INR" })).toBe(false);
    expect(shouldConfirmLargeAmount(100.5, { currencyCode: "INR" })).toBe(false);

    expect(shouldConfirmLargeAmount(999_999, { currencyCode: "INR" })).toBe(false);
    expect(shouldConfirmLargeAmount(1_000_000, { currencyCode: "INR" })).toBe(true);
    expect(shouldConfirmLargeAmount(1_250_000, { currencyCode: "INR" })).toBe(true);

    expect(shouldConfirmLargeAmount(19_999, { currencyCode: "USD" })).toBe(false);
    expect(shouldConfirmLargeAmount(20_000, { currencyCode: "USD" })).toBe(true);

    expect(
      shouldConfirmLargeAmount(5_000_000, {
        currencyCode: "INR",
        largeAmountConfirmThresholdCents: 0,
      })
    ).toBe(false);
    expect(
      shouldConfirmLargeAmount(50_000, {
        currencyCode: "INR",
        largeAmountConfirmThresholdCents: 50_000,
      })
    ).toBe(true);
  });

  it("converts custom thresholds atomically, clamps tiny positives, and guards overflow", () => {
    const inrToUsd = prepareCurrencyConverter(parseCurrencyRate("0.012")!)!;
    const usdToInr = prepareCurrencyConverter(parseCurrencyRate("83.25")!)!;
    const hugeRate = prepareCurrencyConverter(parseCurrencyRate("999999999")!)!;
    const tinyRate = prepareCurrencyConverter(parseCurrencyRate("0.000001")!)!;

    expect(convertLargeAmountThreshold(undefined, inrToUsd)).toEqual({
      thresholdCents: undefined,
      overflow: false,
      clamped: false,
    });
    expect(convertLargeAmountThreshold(0, inrToUsd)).toEqual({
      thresholdCents: 0,
      overflow: false,
      clamped: false,
    });
    expect(convertLargeAmountThreshold(-1, inrToUsd)).toEqual({
      thresholdCents: undefined,
      overflow: true,
      clamped: false,
    });
    expect(convertLargeAmountThreshold(10.5, inrToUsd)).toEqual({
      thresholdCents: undefined,
      overflow: true,
      clamped: false,
    });
    expect(convertLargeAmountThreshold(500_000, inrToUsd)).toEqual({
      thresholdCents: 6_000,
      overflow: false,
      clamped: false,
    });
    expect(convertLargeAmountThreshold(20_000, usdToInr)).toEqual({
      thresholdCents: 1_665_000,
      overflow: false,
      clamped: false,
    });
    expect(convertLargeAmountThreshold(100, tinyRate)).toEqual({
      thresholdCents: 1,
      overflow: false,
      clamped: true,
    });
    expect(
      convertLargeAmountThreshold(MAX_LARGE_AMOUNT_THRESHOLD_CENTS, hugeRate)
    ).toEqual({
      thresholdCents: undefined,
      overflow: true,
      clamped: false,
    });
    expect(
      convertLargeAmountThreshold(10_000, () => null)
    ).toEqual({
      thresholdCents: undefined,
      overflow: true,
      clamped: false,
    });
  });

  it("resets non-zero custom thresholds on empty-vault switches while keeping 0", () => {
    expect(resetCustomThresholdForEmptySwitch(undefined)).toBeUndefined();
    expect(resetCustomThresholdForEmptySwitch(50_000)).toBeUndefined();
    expect(resetCustomThresholdForEmptySwitch(0)).toBe(0);
  });

  it("formats integer cents into decimal input text without float drift", () => {
    expect(formatThresholdInputValue(0)).toBe("0");
    expect(formatThresholdInputValue(-5)).toBe("0");
    expect(formatThresholdInputValue(10.5)).toBe("0");
    expect(formatThresholdInputValue(1_000_000)).toBe("10000");
    expect(formatThresholdInputValue(20_050)).toBe("200.50");
    expect(formatThresholdInputValue(5)).toBe("0.05");
  });
});
