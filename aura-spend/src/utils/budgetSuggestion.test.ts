import { describe, expect, it } from "vitest";
import type { BudgetSuggestionState } from "@/types/models";
import {
  BUDGET_SUGGESTION_QUANTUM_CENTS,
  MAX_EDITABLE_AMOUNT_CENTS,
  buildBudgetSuggestionEvidenceToken,
  calculateSuggestedBudgetCents,
  daysInMonthUtc,
  evaluateBudgetSuggestion,
  isBudgetSuggestionConsumed,
  isBudgetSuggestionUnconsumed,
  shiftIsoDate,
  type BudgetSuggestionEvaluation,
  type BudgetSuggestionEvidence,
  type BudgetSuggestionTransaction,
  type EvaluateBudgetSuggestionInput,
} from "@/utils/budgetSuggestion";

const TODAY = "2026-10-21";
const TARGET_MONTH = "2026-10";
const CATEGORY_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const OTHER_CATEGORY_ID = "9b2d7c10-5a63-42f8-8e11-7c4b6a9d2f30";
const TIMESTAMP = "2026-10-21T12:00:00.000Z";

type SuggestionRow = BudgetSuggestionTransaction & { categoryId?: string };

let rowSequence = 0;

function makeRow(overrides: Partial<SuggestionRow> = {}): SuggestionRow {
  rowSequence += 1;
  return {
    id: `row-${rowSequence.toString().padStart(2, "0")}`,
    amountCents: 1000,
    type: "expense",
    date: "2026-10-08",
    isDeleted: false,
    updatedAt: "2026-10-08T12:00:00.000Z",
    categoryId: CATEGORY_ID,
    ...overrides,
  };
}

function evaluate(
  overrides: Partial<EvaluateBudgetSuggestionInput> = {}
): BudgetSuggestionEvaluation {
  return evaluateBudgetSuggestion({
    startedOn: "2026-09-01",
    todayIso: TODAY,
    targetMonth: TARGET_MONTH,
    transactions: [],
    hasPositiveBudgetRow: false,
    ...overrides,
  });
}

function evidenceOf(
  result: BudgetSuggestionEvaluation
): BudgetSuggestionEvidence {
  expect(result.status).toBe("eligible");
  if (result.status !== "eligible") {
    throw new Error(`expected eligible, got ${result.reason}`);
  }
  return result.evidence;
}

describe("evaluateBudgetSuggestion observation window", () => {
  it("is eligible when observation started exactly 14 days before today", () => {
    const evidence = evidenceOf(
      evaluate({
        startedOn: "2026-10-07",
        transactions: [
          makeRow({ date: "2026-10-08", amountCents: 5000 }),
          makeRow({ date: "2026-10-15", amountCents: 5000 }),
        ],
      })
    );
    expect(evidence.sampleStart).toBe("2026-10-07");
    expect(evidence.sampleEnd).toBe("2026-10-20");
    expect(evidence.sampleTotalCents).toBe(10000);
    expect(evidence.firstHalfCents).toBe(5000);
    expect(evidence.secondHalfCents).toBe(5000);
    expect(evidence.suggestedCents).toBe(22200);
    expect(evidence.currentMonthAdjusted).toBe(false);
  });

  it("is ineligible when observation started only 13 days before today", () => {
    expect(
      evaluate({
        startedOn: "2026-10-08",
        transactions: [
          makeRow({ date: "2026-10-08", amountCents: 5000 }),
          makeRow({ date: "2026-10-15", amountCents: 5000 }),
        ],
      })
    ).toEqual({ status: "ineligible", reason: "observation_incomplete" });
  });

  it("does not infer an earlier observation start from very old rows", () => {
    expect(
      evaluate({
        startedOn: "2026-10-08",
        transactions: [
          makeRow({ date: "2020-01-01", amountCents: 5000 }),
          makeRow({ date: "2026-10-08", amountCents: 5000 }),
          makeRow({ date: "2026-10-15", amountCents: 5000 }),
        ],
      })
    ).toEqual({ status: "ineligible", reason: "observation_incomplete" });
  });

  it("lets a positive budget row suppress a strong sample", () => {
    expect(
      evaluate({
        hasPositiveBudgetRow: true,
        transactions: [
          makeRow({ date: "2026-10-08", amountCents: 50000 }),
          makeRow({ date: "2026-10-15", amountCents: 50000 }),
        ],
      })
    ).toEqual({ status: "ineligible", reason: "positive_budget" });
  });
});

describe("evaluateBudgetSuggestion sample halves", () => {
  it("requires at least one expense in each seven-day half", () => {
    expect(
      evaluate({ transactions: [makeRow({ date: "2026-10-07" })] })
    ).toEqual({ status: "ineligible", reason: "no_half_activity" });

    expect(
      evaluate({ transactions: [makeRow({ date: "2026-10-20" })] })
    ).toEqual({ status: "ineligible", reason: "no_half_activity" });

    expect(evaluate({ transactions: [] })).toEqual({
      status: "ineligible",
      reason: "no_half_activity",
    });
  });

  it("assigns the boundary days to the correct half", () => {
    const evidence = evidenceOf(
      evaluate({
        transactions: [
          makeRow({ date: "2026-10-13", amountCents: 1000 }),
          makeRow({ date: "2026-10-14", amountCents: 2000 }),
        ],
      })
    );
    expect(evidence.firstHalfCents).toBe(1000);
    expect(evidence.secondHalfCents).toBe(2000);
    expect(evidence.sampleTotalCents).toBe(3000);
    expect(evidence.suggestedCents).toBe(6700);
  });

  it("counts zero-amount expenses for half activity but not sample spend", () => {
    const evidence = evidenceOf(
      evaluate({
        transactions: [
          makeRow({ date: "2026-10-08", amountCents: 5000 }),
          makeRow({ date: "2026-10-15", amountCents: 0 }),
        ],
      })
    );
    expect(evidence.firstHalfCents).toBe(5000);
    expect(evidence.secondHalfCents).toBe(0);
    expect(evidence.sampleTotalCents).toBe(5000);
    expect(evidence.suggestedCents).toBe(11100);
  });

  it("rejects a sample whose expenses are all zero", () => {
    expect(
      evaluate({
        transactions: [
          makeRow({ date: "2026-10-08", amountCents: 0 }),
          makeRow({ date: "2026-10-15", amountCents: 0 }),
        ],
      })
    ).toEqual({ status: "ineligible", reason: "no_sample_spend" });
  });

  it("keeps the fixed 14-day denominator when most sample days are empty", () => {
    const evidence = evidenceOf(
      evaluate({
        transactions: [
          makeRow({ date: "2026-10-07", amountCents: 1000 }),
          makeRow({ date: "2026-10-20", amountCents: 3000 }),
        ],
      })
    );
    expect(evidence.sampleStart).toBe("2026-10-07");
    expect(evidence.sampleEnd).toBe("2026-10-20");
    expect(shiftIsoDate(evidence.sampleStart, 14)).toBe(TODAY);
    expect(shiftIsoDate(evidence.sampleEnd, 1)).toBe(TODAY);
    expect(evidence.sampleTotalCents).toBe(4000);
    expect(evidence.suggestedCents).toBe(8900);
  });
});

describe("evaluateBudgetSuggestion sample window edges", () => {
  it("spans a year boundary without losing a day", () => {
    const evidence = evidenceOf(
      evaluate({
        startedOn: "2025-12-01",
        todayIso: "2026-01-05",
        targetMonth: "2026-01",
        transactions: [
          makeRow({ date: "2025-12-22", amountCents: 1000 }),
          makeRow({ date: "2026-01-03", amountCents: 2000 }),
        ],
      })
    );
    expect(evidence.sampleStart).toBe("2025-12-22");
    expect(evidence.sampleEnd).toBe("2026-01-04");
    expect(evidence.firstHalfCents).toBe(1000);
    expect(evidence.secondHalfCents).toBe(2000);
    expect(evidence.sampleTotalCents).toBe(3000);
    expect(evidence.suggestedCents).toBe(6700);
  });

  it("does not let a DST transition change shifts or the sample window", () => {
    expect(shiftIsoDate("2026-03-08", 1)).toBe("2026-03-09");
    expect(shiftIsoDate("2026-03-09", -1)).toBe("2026-03-08");
    expect(shiftIsoDate("2026-11-01", 1)).toBe("2026-11-02");
    expect(shiftIsoDate("2026-11-02", -1)).toBe("2026-11-01");

    const evidence = evidenceOf(
      evaluate({
        startedOn: "2026-01-01",
        todayIso: "2026-03-09",
        targetMonth: "2026-03",
        transactions: [
          makeRow({ date: "2026-02-23", amountCents: 1000 }),
          makeRow({ date: "2026-03-08", amountCents: 2000 }),
        ],
      })
    );
    expect(evidence.sampleStart).toBe("2026-02-23");
    expect(evidence.sampleEnd).toBe("2026-03-08");
    expect(shiftIsoDate(evidence.sampleStart, 14)).toBe("2026-03-09");
    expect(evidence.sampleTotalCents).toBe(3000);
  });
});

describe("evaluateBudgetSuggestion transaction inclusion", () => {
  it("includes live expenses and excludes income, transfers, tombstones and future rows", () => {
    const evidence = evidenceOf(
      evaluate({
        transactions: [
          makeRow({ date: "2026-10-08", amountCents: 1000 }),
          makeRow({ date: "2026-10-15", amountCents: 2000 }),
          makeRow({ date: "2026-10-09", amountCents: 50000, type: "income" }),
          makeRow({ date: "2026-10-10", amountCents: 30000, type: "transfer" }),
          makeRow({ date: "2026-10-11", amountCents: 4000, isDeleted: true }),
          makeRow({ date: "2026-10-22", amountCents: 5000 }),
        ],
      })
    );
    expect(evidence.sampleTotalCents).toBe(3000);
    expect(evidence.firstHalfCents).toBe(1000);
    expect(evidence.secondHalfCents).toBe(2000);
    expect(evidence.targetMonthSpentCents).toBe(3000);
    expect(evidence.suggestedCents).toBe(6700);
  });

  it("treats every category id the same, including uncategorized", () => {
    const evidence = evidenceOf(
      evaluate({
        transactions: [
          makeRow({
            date: "2026-10-08",
            amountCents: 5000,
            categoryId: "uncategorized",
          }),
          makeRow({
            date: "2026-10-15",
            amountCents: 5000,
            categoryId: OTHER_CATEGORY_ID,
          }),
        ],
      })
    );
    expect(evidence.sampleTotalCents).toBe(10000);
    expect(evidence.suggestedCents).toBe(22200);
  });
});

describe("evaluateBudgetSuggestion invalid input", () => {
  const invalidAmounts: Array<[string, number]> = [
    ["a negative amount", -100],
    ["a fractional amount", 10.5],
    ["an unsafe integer amount", Number.MAX_SAFE_INTEGER + 2],
  ];

  it.each(invalidAmounts)("rejects %s", (_label, amountCents) => {
    expect(
      evaluate({
        transactions: [
          makeRow({ date: "2026-10-08", amountCents }),
          makeRow({ date: "2026-10-15", amountCents: 1000 }),
        ],
      })
    ).toEqual({ status: "ineligible", reason: "invalid_amount" });
  });

  it("rejects an unreadable transaction date", () => {
    expect(
      evaluate({ transactions: [makeRow({ date: "2026-02-30" })] })
    ).toEqual({ status: "ineligible", reason: "invalid_dates" });
  });

  it("rejects an overflow-sized sample instead of clamping it", () => {
    expect(
      evaluate({
        transactions: [
          makeRow({
            date: "2026-10-08",
            amountCents: MAX_EDITABLE_AMOUNT_CENTS,
          }),
          makeRow({
            date: "2026-10-15",
            amountCents: MAX_EDITABLE_AMOUNT_CENTS,
          }),
        ],
      })
    ).toEqual({ status: "ineligible", reason: "invalid_amount" });
  });
});

describe("daysInMonthUtc", () => {
  it("counts leap and common February correctly", () => {
    expect(daysInMonthUtc("2024-02")).toBe(29);
    expect(daysInMonthUtc("2025-02")).toBe(28);
    expect(daysInMonthUtc("2026-02")).toBe(28);
    expect(daysInMonthUtc("2026-04")).toBe(30);
    expect(daysInMonthUtc("2026-12")).toBe(31);
  });

  it("rejects malformed or out-of-range month keys", () => {
    for (const key of ["2026-13", "2026-00", "2026-1", "26-02", ""]) {
      expect(daysInMonthUtc(key)).toBeNull();
    }
  });
});

describe("calculateSuggestedBudgetCents", () => {
  const roundingCases: Array<
    [string, number, number, number, number, boolean]
  > = [
    ["scales the sample by days in month", 10000, 31, 0, 22200, false],
    ["uses the current month when it is larger", 0, 30, 5000, 5000, true],
    ["does not flag equality as adjusted", 5000, 14, 5000, 5000, false],
    ["rounds up to the 100-unit quantum", 1, 14, 0, 100, false],
    ["uses 28 days for a common-year February", 10000, 28, 0, 20000, false],
    ["uses 29 days for a leap February", 10000, 29, 0, 20800, false],
  ];

  it.each(roundingCases)(
    "%s",
    (_label, sample, days, spent, expected, adjusted) => {
      expect(
        calculateSuggestedBudgetCents({
          sampleTotalCents: sample,
          daysInTargetMonth: days,
          targetMonthSpentCents: spent,
        })
      ).toEqual({ suggestedCents: expected, currentMonthAdjusted: adjusted });
    }
  );

  it("honours an explicit quantum and documents the one-unit default", () => {
    expect(BUDGET_SUGGESTION_QUANTUM_CENTS).toBe(100);
    expect(
      calculateSuggestedBudgetCents({
        sampleTotalCents: 1,
        daysInTargetMonth: 14,
        targetMonthSpentCents: 0,
        quantumCents: 1000,
      })
    ).toEqual({ suggestedCents: 1000, currentMonthAdjusted: false });
  });

  const invalidInputs: Array<
    [string, Partial<Parameters<typeof calculateSuggestedBudgetCents>[0]>]
  > = [
    ["a negative sample", { sampleTotalCents: -1 }],
    ["a fractional sample", { sampleTotalCents: 10.5 }],
    ["an unsafe sample", { sampleTotalCents: Number.MAX_SAFE_INTEGER + 2 }],
    ["a NaN sample", { sampleTotalCents: Number.NaN }],
    ["an infinite sample", { sampleTotalCents: Number.POSITIVE_INFINITY }],
    ["a negative month spend", { targetMonthSpentCents: -1 }],
    ["a fractional month spend", { targetMonthSpentCents: 10.5 }],
    ["an unsafe month spend", { targetMonthSpentCents: Number.MAX_SAFE_INTEGER + 2 }],
    ["a zero-day month", { daysInTargetMonth: 0 }],
    ["a 32-day month", { daysInTargetMonth: 32 }],
    ["a fractional day count", { daysInTargetMonth: 30.5 }],
    ["a zero quantum", { quantumCents: 0 }],
    ["a negative quantum", { quantumCents: -100 }],
    ["a fractional quantum", { quantumCents: 100.5 }],
    ["an entirely empty calculation", { sampleTotalCents: 0, targetMonthSpentCents: 0 }],
  ];

  it.each(invalidInputs)("returns null for %s", (_label, overrides) => {
    expect(
      calculateSuggestedBudgetCents({
        sampleTotalCents: 10000,
        daysInTargetMonth: 31,
        targetMonthSpentCents: 0,
        ...overrides,
      })
    ).toBeNull();
  });

  it("returns null when the result exceeds the editable maximum", () => {
    expect(
      calculateSuggestedBudgetCents({
        sampleTotalCents: MAX_EDITABLE_AMOUNT_CENTS,
        daysInTargetMonth: 31,
        targetMonthSpentCents: 0,
      })
    ).toBeNull();
  });
});

describe("buildBudgetSuggestionEvidenceToken", () => {
  const baseInput = {
    sampleStart: "2026-10-07",
    sampleEnd: "2026-10-20",
    targetMonth: TARGET_MONTH,
    todayIso: TODAY,
  };

  const rowA: SuggestionRow = {
    id: "row-a",
    amountCents: 1000,
    type: "expense",
    date: "2026-10-08",
    isDeleted: false,
    updatedAt: "2026-10-08T10:00:00.000Z",
    categoryId: CATEGORY_ID,
  };

  const rowB: SuggestionRow = {
    id: "row-b",
    amountCents: 2000,
    type: "expense",
    date: "2026-10-15",
    isDeleted: false,
    updatedAt: "2026-10-15T10:00:00.000Z",
    categoryId: CATEGORY_ID,
  };

  const tokenFor = (transactions: readonly SuggestionRow[]): string =>
    buildBudgetSuggestionEvidenceToken({ ...baseInput, transactions });

  it("is deterministic across row order", () => {
    expect(tokenFor([rowA, rowB])).toBe(tokenFor([rowB, rowA]));
  });

  it("changes when a relevant expense amount, date or timestamp changes", () => {
    const base = tokenFor([rowA, rowB]);
    expect(tokenFor([{ ...rowA, amountCents: 1001 }, rowB])).not.toBe(base);
    expect(tokenFor([{ ...rowA, date: "2026-10-09" }, rowB])).not.toBe(base);
    expect(
      tokenFor([{ ...rowA, updatedAt: "2026-10-08T11:00:00.000Z" }, rowB])
    ).not.toBe(base);
  });

  it("changes when a relevant expense is tombstoned", () => {
    expect(tokenFor([{ ...rowA, isDeleted: true }, rowB])).not.toBe(
      tokenFor([rowA, rowB])
    );
  });

  it("ignores income rows and their changes", () => {
    const income: SuggestionRow = {
      ...rowA,
      id: "row-income",
      type: "income",
      amountCents: 90000,
    };
    const base = tokenFor([rowA, rowB]);
    expect(tokenFor([rowA, rowB, income])).toBe(base);
    expect(tokenFor([rowA, rowB, { ...income, amountCents: 1 }])).toBe(base);
    expect(tokenFor([income, rowB, rowA])).toBe(base);
  });
});

describe("budget suggestion lifecycle helpers", () => {
  const observing: BudgetSuggestionState = {
    status: "observing",
    startedOn: "2026-10-01",
  };
  const offered: BudgetSuggestionState = {
    status: "offered",
    offerId: CATEGORY_ID,
    offeredAt: TIMESTAMP,
    targetMonth: TARGET_MONTH,
  };
  const resolved: BudgetSuggestionState = {
    status: "resolved",
    outcome: "accepted",
    resolvedAt: TIMESTAMP,
  };

  const cases: Array<
    [string, BudgetSuggestionState | undefined, boolean, boolean]
  > = [
    ["undefined", undefined, false, false],
    ["observing", observing, false, true],
    ["offered", offered, true, true],
    ["resolved", resolved, true, false],
  ];

  it.each(cases)(
    "%s",
    (_label, state, consumed, unconsumed) => {
      expect(isBudgetSuggestionConsumed(state)).toBe(consumed);
      expect(isBudgetSuggestionUnconsumed(state)).toBe(unconsumed);
    }
  );
});
