import type {
  BudgetSuggestionState,
  Cents,
  TransactionType,
} from "@/types/models";

/**
 * One-time month-budget suggestion (issue #18).
 *
 * Pure date/eligibility/calculation helpers. Everything is integer-cent and
 * timezone-naive: calendar days are YYYY-MM-DD strings shifted with UTC math,
 * so DST and leap years cannot change the sample window or day counts.
 *
 * This is a recorded-spending estimate, never an affordability score.
 */

export const BUDGET_SUGGESTION_SAMPLE_DAYS = 14;
export const BUDGET_SUGGESTION_HALF_DAYS = 7;

/** One whole major currency unit in minor units for all supported currencies. */
export const BUDGET_SUGGESTION_QUANTUM_CENTS = 100;

/** The keypad grammar accepts at most 9 integer digits and 2 decimals. */
export const MAX_EDITABLE_AMOUNT_CENTS = 99_999_999_999;

export type BudgetSuggestionIneligibilityReason =
  | "positive_budget"
  | "observation_incomplete"
  | "invalid_dates"
  | "invalid_amount"
  | "no_half_activity"
  | "no_sample_spend";

export interface BudgetSuggestionEvidence {
  sampleStart: string;
  sampleEnd: string;
  sampleTotalCents: Cents;
  firstHalfCents: Cents;
  secondHalfCents: Cents;
  targetMonthSpentCents: Cents;
  daysInTargetMonth: number;
  suggestedCents: Cents;
  /** True when `month-to-date × 14` beat `sample × days-in-month`. */
  currentMonthAdjusted: boolean;
  /** Deterministic token over every relevant expense row. */
  evidenceToken: string;
}

export type BudgetSuggestionEvaluation =
  | { status: "ineligible"; reason: BudgetSuggestionIneligibilityReason }
  | { status: "eligible"; evidence: BudgetSuggestionEvidence };

/** Minimal transaction shape needed by the pure evaluator. */
export interface BudgetSuggestionTransaction {
  id: string;
  amountCents: Cents;
  type: TransactionType;
  date: string;
  isDeleted: boolean;
  updatedAt: string;
}

export interface EvaluateBudgetSuggestionInput {
  startedOn: string;
  todayIso: string;
  targetMonth: string;
  transactions: readonly BudgetSuggestionTransaction[];
  hasPositiveBudgetRow: boolean;
}

export interface SuggestedBudgetCalculation {
  suggestedCents: Cents;
  currentMonthAdjusted: boolean;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;

function isNonNegativeSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function toNumber(value: bigint): number | null {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(value);
}

function parseIsoDateParts(value: string): {
  year: number;
  month: number;
  day: number;
} | null {
  if (!DATE_PATTERN.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function isoFromUtcDate(date: Date): string {
  const year = date.getUTCFullYear().toString().padStart(4, "0");
  const month = (date.getUTCMonth() + 1).toString().padStart(2, "0");
  const day = date.getUTCDate().toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Shift a real YYYY-MM-DD calendar day by `delta` days (UTC, DST-proof). */
export function shiftIsoDate(value: string, delta: number): string | null {
  if (!Number.isInteger(delta)) return null;
  const parts = parseIsoDateParts(value);
  if (parts === null) return null;
  return isoFromUtcDate(
    new Date(Date.UTC(parts.year, parts.month - 1, parts.day + delta))
  );
}

/** Leap-aware day count for a YYYY-MM month key. */
export function daysInMonthUtc(yearMonth: string): number | null {
  if (!MONTH_PATTERN.test(yearMonth)) return null;
  const year = Number(yearMonth.slice(0, 4));
  const month = Number(yearMonth.slice(5, 7));
  if (!Number.isInteger(year) || month < 1 || month > 12) return null;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Exact issue-#18 rounding:
 *
 *   numerator = max(S × D, M × 14)
 *   suggested  = ceil(numerator ÷ (14 × Q)) × Q
 *
 * BigInt end-to-end. Returns null for invalid, unsafe or uneditable results
 * instead of clamping them.
 */
export function calculateSuggestedBudgetCents(input: {
  sampleTotalCents: Cents;
  daysInTargetMonth: number;
  targetMonthSpentCents: Cents;
  quantumCents?: Cents;
}): SuggestedBudgetCalculation | null {
  const { sampleTotalCents, daysInTargetMonth, targetMonthSpentCents } = input;
  const quantumCents = input.quantumCents ?? BUDGET_SUGGESTION_QUANTUM_CENTS;

  if (
    !isNonNegativeSafeInteger(sampleTotalCents) ||
    !isNonNegativeSafeInteger(targetMonthSpentCents) ||
    !isNonNegativeSafeInteger(quantumCents) ||
    quantumCents <= 0 ||
    !Number.isInteger(daysInTargetMonth) ||
    daysInTargetMonth < 1 ||
    daysInTargetMonth > 31
  ) {
    return null;
  }

  const sample = BigInt(sampleTotalCents);
  const monthSpent = BigInt(targetMonthSpentCents);
  const days = BigInt(daysInTargetMonth);
  const quantum = BigInt(quantumCents);
  const sampleDays = BigInt(BUDGET_SUGGESTION_SAMPLE_DAYS);

  const sampleNumerator = sample * days;
  const currentNumerator = monthSpent * sampleDays;
  const numerator =
    sampleNumerator > currentNumerator ? sampleNumerator : currentNumerator;
  const denominator = sampleDays * quantum;
  const units = (numerator + denominator - BigInt(1)) / denominator;
  const suggested = units * quantum;

  if (suggested <= BigInt(0)) return null;
  if (suggested > BigInt(MAX_EDITABLE_AMOUNT_CENTS)) return null;
  const suggestedCents = toNumber(suggested);
  if (suggestedCents === null) return null;

  return {
    suggestedCents,
    currentMonthAdjusted: currentNumerator > sampleNumerator,
  };
}

/** Deterministic fingerprint of the expense inputs behind one offer. */
export function buildBudgetSuggestionEvidenceToken(input: {
  sampleStart: string;
  sampleEnd: string;
  targetMonth: string;
  todayIso: string;
  transactions: readonly BudgetSuggestionTransaction[];
}): string {
  const relevant = input.transactions
    .filter(
      (row) =>
        !row.isDeleted &&
        row.type === "expense" &&
        ((row.date >= input.sampleStart && row.date <= input.sampleEnd) ||
          (row.date.startsWith(input.targetMonth) && row.date <= input.todayIso))
    )
    .slice()
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.id.localeCompare(b.id) ||
        a.updatedAt.localeCompare(b.updatedAt)
    )
    .map((row) => `${row.id}:${row.date}:${row.amountCents}:${row.updatedAt}`)
    .join("|");

  return [
    "v1",
    input.sampleStart,
    input.sampleEnd,
    input.targetMonth,
    input.todayIso,
    relevant,
  ].join("~");
}

/**
 * Full eligibility + calculation pass. Positive budget evidence wins before
 * any spending is considered, and 14 complete days are required before the
 * sample is read.
 */
export function evaluateBudgetSuggestion(
  input: EvaluateBudgetSuggestionInput
): BudgetSuggestionEvaluation {
  if (input.hasPositiveBudgetRow) {
    return { status: "ineligible", reason: "positive_budget" };
  }

  const sampleStart = shiftIsoDate(
    input.todayIso,
    -BUDGET_SUGGESTION_SAMPLE_DAYS
  );
  const sampleEnd = shiftIsoDate(input.todayIso, -1);
  const firstHalfEnd = sampleStart === null
    ? null
    : shiftIsoDate(sampleStart, BUDGET_SUGGESTION_HALF_DAYS - 1);

  if (
    sampleStart === null ||
    sampleEnd === null ||
    firstHalfEnd === null ||
    parseIsoDateParts(input.startedOn) === null
  ) {
    return { status: "ineligible", reason: "invalid_dates" };
  }

  // The observation day itself is day zero; 14 complete days must have passed.
  if (input.startedOn > sampleStart) {
    return { status: "ineligible", reason: "observation_incomplete" };
  }

  const daysInTargetMonth = daysInMonthUtc(input.targetMonth);
  if (daysInTargetMonth === null) {
    return { status: "ineligible", reason: "invalid_dates" };
  }

  let sampleTotal = BigInt(0);
  let firstHalf = BigInt(0);
  let secondHalf = BigInt(0);
  let targetMonthSpent = BigInt(0);
  let firstHalfCount = 0;
  let secondHalfCount = 0;

  for (const row of input.transactions) {
    if (row.isDeleted || row.type !== "expense") continue;
    if (!isNonNegativeSafeInteger(row.amountCents)) {
      return { status: "ineligible", reason: "invalid_amount" };
    }
    if (parseIsoDateParts(row.date) === null) {
      return { status: "ineligible", reason: "invalid_dates" };
    }

    const inSample = row.date >= sampleStart && row.date <= sampleEnd;
    const inTargetMonth =
      row.date.startsWith(input.targetMonth) && row.date <= input.todayIso;
    if (!inSample && !inTargetMonth) continue;

    const amount = BigInt(row.amountCents);
    if (inSample) {
      sampleTotal += amount;
      if (row.date <= firstHalfEnd) {
        firstHalf += amount;
        firstHalfCount += 1;
      } else {
        secondHalf += amount;
        secondHalfCount += 1;
      }
    }
    if (inTargetMonth) targetMonthSpent += amount;
  }

  if (firstHalfCount === 0 || secondHalfCount === 0) {
    return { status: "ineligible", reason: "no_half_activity" };
  }

  const sampleTotalCents = toNumber(sampleTotal);
  const firstHalfCents = toNumber(firstHalf);
  const secondHalfCents = toNumber(secondHalf);
  const targetMonthSpentCents = toNumber(targetMonthSpent);
  if (
    sampleTotalCents === null ||
    firstHalfCents === null ||
    secondHalfCents === null ||
    targetMonthSpentCents === null
  ) {
    return { status: "ineligible", reason: "invalid_amount" };
  }

  if (sampleTotalCents <= 0) {
    return { status: "ineligible", reason: "no_sample_spend" };
  }

  const calculation = calculateSuggestedBudgetCents({
    sampleTotalCents,
    daysInTargetMonth,
    targetMonthSpentCents,
  });
  if (calculation === null) {
    return { status: "ineligible", reason: "invalid_amount" };
  }

  return {
    status: "eligible",
    evidence: {
      sampleStart,
      sampleEnd,
      sampleTotalCents,
      firstHalfCents,
      secondHalfCents,
      targetMonthSpentCents,
      daysInTargetMonth,
      suggestedCents: calculation.suggestedCents,
      currentMonthAdjusted: calculation.currentMonthAdjusted,
      evidenceToken: buildBudgetSuggestionEvidenceToken({
        sampleStart,
        sampleEnd,
        targetMonth: input.targetMonth,
        todayIso: input.todayIso,
        transactions: input.transactions,
      }),
    },
  };
}

/** Offered/resolved markers permanently consume the one lifetime offer. */
export function isBudgetSuggestionConsumed(
  state: BudgetSuggestionState | undefined
): boolean {
  return state !== undefined && state.status !== "observing";
}

/** Observation or an unclaimed offer can still be suppressed by a manual save. */
export function isBudgetSuggestionUnconsumed(
  state: BudgetSuggestionState | undefined
): boolean {
  return state !== undefined && state.status !== "resolved";
}
