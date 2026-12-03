import { formatCents, type SupportedCurrency } from "@/utils/money";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const dayFormatterCache = new Map<string, Intl.DateTimeFormat>();

function resolveChartLocale(locale?: string): string {
  if (locale && locale.trim().length > 0) return locale;
  if (typeof navigator !== "undefined" && navigator.language) {
    return navigator.language;
  }
  return "en-US";
}

function getDayFormatter(locale: string): Intl.DateTimeFormat {
  let formatter = dayFormatterCache.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
    dayFormatterCache.set(locale, formatter);
  }
  return formatter;
}

/**
 * Format an ISO calendar date (`YYYY-MM-DD`) into a locale-aware month-day
 * label (`"Oct 18"` in en-US, `"18 Oct"` in en-IN) without local-timezone drift.
 */
export function formatChartDayLabel(isoDate: string, locale?: string): string {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return isoDate;
  }
  return getDayFormatter(resolveChartLocale(locale)).format(utcDate);
}

/**
 * Uniform tooltip text for date-based charts (`DailyBarChart`, `CumulativeLine`).
 * Zero values display a calm `"No spend"` label rather than a noisy `0.00` readout.
 */
export function formatChartTooltip(
  isoDate: string,
  cents: number,
  currency: SupportedCurrency,
  locale?: string
): string {
  const dateText = formatChartDayLabel(isoDate, locale);
  const amountText =
    cents === 0 ? "No spend" : formatCents(cents, currency, locale);
  return `${dateText} · ${amountText}`;
}
