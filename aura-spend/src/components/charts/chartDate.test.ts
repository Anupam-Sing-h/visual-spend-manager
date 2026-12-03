import { afterEach, describe, expect, it, vi } from "vitest";
import { formatCents } from "@/utils/money";
import { formatChartDayLabel, formatChartTooltip } from "./chartDate";

describe("chartDate helpers (issue #17)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("formats ISO dates into locale-aware month-day strings without timezone shift", () => {
    expect(formatChartDayLabel("2026-10-18", "en-US")).toBe("Oct 18");
    expect(formatChartDayLabel("2026-10-01", "en-US")).toBe("Oct 1");
    expect(formatChartDayLabel("2026-10-18", "en-IN")).toBe("18 Oct");
  });

  it("handles omitted/blank locale and undefined navigator fallback", () => {
    expect(formatChartDayLabel("2026-10-18", "   ")).toBe(
      formatChartDayLabel("2026-10-18")
    );
    vi.stubGlobal("navigator", undefined);
    expect(formatChartDayLabel("2026-10-18")).toBe("Oct 18");
  });

  it("returns invalid or non-ISO dates safely unchanged", () => {
    expect(formatChartDayLabel("2026-02-30", "en-US")).toBe("2026-02-30");
    expect(formatChartDayLabel("2026-13-01", "en-US")).toBe("2026-13-01");
    expect(formatChartDayLabel("not-a-date", "en-US")).toBe("not-a-date");
  });

  it("renders friendly No spend text for zero cents and passes locale consistently to amount formatting", () => {
    expect(formatChartTooltip("2026-10-18", 0, "USD", "en-US")).toBe(
      "Oct 18 · No spend"
    );
    expect(formatChartTooltip("2026-10-18", 0, "INR", "en-IN")).toBe(
      "18 Oct · No spend"
    );
    expect(formatChartTooltip("2026-10-18", 2500, "USD", "en-US")).toBe(
      "Oct 18 · $25.00"
    );
    expect(formatChartTooltip("2026-10-18", 12345600, "INR", "en-IN")).toBe(
      `18 Oct · ${formatCents(12345600, "INR", "en-IN")}`
    );
  });
});
