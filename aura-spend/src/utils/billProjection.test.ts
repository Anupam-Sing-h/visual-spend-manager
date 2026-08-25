import { describe, expect, it } from "vitest";
import type { BillDefinition } from "@/types/models";
import {
  advanceOccurrence,
  BILL_HORIZON_DAYS,
  diffDays,
  projectBillDots,
  projectOccurrences,
  shiftDays,
} from "./billProjection";

function bill(overrides: Partial<BillDefinition> = {}): BillDefinition {
  return {
    id: "bill-1",
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    title: "Fiber",
    icon: "wifi",
    colorHex: "#007AFF",
    amountCents: 7999,
    frequency: "monthly",
    nextDueDate: "2026-09-05",
    autoLog: false,
    isActive: true,
    categoryId: "cat-1",
    ...overrides,
  };
}

describe("advanceOccurrence — month-end clamping rule (S03-T13)", () => {
  it("Jan 31 monthly → Feb 28 → Mar 31 (anchor survives the clamp)", () => {
    expect(advanceOccurrence("2026-01-31", "monthly", 31)).toBe("2026-02-28");
    // The NEXT step anchors on 31 again, not on the clamped 28.
    expect(advanceOccurrence("2026-02-28", "monthly", 31)).toBe("2026-03-31");
  });

  it("leap-year monthly clamps against real month lengths", () => {
    expect(advanceOccurrence("2028-01-31", "monthly", 31)).toBe("2028-02-29");
  });

  it("yearly Feb 29 → Feb 28 → Feb 29 across the leap cycle", () => {
    expect(advanceOccurrence("2028-02-29", "yearly", 29)).toBe("2029-02-28");
    expect(advanceOccurrence("2029-02-28", "yearly", 29)).toBe("2030-02-28");
    expect(advanceOccurrence("2030-02-28", "yearly", 29)).toBe("2031-02-28");
  });

  it("weekly steps exactly +7 days across month and year edges", () => {
    expect(advanceOccurrence("2026-08-28", "weekly", 5)).toBe("2026-09-04");
    expect(advanceOccurrence("2026-12-29", "weekly", 2)).toBe("2027-01-05");
  });

  it("rejects impossible dates loudly", () => {
    expect(() => advanceOccurrence("2026-02-30", "monthly", 30)).toThrow(
      RangeError
    );
  });
});

describe("projectOccurrences — windowing", () => {
  it("monthly bill lands once inside its due month", () => {
    const fiber = bill({ nextDueDate: "2026-09-05", frequency: "monthly" });
    const result = projectOccurrences(fiber, "2026-09-01", "2026-09-30");
    expect(result.dates).toEqual(["2026-09-05"]);
  });

  it("weekly bill lands every 7 days within the window", () => {
    const lessons = bill({
      nextDueDate: "2026-08-14",
      frequency: "weekly",
    });
    const result = projectOccurrences(lessons, "2026-08-10", "2026-08-31");
    expect(result.dates).toEqual([
      "2026-08-14",
      "2026-08-21",
      "2026-08-28",
    ]);
  });

  it("occurrences before rangeStart are excluded but still advance the chain", () => {
    const b = bill({ nextDueDate: "2026-08-03", frequency: "weekly" });
    const result = projectOccurrences(b, "2026-08-17", "2026-08-24");
    expect(result.dates).toEqual(["2026-08-17", "2026-08-24"]);
  });

  it("inverted windows yield nothing without throwing", () => {
    const b = bill();
    expect(projectOccurrences(b, "2026-10-01", "2026-09-01").dates).toEqual([]);
  });

  it("PROPERTY: weekly projections are always exactly 7 days apart", () => {
    const start = "2026-08-14";
    const { dates } = projectOccurrences(
      bill({ nextDueDate: start, frequency: "weekly" }),
      start,
      shiftDays(start, 70)
    );
    expect(dates.length).toBeGreaterThanOrEqual(10);
    for (let index = 1; index < dates.length; index++) {
      expect(diffDays(dates[index - 1]!, dates[index]!)).toBe(7);
    }
  });

  it("PROPERTY: monthly chains never skip a month even under clamping", () => {
    let cursor = "2026-01-31";
    const monthsSeen: string[] = [];
    for (let step = 0; step < 12; step++) {
      monthsSeen.push(cursor.slice(0, 7));
      cursor = advanceOccurrence(cursor, "monthly", 31);
    }
    // 12 consecutive months starting at 2026-01.
    expect(monthsSeen[0]).toBe("2026-01");
    expect(monthsSeen.length).toBe(new Set(monthsSeen).size);
    expect(cursor).toBe("2027-01-31"); // anchor restored after Feb clamp
  });
});

describe("projectBillDots — dots, overflow & horizon (FR-CAL-04)", () => {
  const TODAY = "2026-08-14";

  it("renders ≤3 tints per cell and counts overflow as +n", () => {
    const fourBills = [
      bill({ id: "b1", colorHex: "#FF9500", nextDueDate: "2026-09-01" }),
      bill({ id: "b2", colorHex: "#34C759", nextDueDate: "2026-09-01" }),
      bill({ id: "b3", colorHex: "#AF52DE", nextDueDate: "2026-09-01" }),
      bill({ id: "b4", colorHex: "#30B0C7", nextDueDate: "2026-09-01" }),
    ];
    const cells = projectBillDots(fourBills, "2026-09-01", "2026-09-30", TODAY);
    const sept1 = cells.get("2026-09-01")!;
    expect(sept1.colors).toEqual(["#FF9500", "#34C759", "#AF52DE"]);
    expect(sept1.overflow).toBe(1);
    expect(sept1.hasOverdue).toBe(false);
  });

  it("horizon is strictly ≤90 days: occurrences beyond are not projected", () => {
    const edge90 = shiftDays(TODAY, BILL_HORIZON_DAYS); // exactly +90
    const beyond = shiftDays(edge90, 1);

    const atEdge = projectBillDots(
      [bill({ nextDueDate: edge90 })],
      edge90,
      shiftDays(TODAY, 120),
      TODAY
    );
    expect(atEdge.has(edge90)).toBe(true); // exactly day 90 IS visible

    const pastEdge = projectBillDots(
      [bill({ nextDueDate: beyond })],
      shiftDays(TODAY, 85),
      shiftDays(TODAY, 120),
      TODAY
    );
    expect(pastEdge.size).toBe(0); // day 91 is NOT
  });

  it("overdue accent lands on the unpaid past-due date only", () => {
    const cells = projectBillDots(
      [bill({ nextDueDate: "2026-08-10", colorHex: "#FF9500" })],
      "2026-08-01",
      "2026-08-31",
      TODAY
    );
    expect(cells.get("2026-08-10")!.hasOverdue).toBe(true);
    expect(cells.get("2026-08-14")?.hasOverdue ?? false).toBe(false);
  });

  it("inactive and tombstoned definitions project nothing", () => {
    const cells = projectBillDots(
      [
        bill({ isActive: false }),
        bill({ isDeleted: true }),
        bill({ id: "ok", nextDueDate: "2026-09-07" }),
      ],
      "2026-09-01",
      "2026-09-30",
      TODAY
    );
    expect([...cells.keys()]).toEqual(["2026-09-07"]);
  });

  it("timezone-naive by construction: exact ISO strings in, exact ISO out", () => {
    const cells = projectBillDots(
      [bill({ nextDueDate: "2026-09-30" })],
      "2026-09-01",
      "2026-10-31",
      TODAY
    );
    expect(cells.has("2026-09-30")).toBe(true);
    // Next monthly occurrence is exactly Oct 30 — no TZ drift to Oct 29/31.
    expect(cells.has("2026-10-30")).toBe(true);
  });
});

describe("diffDays / shiftDays helpers", () => {
  it("computes whole-day differences across DST-free UTC arithmetic", () => {
    expect(diffDays("2026-08-14", "2026-11-12")).toBe(BILL_HORIZON_DAYS);
    expect(shiftDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(shiftDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});
