/**
 * Week-strip date math (S03-T05 · PRD §7.2).
 *
 * Timezone-naive STRING math only — no local-time Date parsing anywhere
 * (same discipline as the repository aggregation). UTC arithmetic on parsed
 * Y/M/D parts is safe because formatting reads back the same fields.
 * Inputs are validated against the REAL calendar (shared validator) so
 * impossible dates throw instead of silently rolling over.
 */

import { isRealCalendarDate } from "./validation";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoParts(isoDate: string): [number, number, number] {
  const match = DATE_PATTERN.exec(isoDate);
  if (!match || !isRealCalendarDate(isoDate)) {
    throw new RangeError(`date must be a real YYYY-MM-DD day, received '${isoDate}'`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function formatUtc(year: number, month: number, day: number): string {
  return (
    `${String(year).padStart(4, "0")}-` +
    `${String(month).padStart(2, "0")}-` +
    `${String(day).padStart(2, "0")}`
  );
}

/** Add n days to an ISO date without touching local time. */
export function addIsoDays(isoDate: string, days: number): string {
  const [year, month, day] = parseIsoParts(isoDate);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return formatUtc(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate()
  );
}

/** Monday-start week key containing the given date (its Monday). */
export function mondayOf(isoDate: string): string {
  const [year, month, day] = parseIsoParts(isoDate);
  // Date.UTC(y, m-1, d) weekday: 0=Sun…6=Sat → Monday offset (getDay+6)%7.
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  return addIsoDays(isoDate, -daysSinceMonday);
}

/** The seven ISO dates (Mon→Sun) of the week containing isoDate. */
export function weekDatesFor(isoDate: string): string[] {
  const monday = mondayOf(isoDate);
  return Array.from({ length: 7 }, (_, index) => addIsoDays(monday, index));
}
