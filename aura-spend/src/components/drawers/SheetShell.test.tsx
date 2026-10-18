import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const seen = vi.hoisted(() => ({
  root: null as Record<string, unknown> | null,
}));

vi.mock("vaul", () => {
  function Passthrough({ children }: { children: ReactNode }) {
    return <>{children}</>;
  }
  return {
    Drawer: {
      Root: ({
        children,
        ...rest
      }: { children: ReactNode } & Record<string, unknown>) => {
        seen.root = rest;
        return <>{children}</>;
      },
      Portal: Passthrough,
      Overlay: () => null,
      Content: ({ children }: { children: ReactNode }) => (
        <div data-testid="sheet-content">{children}</div>
      ),
      Title: Passthrough,
      Description: Passthrough,
    },
  };
});

import { SheetShell } from "./SheetShell";

describe("SheetShell snap plumbing (P2-03)", () => {
  it("uncontrolled by default: no snap props reach Vaul", () => {
    render(
      <SheetShell open onOpenChange={() => undefined} title="T">
        body
      </SheetShell>
    );
    expect(seen.root).not.toHaveProperty("snapPoints");
    expect(seen.root).not.toHaveProperty("fadeFromIndex");
    expect(seen.root).not.toHaveProperty("activeSnapPoint");
    expect(seen.root).not.toHaveProperty("setActiveSnapPoint");
    expect(screen.getByTestId("sheet-content")).toHaveTextContent("body");
  });

  it("forwards snap points with fadeFromIndex + controlled point", () => {
    const onSnapPointChange = vi.fn();
    render(
      <SheetShell
        open
        onOpenChange={() => undefined}
        title="T"
        snapPoints={[0.5, 1]}
        activeSnapPoint={0.5}
        onSnapPointChange={onSnapPointChange}
      >
        body
      </SheetShell>
    );
    expect(seen.root).toMatchObject({
      snapPoints: [0.5, 1],
      activeSnapPoint: 0.5,
      fadeFromIndex: 1,
    });
    expect(typeof seen.root?.setActiveSnapPoint).toBe("function");
  });

  it("defaults an omitted active point to the first snap", () => {
    const onSnapPointChange = vi.fn();
    render(
      <SheetShell
        open
        onOpenChange={() => undefined}
        title="T"
        snapPoints={[0.5, 1]}
        onSnapPointChange={onSnapPointChange}
      >
        body
      </SheetShell>
    );
    expect(seen.root).toMatchObject({ activeSnapPoint: 0.5 });
  });

  it("stays uncontrolled when snap points lack a change handler", () => {
    render(
      <SheetShell open onOpenChange={() => undefined} title="T" snapPoints={[0.5, 1]}>
        body
      </SheetShell>
    );
    expect(seen.root).not.toHaveProperty("snapPoints");
    expect(seen.root).not.toHaveProperty("activeSnapPoint");
  });
});
