import { describe, expect, it } from "vitest";
import { displayCents } from "./displayCents";

describe("displayCents", () => {
  it("rounds to whole major units (presentation-only)", () => {
    expect(displayCents(137520)).toBe(137500);
    expect(displayCents(137549)).toBe(137500);
    expect(displayCents(137550)).toBe(137600);
    expect(displayCents(0)).toBe(0);
  });
});
