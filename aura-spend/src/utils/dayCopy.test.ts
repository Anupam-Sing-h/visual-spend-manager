import { describe, expect, it } from "vitest";
import { buildDayCopyText } from "./dayCopy";
import type { GroupedBreakdown } from "./transactionGroups";

describe("buildDayCopyText", () => {
  const breakdown = {
    expenseGroups: [
      {
        category: { name: "Shopping" },
        transactions: [],
        subtotalCents: 11800,
      },
      {
        category: { name: "Food & Dining" },
        transactions: [],
        subtotalCents: 2450,
      },
    ],
    incomeGroups: [],
    expenseTotalCents: 14250,
    incomeTotalCents: 0,
  } as unknown as GroupedBreakdown;

  it("renders date, per-category lines, and the day total", () => {
    expect(
      buildDayCopyText("Friday, August 14, 2026", breakdown, "USD")
    ).toBe(
      [
        "Friday, August 14, 2026",
        "Shopping · $118.00",
        "Food & Dining · $24.50",
        "Total spent · $142.50",
      ].join("\n")
    );
  });

  it("renders a total-only body when nothing was spent", () => {
    const empty = {
      expenseGroups: [],
      incomeGroups: [],
      expenseTotalCents: 0,
      incomeTotalCents: 0,
    } as unknown as GroupedBreakdown;
    expect(buildDayCopyText("Friday, August 14, 2026", empty, "USD")).toBe(
      ["Friday, August 14, 2026", "Total spent · $0.00"].join("\n")
    );
  });

  it("appends income lines when present, total stays expense-only", () => {
    const withIncome = {
      expenseGroups: [],
      incomeGroups: [
        {
          category: { name: "Salary" },
          transactions: [],
          subtotalCents: 500000,
        },
      ],
      expenseTotalCents: 0,
      incomeTotalCents: 500000,
    } as unknown as GroupedBreakdown;
    expect(buildDayCopyText("Friday, August 14, 2026", withIncome, "USD")).toBe(
      [
        "Friday, August 14, 2026",
        "Income · Salary · +$5,000.00",
        "Total spent · $0.00",
      ].join("\n")
    );
  });

  it("falls back to Uncategorized for missing or blank category names", () => {
    const withMissingCategories = {
      expenseGroups: [
        {
          category: null,
          transactions: [],
          subtotalCents: 1200,
        },
        {
          category: { name: "   " },
          transactions: [],
          subtotalCents: 300,
        },
      ],
      incomeGroups: [],
      expenseTotalCents: 1500,
      incomeTotalCents: 0,
    } as unknown as GroupedBreakdown;
    expect(
      buildDayCopyText("Friday, August 14, 2026", withMissingCategories, "USD")
    ).toBe(
      [
        "Friday, August 14, 2026",
        "Uncategorized · $12.00",
        "Uncategorized · $3.00",
        "Total spent · $15.00",
      ].join("\n")
    );
  });
});
