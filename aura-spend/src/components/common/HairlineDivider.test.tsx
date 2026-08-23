import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HairlineDivider } from "./HairlineDivider";

describe("HairlineDivider (S01-T03)", () => {
  it("is exactly 1px tall and uses the theme hairline token", () => {
    const { getByRole } = render(<HairlineDivider />);
    const el = getByRole("separator");

    expect(el.style.height).toBe("1px");
    expect(el.style.backgroundColor).toBe("var(--hairline)");
    expect(el.getAttribute("aria-orientation")).toBe("horizontal");
  });

  it("supports vertical orientation at exactly 1px wide", () => {
    const { getByRole } = render(<HairlineDivider orientation="vertical" />);
    const el = getByRole("separator");

    expect(el.style.width).toBe("1px");
    expect(el.getAttribute("aria-orientation")).toBe("vertical");
  });
});
