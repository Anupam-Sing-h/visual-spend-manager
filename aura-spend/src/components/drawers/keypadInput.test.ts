import { describe, expect, it } from "vitest";
import { applyKeypadPress, type KeypadKey } from "./keypadInput";

/**
 * Input machine table (S03-T07 verification #1): hard constraints proven
 * key-by-key. Invalid presses are ignored — never truncated silently.
 */
describe("applyKeypadPress — input machine", () => {
  it("builds ordinary integers", () => {
    let display = "0";
    for (const key of ["4", "5", "0"] as KeypadKey[]) {
      display = applyKeypadPress(display, key);
    }
    expect(display).toBe("450");
  });

  it("leading zero is replaced by the first significant digit", () => {
    expect(applyKeypadPress("0", "4")).toBe("4");
  });

  it("double-zero guard: '0'+'0' stays '0'", () => {
    expect(applyKeypadPress("0", "0")).toBe("0");
  });

  it("mid-number zeros accumulate normally", () => {
    // "10" → "100" → "1000" (no leading-zero guard past the first digit).
    expect(applyKeypadPress(applyKeypadPress("10", "0"), "0")).toBe("1000");
  });

  it("caps at exactly 9 integer digits; the 10th is ignored", () => {
    let display = "123456789";
    display = applyKeypadPress(display, "1");
    expect(display).toBe("123456789");
    // fraction still allowed at the ceiling
    expect(applyKeypadPress(display, ".")).toBe("123456789.");
  });

  it("decimal grammar: first '.' becomes '0.', seconds are ignored", () => {
    expect(applyKeypadPress("0", ".")).toBe("0.");
    expect(applyKeypadPress(applyKeypadPress("42", "."), ".")).toBe("42.");
  });

  it("fraction caps at exactly 2 digits; the 3rd is ignored", () => {
    expect(applyKeypadPress(applyKeypadPress("0.5", "5"), "5")).toBe("0.55");
  });

  it("digits after a full fraction change nothing", () => {
    expect(applyKeypadPress("42.50", "7")).toBe("42.50");
  });

  it("backspace removes one character and bottoms out at '0'", () => {
    expect(applyKeypadPress("42.5", "backspace")).toBe("42.");
    expect(applyKeypadPress("42.", "backspace")).toBe("42");
    expect(applyKeypadPress("0", "backspace")).toBe("0");
    expect(applyKeypadPress("5", "backspace")).toBe("0");
  });

  it("full journey: 1 2 . 9 9 backspace 5 → '12.95'", () => {
    const keys: KeypadKey[] = ["1", "2", ".", "9", "9", "backspace", "5"];
    const final = keys.reduce(applyKeypadPress, "0");
    expect(final).toBe("12.95");
  });
});
