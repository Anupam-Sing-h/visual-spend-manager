import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SwipeRow } from "./SwipeRow";

function Harness({
  onOpenChange,
  onReveal,
  onRowClick,
}: {
  onOpenChange?: (rowId: string | null) => void;
  onReveal?: () => void;
  onRowClick?: (rowId: string) => void;
}) {
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  return (
    <>
      <SwipeRow
        rowId="a"
        openRowId={openRowId}
        onOpenChange={(id) => {
          setOpenRowId(id);
          onOpenChange?.(id);
        }}
        leadingAction={<button type="button" data-testid="action-edit">Edit</button>}
        trailingAction={<button type="button" data-testid="action-delete">Delete</button>}
        onReveal={onReveal}
      >
        <button type="button" data-testid="row-a" onClick={() => onRowClick?.("a")}>
          row a
        </button>
      </SwipeRow>
      <SwipeRow
        rowId="b"
        openRowId={openRowId}
        onOpenChange={(id) => {
          setOpenRowId(id);
          onOpenChange?.(id);
        }}
        leadingAction={<button type="button" data-testid="action-edit">Edit</button>}
        trailingAction={<button type="button" data-testid="action-delete">Delete</button>}
      >
        <button type="button" data-testid="row-b" onClick={() => onRowClick?.("b")}>
          row b
        </button>
      </SwipeRow>
    </>
  );
}

function pointerProps(x: number, y = 50) {
  return { clientX: x, clientY: y, button: 0, isPrimary: true, pointerType: "touch" } as const;
}

function rowEl(id: "a" | "b"): HTMLElement {
  const row = screen.getByTestId(`row-${id}`);
  return row.closest('[data-testid="swipe-row"]')!;
}

function drag(el: HTMLElement, fromX: number, toXs: number[]) {
  fireEvent.pointerDown(el, pointerProps(fromX));
  for (const x of toXs) fireEvent.pointerMove(el, pointerProps(x));
  fireEvent.pointerUp(el, pointerProps(toXs[toXs.length - 1]!));
}

describe("SwipeRow (P2-02)", () => {
  it("tap passes through to the row (no actions, click fires)", () => {
    const clicks: string[] = [];
    render(<Harness onRowClick={(id) => clicks.push(id)} />);
    const el = rowEl("a");
    fireEvent.pointerDown(el, pointerProps(200));
    fireEvent.pointerUp(el, pointerProps(200));
    fireEvent.click(screen.getByTestId("row-a"));
    expect(clicks).toEqual(["a"]);
    expect(screen.queryByTestId("action-delete")).not.toBeInTheDocument();
  });

  it("swipe left past commit reveals Delete and reports open", () => {
    const onOpenChange = vi.fn();
    const onReveal = vi.fn();
    render(<Harness onOpenChange={onOpenChange} onReveal={onReveal} />);
    drag(rowEl("a"), 200, [150, 110, 90]);
    expect(rowEl("a")).toHaveAttribute("data-side", "-1");
    expect(screen.getByTestId("action-delete")).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith("a");
    expect(onReveal).toHaveBeenCalledTimes(1);
  });

  it("swipe right past commit reveals Edit", () => {
    render(<Harness />);
    drag(rowEl("b"), 100, [150, 190, 210]);
    expect(rowEl("b")).toHaveAttribute("data-side", "1");
    expect(screen.getByTestId("action-edit")).toBeInTheDocument();
  });

  it("short drag snaps back shut and swallows the row click", () => {
    const clicks: string[] = [];
    render(<Harness onRowClick={(id) => clicks.push(id)} />);
    const el = rowEl("a");
    drag(el, 200, [185]);
    expect(el).toHaveAttribute("data-side", "0");
    // The browser's post-drag click must not open the editor.
    fireEvent.click(screen.getByTestId("row-a"));
    expect(clicks).toEqual([]);
  });

  it("vertical drift abandons to the scroller (tap still works)", () => {
    const clicks: string[] = [];
    render(<Harness onRowClick={(id) => clicks.push(id)} />);
    const el = rowEl("a");
    fireEvent.pointerDown(el, pointerProps(200, 50));
    fireEvent.pointerMove(el, pointerProps(205, 110));
    fireEvent.pointerUp(el, pointerProps(205, 110));
    expect(el).toHaveAttribute("data-side", "0");
    fireEvent.click(screen.getByTestId("row-a"));
    expect(clicks).toEqual(["a"]);
  });

  it("opening a second row shuts the first (single open)", () => {
    render(<Harness />);
    drag(rowEl("a"), 200, [150, 110, 90]);
    expect(rowEl("a")).toHaveAttribute("data-side", "-1");
    drag(rowEl("b"), 200, [150, 110, 90]);
    expect(rowEl("b")).toHaveAttribute("data-side", "-1");
    expect(rowEl("a")).toHaveAttribute("data-side", "0");
  });

  it("ignores non-primary and non-left-button presses", () => {
    render(<Harness />);
    const el = rowEl("a");
    fireEvent.pointerDown(el, { clientX: 200, clientY: 50, button: 2, isPrimary: false, pointerType: "mouse" });
    fireEvent.pointerMove(el, { clientX: 50, clientY: 50, button: 2, isPrimary: false, pointerType: "mouse" });
    fireEvent.pointerUp(el, { clientX: 50, clientY: 50, button: 2, isPrimary: false, pointerType: "mouse" });
    expect(el).toHaveAttribute("data-side", "0");
    expect(screen.queryByTestId("action-delete")).not.toBeInTheDocument();
  });
});
