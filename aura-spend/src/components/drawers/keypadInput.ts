/**
 * Keypad input state machine (PRD FR-LOG-01 · S03-T07).
 *
 * Pure string transformation — the display NEVER passes through float
 * parsing; `parseAmountToCents` folds the final string at submit (the only
 * doorway into integer cents, I01).
 *
 * Grammar: 1–9 integer digits + optional 2-decimal fraction.
 * Invalid presses are IGNORED (state unchanged) — never truncated silently.
 */

export type KeypadKey =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "."
  | "backspace";

export const MAX_INTEGER_DIGITS = 9;
export const MAX_FRACTION_DIGITS = 2;

function splitDisplay(display: string): { int: string; frac: string } {
  const dotAt = display.indexOf(".");
  if (dotAt === -1) return { int: display, frac: "" };
  return { int: display.slice(0, dotAt), frac: display.slice(dotAt + 1) };
}

/**
 * Apply one key press to the current display string.
 * `"0" + "4"` → `"4"` · `"42" + "."` → `"42."` · `"999999999" + "1"` → same.
 */
export function applyKeypadPress(display: string, key: KeypadKey): string {
  if (key === "backspace") {
    const next = display.slice(0, -1);
    return next === "" ? "0" : next;
  }

  if (key === ".") {
    // A second separator is ignored outright.
    return display.includes(".") ? display : `${display}.`;
  }

  const digit = Number(key); // 0..9
  const { int, frac } = splitDisplay(display);

  if (display.includes(".")) {
    // Fraction full → ignore.
    if (frac.length >= MAX_FRACTION_DIGITS) return display;
    return `${display}${digit}`;
  }

  // Leading-zero guards: "0"+"0" stays "0"; "0"+digit replaces.
  if (int === "0") {
    return digit === 0 ? display : String(digit);
  }

  // Integer ceiling → ignore.
  if (int.length >= MAX_INTEGER_DIGITS) return display;

  return `${display}${digit}`;
}
