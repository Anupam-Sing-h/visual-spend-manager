import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { GlassButton } from "./GlassButton";

describe("GlassButton (S01-T03)", () => {
  it("renders as a button and fires clicks", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();

    render(<GlassButton onClick={onClick}>Save</GlassButton>);
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("meets the 44×44pt touch-target floor via utility classes", () => {
    render(<GlassButton>Add</GlassButton>);
    const el = screen.getByRole("button");

    expect(el.className).toContain("min-h-11"); // 44px
    expect(el.className).toContain("min-w-11");
  });

  it("still renders and responds with prefers-reduced-motion active", async () => {
    // vitest.setup stubs matchMedia(matches:false); flip it to reduced.
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;

    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<GlassButton onClick={onClick}>Reduced</GlassButton>);

    await user.click(screen.getByRole("button", { name: "Reduced" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("has zero critical axe violations in isolation", async () => {
    const { container } = render(
      <main>
        <GlassButton variant="solid">Solid</GlassButton>
        <GlassButton variant="glass" aria-label="Icon-only action">
          ★
        </GlassButton>
      </main>
    );
    await waitFor(async () => {
      const results = await axe.run(container);
      expect(
        results.violations.filter((v: axe.Result) => v.impact === "critical")
      ).toEqual([]);
    });
  });
});
