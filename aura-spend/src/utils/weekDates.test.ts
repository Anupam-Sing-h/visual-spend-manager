import { describe, expect, it } from "vitest";
import { addIsoDays, mondayOf, weekDatesFor } from "./weekDates";

describe("weekDates — timezone-naive string math (S03-T05)", () => {
  it("Aug 14 2026 (Friday) resolves to the Mon Aug 10 – Sun Aug 16 week", () => {
    expect(mondayOf("2026-08-14")).toBe("2026-08-10");
    expect(weekDatesFor("2026-08-14")).toEqual([
      "2026-08-10",
      "2026-08-11",
      "2026-08-12",
      "2026-08-13",
      "2026-08-14",
      "2026-08-15",
      "2026-08-16",
    ]);
  });

  it("a Monday maps onto itself", () => {
    expect(mondayOf("2026-08-10")).toBe("2026-08-10");
  });

  it("a Sunday closes its own week (no forward spill)", () => {
    expect(mondayOf("2026-08-16")).toBe("2026-08-10");
  });

  it("week boundaries cross month and year edges intact", () => {
    // Jul 27 2026 is a Monday; Aug 2 the next.
    expect(weekDatesFor("2026-07-31")[0]).toBe("2026-07-27");
    expect(weekDatesFor("2026-07-31")[6]).toBe("2026-08-02");
    // Dec 28 2026 Monday → Jan 3 2027 Sunday.
    expect(weekDatesFor("2026-12-31")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });

  it("leap-day arithmetic stays exact", () => {
    expect(addIsoDays("2028-02-27", 2)).toBe("2028-02-29");
    expect(addIsoDays("2026-02-27", 2)).toBe("2026-03-01");
    expect(addIsoDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("rejects malformed dates loudly instead of shifting garbage", () => {
    expect(() => weekDatesFor("2026-13-40")).toThrow(RangeError);
    expect(() => addIsoDays("August 14", 1)).toThrow(RangeError);
  });
});
