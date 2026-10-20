import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  DAY_TOTAL_MAX_CHARS,
  convertCents,
  formatCents,
  formatDayTotal,
  getCurrencyFormatter,
  parseAmountToCents,
  parseCurrencyRate,
  prepareCurrencyConverter,
  type CurrencyRate,
} from "@/utils/money";

// deterministic PRNG for the fuzz corpus
function mulberry32(seed: number): () => number {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("parseAmountToCents (TECH §8.1 table)", () => {
  it.each([
    ["42", 4200],
    ["42.5", 4250],
    ["42.55", 4255],
    ["42.05", 4205],
    ["42.", 4200],
    ["0.05", 5],
    ["0", 0],
    ["007", 700],
    ["007.5", 750],
    // comma decimals normalize to the same result
    ["42,5", 4250],
    ["42,55", 4255],
    ["0,55", 55],
    ["999999999", 99999999900],
    ["999999999.99", 99999999999],
  ])("parse(%j) -> %i", (input, expected) => {
    expect(parseAmountToCents(input)).toBe(expected);
  });

  it.each([
    "", // empty
    "   ",
    "abc",
    "-42",
    "+42",
    ".5",
    "1e3",
    "12,34.56",
    "12.34,56",
    "1 2",
    "1234567890", // >9 integer digits
    "1.234", // third decimal
    "42.555",
    "1..2",
    "٣٤", // non-ASCII digits
  ])("rejects %j -> null", (input) => {
    expect(parseAmountToCents(input)).toBeNull();
  });

  it("tolerates surrounding whitespace but nothing else", () => {
    expect(parseAmountToCents("  42.5 ")).toBe(4250);
    expect(parseAmountToCents(" 4 2")).toBeNull();
  });

  it("returns null for non-string input (hostile boundary)", () => {
    expect(parseAmountToCents(undefined as unknown as string)).toBeNull();
    expect(parseAmountToCents(null as unknown as string)).toBeNull();
    expect(parseAmountToCents(42 as unknown as string)).toBeNull();
  });

  it("never applies float parsing to user input (source-level gate)", () => {
    const sourcePath = path.resolve(process.cwd(), "src", "utils", "money.ts");
    const source = readFileSync(sourcePath, "utf8");
    expect(source).toMatch(/parseAmountToCents/);
    expect(source).not.toMatch(/\bparseFloat\s*\(/);
    expect(source).not.toMatch(/\bNumber\s*\(/);
  });
});

describe("formatCents (Intl-only display)", () => {
  it.each([
    [125049, "USD", "en-US", "$1,250.49"],
    [5, "USD", "en-US", "$0.05"],
    [0, "USD", "en-US", "$0.00"],
  ])(
    "formatCents(%i, %s, %s) -> %s (tabular-ready)",
    (cents, currency, locale, expected) => {
      expect(formatCents(cents, currency as never, locale)).toBe(expected);
    }
  );

  it("places the € symbol after the amount in de-DE", () => {
    const formatted = formatCents(123456, "EUR", "de-DE");
    expect(formatted.endsWith("€")).toBe(true);
    expect(formatted.replace(/\u00A0|\s/g, "")).toContain("1.234,56");
  });

  it("renders £ with en-GB placement", () => {
    expect(formatCents(999, "GBP", "en-GB")).toBe("£9.99");
  });

  it("renders ₹ natively with Indian digit grouping", () => {
    const formatted = formatCents(10000000, "INR", "en-IN"); // ₹1,00,000.00
    expect(formatted.startsWith("₹")).toBe(true);
    expect(formatted).toContain("1,00,000.00");
  });

  it("handles negative cents deterministically", () => {
    expect(formatCents(-250, "USD", "en-US")).toBe("-$2.50");
  });

  it("rounds defensively when handed a stray float instead of cents", () => {
    expect(formatCents(2450.4, "USD", "en-US")).toBe("$24.50");
    expect(formatCents(2450.6, "USD", "en-US")).toBe("$24.51");
  });

  it("falls back to en-US when navigator is unavailable (SSR guard)", () => {
    vi.stubGlobal("navigator", undefined);
    expect(formatCents(123456, "USD")).toBe("$1,234.56");
    vi.unstubAllGlobals();
  });

  it("falls back to en-US when navigator.language is empty", () => {
    vi.stubGlobal("navigator", { language: "" });
    expect(formatCents(123456, "USD")).toBe("$1,234.56");
    vi.unstubAllGlobals();
  });
});

describe("formatDayTotal (grid-cell display contract: 8 glyphs max)", () => {
  it.each([
    // small values pass through untouched (paise kept when present)
    [4525, "INR", "en-IN", "₹45.25"],
    [99999, "USD", "en-US", "$999.99"],
    // whole values drop paise (week-strip language); fits as-is
    [4500, "INR", "en-IN", "₹45"],
    [5128000, "INR", "en-IN", "₹51,280"],
    [5128000, "USD", "en-US", "$51,280"],
    // over 8 glyphs compacts in the locale's short scale
    [128050, "INR", "en-IN", "₹1.3K"],
    [5128050, "USD", "en-US", "$51.3K"],
    [123456, "USD", "en-US", "$1.2K"],
    // en-IN short scale: lakh and crore, zero-fraction trimmed
    [10000000, "INR", "en-IN", "₹1L"],
    [10547223, "INR", "en-IN", "₹1.1L"],
  ])("formatDayTotal(%i, %s, %s) -> %s", (cents, currency, locale, expected) => {
    expect(formatDayTotal(cents, currency as never, locale)).toBe(expected);
  });

  it("never exceeds the 8-glyph cell budget across a sweep of magnitudes", () => {
    const random = mulberry32(0xd09ca1);
    for (let i = 0; i < 500; i++) {
      const cents = Math.floor(random() * 99999999999);
      for (const currency of ["USD", "INR", "EUR", "GBP"] as const) {
        expect(formatDayTotal(cents, currency, "en-US").length).toBeLessThanOrEqual(DAY_TOTAL_MAX_CHARS);
        expect(formatDayTotal(cents, currency, "en-IN").length).toBeLessThanOrEqual(DAY_TOTAL_MAX_CHARS);
      }
    }
  });

  it("holds the budget at rounding edges (9.99…/99.95 of every magnitude)", () => {
    for (let e = 0; e <= 11; e++) {
      for (const m of [1, 1.05, 1.28, 9.99, 9.9999, 99.95]) {
        const base = Math.floor(m * 10 ** e);
        for (const cents of [base, base + 50]) {
          for (const currency of ["USD", "INR", "EUR", "GBP"] as const) {
            for (const locale of ["en-US", "en-IN"]) {
              expect(
                formatDayTotal(cents, currency, locale).length
              ).toBeLessThanOrEqual(DAY_TOTAL_MAX_CHARS);
            }
          }
        }
      }
    }
  });
});

describe("round-trip property (1k fuzz)", () => {
  it("formatCents(parse(x)) displays every keypad value without float artifacts", () => {
    const random = mulberry32(0xa0a502);

    const randomKeypadString = (): string => {
      const intDigits = 1 + Math.floor(random() * 9); // 1..9
      let intPart = "";
      for (let i = 0; i < intDigits; i++) {
        intPart += Math.floor(random() * 10);
      }
      if (random() < 0.25) {
        intPart = String(Number(intPart)); // sprinkle leading-zero cases
        if (intPart.length > 9) intPart = intPart.slice(0, 9);
      }
      const roll = random();
      let out = intPart;
      if (roll < 0.33) {
        out += "." + Array.from({ length: 1 }, () => Math.floor(random() * 10));
      } else if (roll < 0.66) {
        out +=
          "." +
          Array.from({ length: 2 }, () => Math.floor(random() * 10)).join("");
      } else if (roll < 0.78) {
        out += "," + Math.floor(random() * 10);
      }
      return out;
    };

    for (let i = 0; i < 1000; i++) {
      const raw = randomKeypadString();
      const cents = parseAmountToCents(raw);
      expect(cents).not.toBeNull();

      const formatted = formatCents(cents!, "USD", "en-US");
      const normalizedDisplay = formatted.replace(/[$,]/g, "");

      // rebuild the exact expected display text via pure string logic
      const normalizedInput = raw.replace(",", ".");
      const dotAt = normalizedInput.indexOf(".");
      const intText =
        dotAt >= 0 ? normalizedInput.slice(0, dotAt) : normalizedInput;
      const fracText =
        dotAt >= 0 ? (normalizedInput.slice(dotAt + 1) + "00").slice(0, 2) : "00";
      const major = String(Number(intText)); // parse strips leading zeros

      expect(normalizedDisplay).toBe(`${major}.${fracText}`);
    }
  });
});

describe("parseCurrencyRate & convertCents (issue #28, model a)", () => {
  it.each([
    ["1", "1"],
    ["83.25", "83.25"],
    ["83,25", "83.25"],
    ["0.5", "0.5"],
    ["0,5", "0.5"],
    ["01.50", "1.50"],
    ["000.10", "0.10"],
    ["999999999.999999", "999999999.999999"],
    ["1.0", "1.0"],
  ])("parses %j into normalized text %j", (input, text) => {
    const rate = parseCurrencyRate(input);
    expect(rate).not.toBeNull();
    expect(rate!.text).toBe(text);
    expect(rate!.scale).toBe(text.includes(".") ? text.split(".")[1].length : 0);
  });

  it.each([
    "",
    "   ",
    "0",
    "0.0",
    "0,000",
    "000",
    "-1",
    "+1",
    ".5",
    "1.",
    "1.2345678",
    "1234567890",
    "1e3",
    "abc",
    "1 2",
    "1,2,3",
    "1..2",
  ])("rejects rate %j -> null", (input) => {
    expect(parseCurrencyRate(input)).toBeNull();
  });

  it("returns null for non-string rate input (hostile boundary)", () => {
    expect(parseCurrencyRate(undefined as unknown as string)).toBeNull();
    expect(parseCurrencyRate(null as unknown as string)).toBeNull();
    expect(parseCurrencyRate(83.25 as unknown as string)).toBeNull();
  });

  it("keeps the exact scaled BigInt pair for every grammar-legal rate", () => {
    const rate = parseCurrencyRate("999999999.999999")!;
    expect(rate.scaled).toBe(BigInt("999999999999999"));
    expect(rate.scale).toBe(6);
  });

  it.each([
    [1000, "1", 1000],
    [1000, "2", 2000],
    [1000, "1.5", 1500],
    [2500, "0.5", 1250],
    [1, "0.5", 1],
    [3, "0.5", 2],
    [1, "0.4", 0],
    [100, "1.005", 101],
    [0, "83.25", 0],
    [99999999999, "1", 99999999999],
  ])("converts %i cents at rate %j -> %i (half-up)", (cents, rateText, expected) => {
    const rate = parseCurrencyRate(rateText)!;
    expect(convertCents(cents, rate)).toBe(expected);
  });

  it("returns null for invalid cents or invalid rate objects", () => {
    const valid = parseCurrencyRate("2")!;
    expect(convertCents(-1, valid)).toBeNull();
    expect(convertCents(10.5, valid)).toBeNull();
    expect(convertCents(Number.MAX_SAFE_INTEGER + 1, valid)).toBeNull();
    expect(convertCents(1, { scaled: BigInt(0), scale: 0, text: "0" })).toBeNull();
    expect(
      convertCents(1, { scaled: BigInt(1), scale: -1, text: "1" })
    ).toBeNull();
    expect(
      convertCents(1, { scaled: BigInt(1), scale: 1.5, text: "1" })
    ).toBeNull();
    expect(
      convertCents(1, { scaled: BigInt(1), scale: 7, text: "0.0000001" })
    ).toBeNull();
  });

  it("returns null instead of an unsafe integer when the result overflows", () => {
    const rate = parseCurrencyRate("2")!;
    expect(convertCents(Number.MAX_SAFE_INTEGER, rate)).toBeNull();
    expect(convertCents(Number.MAX_SAFE_INTEGER, parseCurrencyRate("1")!)).toBe(
      Number.MAX_SAFE_INTEGER
    );
  });

  it("reuses prepared half-up arithmetic across a batch without retaining a mutable rate", () => {
    const rate = { ...parseCurrencyRate("0.5")! };
    const convert = prepareCurrencyConverter(rate)!;
    rate.scaled = BigInt(999);
    rate.scale = 0;
    expect([0, 1, 2, 3, 100].map(convert)).toEqual([0, 1, 1, 2, 50]);
    expect(convert(-1)).toBeNull();
    expect(convert(1.5)).toBeNull();
    expect(convert(Number.MAX_SAFE_INTEGER + 1)).toBeNull();
    expect(prepareCurrencyConverter(parseCurrencyRate("2")!)!(Number.MAX_SAFE_INTEGER)).toBeNull();
    expect(prepareCurrencyConverter({ scaled: BigInt(0), scale: 0, text: "0" })).toBeNull();
    expect(prepareCurrencyConverter({ scaled: BigInt(1), scale: 7, text: "0.0000001" })).toBeNull();
  });

  it("never applies float parsing to a rate (source-level gate)", () => {
    const sourcePath = path.resolve(process.cwd(), "src", "utils", "money.ts");
    const source = readFileSync(sourcePath, "utf8");
    expect(source).toMatch(/parseCurrencyRate/);
    expect(source).not.toMatch(/\bparseFloat\s*\(/);
    expect(source).not.toMatch(/\bNumber\s*\(/);
  });
});

describe("getCurrencyFormatter & instance caching (Audit 3.1)", () => {
  it("reuses the same Intl.NumberFormat instance for identical currency and locale", () => {
    const f1 = getCurrencyFormatter("USD", "en-US");
    const f2 = getCurrencyFormatter("USD", "en-US");
    expect(f1).toBe(f2);

    const fInr1 = getCurrencyFormatter("INR", "en-IN");
    const fInr2 = getCurrencyFormatter("INR", "en-IN");
    expect(fInr1).toBe(fInr2);
    expect(fInr1).not.toBe(f1);
  });

  it("formats correctly across all supported currencies (USD, EUR, GBP, INR)", () => {
    expect(formatCents(12345, "USD", "en-US")).toBe("$123.45");
    expect(formatCents(50000, "INR", "en-IN")).toContain("500.00");
    expect(formatCents(9900, "EUR", "fr-FR")).toContain("99,00");
    expect(formatCents(7500, "GBP", "en-GB")).toBe("£75.00");
  });
});
