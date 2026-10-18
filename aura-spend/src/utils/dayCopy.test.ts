import { describe, expect, it } from "vitest";
import { buildDayCopyText, buildTransactionCopyText } from "./dayCopy";
import type { GroupedBreakdown } from "./transactionGroups";

describe("buildTransactionCopyText", () => {
  it("renders note · category · amount when a note is present", () => {
    expect(
      buildTransactionCopyText(
        { amountCents: 650, type: "expense", note: "Blue Bottle pour-over" },
        "Food & Dining",
        "USD"
      )
    ).toBe("Blue Bottle pour-over · Food & Dining · $6.50");
  });

  it("falls back to category · amount without a note", () => {
    expect(
      buildTransactionCopyText(
        { amountCents: 11800, type: "expense" },
        "Shopping",
        "USD"
      )
    ).toBe("Shopping · $118.00");
  });

  it("treats blank notes and missing categories as absent", () => {
    expect(
      buildTransactionCopyText(
        { amountCents: 650, type: "expense", note: "   " },
        null,
        "USD"
      )
    ).toBe("Uncategorized · $6.50");
  });

  it("prefixes income with an explicit +", () => {
    expect(
      buildTransactionCopyText(
        { amountCents: 500000, type: "income", note: "Payday" },
        "Salary",
        "USD"
      )
    ).toBe("Payday · Salary · +$5,000.00");
  });
});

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
});
