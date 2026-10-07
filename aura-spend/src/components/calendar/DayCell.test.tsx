import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useThemeStore } from "@/stores/useThemeStore";
import { DayCell } from "./DayCell";

const BASE = {
  isoDate: "2026-08-14",
  dayNumber: 14,
  inMonth: true,
  isToday: false,
  totalLabel: null as string | null,
  onSelect: () => undefined,
};

/** Premium UX P1-04: selection ring + v2 today disc (legacy ring frozen). */
describe("DayCell selection and today markers", () => {
  afterEach(() => {
    useThemeStore.setState({ theme: "frost-light" });
  });

  it("marks the selected day with data-selected and a hairline ring (v2)", () => {
    useThemeStore.setState({ theme: "porcelain" });
    render(<DayCell {...BASE} selected />);
    const cell = screen.getByTestId("day-cell");
    expect(cell).toHaveAttribute("data-selected", "true");
    expect(cell.className).toContain("ring-1");
    expect(cell.className).toContain("ring-hairline");
  });

  it("unselected days carry no selection marker", () => {
    useThemeStore.setState({ theme: "porcelain" });
    render(<DayCell {...BASE} />);
    const cell = screen.getByTestId("day-cell");
    expect(cell).not.toHaveAttribute("data-selected");
    expect(cell.className).not.toContain("ring-1");
  });

  it("v2 today renders a filled accent disc behind the number", () => {
    useThemeStore.setState({ theme: "midnight" });
    render(<DayCell {...BASE} isToday />);
    const cell = screen.getByTestId("day-cell");
    expect(cell).toHaveAttribute("data-today", "true");
    // No whole-cell accent ring anymore (focus-visible keeps its own) —
    // the disc carries the meaning.
    expect(cell.className).not.toMatch(/(^|\s)ring-accent(\s|$)/);
    const disc = screen.getByText("14");
    expect(disc.className).toContain("bg-accent");
    expect(disc.className).toContain("text-on-accent");
    expect(disc.className).toContain("rounded-full");
  });

  it("legacy today keeps the frozen accent ring", () => {
    useThemeStore.setState({ theme: "frost-light" });
    render(<DayCell {...BASE} isToday />);
    const cell = screen.getByTestId("day-cell");
    expect(cell.className).toContain("ring-2");
    expect(cell.className).toContain("ring-accent");
    expect(screen.getByText("14").className).toContain("text-accent");
  });

  it("today + selected combine disc and ring without conflict (v2)", () => {
    useThemeStore.setState({ theme: "evergreen" });
    render(<DayCell {...BASE} isToday selected />);
    const cell = screen.getByTestId("day-cell");
    expect(cell).toHaveAttribute("data-today", "true");
    expect(cell).toHaveAttribute("data-selected", "true");
    expect(screen.getByText("14").className).toContain("bg-accent");
  });

  it("tapping selects the cell's true date", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<DayCell {...BASE} onSelect={onSelect} />);
    await user.click(screen.getByTestId("day-cell"));
    expect(onSelect).toHaveBeenCalledWith("2026-08-14");
  });

  it("carries the diagonal bloom coordinates (P1-07)", () => {
    render(<DayCell {...BASE} bloomRow={5} bloomCol={6} />);
    const cell = screen.getByTestId("day-cell");
    expect(cell.className).toContain("heat-bloom");
    expect(cell.style.getPropertyValue("--cell-row")).toBe("5");
    expect(cell.style.getPropertyValue("--cell-col")).toBe("6");
  });
});
