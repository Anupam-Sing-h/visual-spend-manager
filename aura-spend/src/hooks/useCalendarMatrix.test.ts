import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  buildCalendarMatrix,
  currentIsoDate,
  useCalendarMatrix,
  type CalendarCell,
} from "@/hooks/useCalendarMatrix";

function flatCells(matrix: ReturnType<typeof buildCalendarMatrix>): CalendarCell[] {
  return matrix.flat();
}

function assertStructuralInvariants(
  matrix: ReturnType<typeof buildCalendarMatrix>,
  yearMonth: string,
  expectedDaysInMonth: number
): void {
  expect(matrix.length).toBeGreaterThanOrEqual(4);
  for (const week of matrix) {
    expect(week).toHaveLength(7); // always weeks × 7
  }
  const cells = flatCells(matrix);
  // exactly ceil-to-week total cells, no partial rows
  expect(cells.length).toBe(matrix.length * 7);

  const inMonth = cells.filter((c) => c.inMonth);
  expect(inMonth).toHaveLength(expectedDaysInMonth);
  for (const cell of inMonth) {
    expect(cell.isoDate.startsWith(yearMonth)).toBe(true);
  }

  // chronological continuity: consecutive cells are +1 day
  let cursor = Date.parse(`${cells[0]!.isoDate}T00:00:00Z`);
  for (const cell of cells) {
    expect(Date.parse(`${cell.isoDate}T00:00:00Z`)).toBe(cursor);
    cursor += 86_400_000;
  }

  // Monday-start: first column of every row is a Monday (getDay()===1)
  for (const week of matrix) {
    expect(new Date(`${week[0]!.isoDate}T00:00:00`).getDay()).toBe(1);
  }
}

describe("buildCalendarMatrix — golden months (FR-CAL-01)", () => {
  it("Feb 2026: 28 days starting Sunday → 5 rows with 6 leading context days", () => {
    // independent weekday anchor: 2026-02-01 is a Sunday
    expect(new Date(2026, 1, 1).getDay()).toBe(0);

    const matrix = buildCalendarMatrix("2026-02", "2026-02-10");
    expect(matrix).toHaveLength(5); // (6 leading + 28) → 34 → 35 cells
    assertStructuralInvariants(matrix, "2026-02", 28);

    expect(matrix[0]![0]!.isoDate).toBe("2026-01-26"); // first Monday
    expect(matrix[0]![6]!.isoDate).toBe("2026-02-01"); // Sunday slot at row end
    expect(matrix[0]![6]!.inMonth).toBe(true);
    expect(matrix[4]![6]!.isoDate).toBe("2026-03-01"); // trailing context

    const todayCells = flatCells(matrix).filter((c) => c.isToday);
    expect(todayCells.map((c) => c.isoDate)).toEqual(["2026-02-10"]);
  });

  it("Feb 2028 (leap): 29 days with Feb 29 present", () => {
    const matrix = buildCalendarMatrix("2028-02", "2028-02-29");
    assertStructuralInvariants(matrix, "2028-02", 29);

    const isos = flatCells(matrix).map((c) => c.isoDate);
    expect(isos).toContain("2028-02-29");
    expect(matrix.flat().find((c) => c.isoDate === "2028-02-29")!.inMonth).toBe(
      true
    );
  });

  it("Dec 2024 → Jan 2025 boundary: 31-day month spilling into next year", () => {
    const matrix = buildCalendarMatrix("2024-12", "2024-12-25");
    expect(matrix).toHaveLength(6); // Sunday-start + 31 days → 42 cells
    assertStructuralInvariants(matrix, "2024-12", 31);

    const last = matrix[5]![6]!.isoDate;
    expect(last).toBe("2025-01-05"); // Nov 25 grid start + 41 days
    expect(matrix[5]![5]!.isoDate).toBe("2025-01-04");
    expect(matrix[5]![6]!.inMonth).toBe(false);
  });

  it("Feb 2027: Monday-start non-leap → exactly 28 cells, zero context days", () => {
    expect(new Date(2027, 1, 1).getDay()).toBe(1); // starts on a Monday

    const matrix = buildCalendarMatrix("2027-02", "2027-02-14");
    expect(matrix).toHaveLength(4); // the only 4-row shape possible
    expect(flatCells(matrix)).toHaveLength(28);
    assertStructuralInvariants(matrix, "2027-02", 28);
    expect(flatCells(matrix).every((c) => c.inMonth)).toBe(true);
  });

  it.each(["2026-01", "2026-03", "2026-05", "2026-07", "2026-08", "2026-10", "2026-12"])(
    "31-day month %s stays structurally sound",
    (yearMonth) => {
      const matrix = buildCalendarMatrix(yearMonth, "2026-06-15");
      assertStructuralInvariants(matrix, yearMonth, 31);
    }
  );

  it("rejects malformed month keys", () => {
    expect(() => buildCalendarMatrix("2026-13", "2026-01-01")).toThrowError(
      RangeError
    );
    expect(() => buildCalendarMatrix("junk", "2026-01-01")).toThrowError(
      /YYYY-MM/
    );
  });
});

describe("useCalendarMatrix hook", () => {
  it("memoization identity: same month ⇒ same array reference across renders", () => {
    const { result, rerender } = renderHook(() => useCalendarMatrix("2026-02"));
    const first = result.current;

    rerender();
    rerender();
    expect(result.current).toBe(first); // identical reference — no rebuilds

    const other = renderHook(() => useCalendarMatrix("2026-03"));
    expect(other.result.current).not.toBe(first);
    expect(other.result.current.length).not.toBe(0);
  });

  it("isToday reflects the real clock exactly once in the grid", () => {
    const today = currentIsoDate();
    const currentMonth = today.slice(0, 7);
    const { result } = renderHook(() => useCalendarMatrix(currentMonth));
    const todays = result.current.flat().filter((c) => c.isToday);
    expect(todays).toHaveLength(1);
    expect(todays[0]!.isoDate).toBe(today);
    expect(todays[0]!.inMonth).toBe(true);
  });
});
