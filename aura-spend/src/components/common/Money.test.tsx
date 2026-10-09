import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Money } from "./Money";

/** Premium UX P1-02 (§6): symbol/integer/decimals split, auto vs exact. */
describe("Money", () => {
  it("hides .00 in auto summaries but keeps the exact sr-only amount", () => {
    const { container } = render(<Money cents={51800} currency="INR" locale="en-IN" precision="auto" />);
    const visible = container.querySelector('[aria-hidden="true"]')!;
    expect(visible.textContent).not.toContain(".00");
    expect(visible.textContent).toContain("518");
    expect(container.querySelector(".sr-only")!.textContent).toBe("₹518.00");
  });

  it("groups lakhs in en-IN", () => {
    const { container } = render(<Money cents={10000000} currency="INR" locale="en-IN" precision="auto" />);
    expect(container.querySelector('[aria-hidden="true"]')!.textContent).toContain("1,00,000");
  });

  it("shows decimals for non-whole auto amounts", () => {
    const { container } = render(<Money cents={128050} currency="INR" locale="en-IN" precision="auto" />);
    expect(container.querySelector('[aria-hidden="true"]')!.textContent).toContain("50");
  });

  it("exact always shows decimals (ledger/drawer language)", () => {
    const { container } = render(<Money cents={51800} currency="USD" locale="en-US" precision="exact" />);
    expect(container.querySelector('[aria-hidden="true"]')!.textContent).toContain(".00");
  });

  it("formats USD and EUR natively", () => {
    const usd = render(<Money cents={14250} currency="USD" locale="en-US" precision="exact" />);
    expect(usd.container.querySelector(".sr-only")!.textContent).toBe("$142.50");
    usd.unmount();
    const eur = render(<Money cents={14250} currency="EUR" locale="de-DE" precision="exact" />);
    expect(eur.container.querySelector(".sr-only")!.textContent).toContain("142,50");
  });

  it("srCents announces the final figure while the display rolls (§7.1)", () => {
    const { container } = render(
      <Money cents={100} currency="USD" locale="en-US" precision="auto" srCents={14250} />
    );
    expect(container.querySelector('[aria-hidden="true"]')!.textContent).toContain("1");
    expect(container.querySelector(".sr-only")!.textContent).toBe("$142.50");
  });

  it("uses the true minus U+2212 for negatives, never hyphen-minus", () => {
    const { container } = render(<Money cents={-5000} currency="USD" locale="en-US" precision="auto" />);
    const text = container.textContent!;
    expect(text).toContain("−");
    expect(text).not.toContain("-");
    expect(container.querySelector(".sr-only")!.textContent).toBe("−$50.00");
  });

  it("styles symbol/integer/decimals per §6 and stays tabular", () => {
    const { container } = render(<Money cents={14250} currency="USD" locale="en-US" precision="exact" testId="m" />);
    const root = screen.getByTestId("m");
    expect(root.className).toContain("tabular");
    const symbol = container.querySelector(".text-\\[0\\.8em\\]");
    expect(symbol!.textContent).toBe("$");
    const decimals = [...container.querySelectorAll(".text-\\[0\\.75em\\]")]
      .map((el) => el.textContent)
      .join("");
    expect(decimals).toBe(".50");
  });
});
