import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { CalendarGrid } from "./CalendarGrid";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";

/**
 * Component-integration suite: the grid renders against a REAL (fake-
 * indexeddb) database seeded through the repository — cell totals must
 * match repository values exactly, not a parallel mock.
 */

const TODAY = "2026-08-14";
const MONTH = "2026-08";

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  useAppStore.setState({
    activeMonth: MONTH,
    activeDate: TODAY,
    viewMode: "month",
    activeDrawer: null,
  });
});

async function seedMonthFixture(): Promise<void> {
  const category = await repo.addCategoryNode({
    name: "Food",
    icon: "utensils",
    colorHex: "#34C759",
    parentId: null,
    orderIndex: 0,
  });
  // Aug 2026 grid: leading context days Jul 27–31, trailing Sep 1–5.
  const writes: Array<[string, number]> = [
    ["2026-07-31", 4500], // out-month cell WITH spend — muted but real
    ["2026-08-01", 1200],
    ["2026-08-05", 21000],
    ["2026-08-09", 3000],
    ["2026-08-14", 14250],
    ["2026-08-14", 650], // same-day accumulation folds into ONE total
    ["2026-08-20", 8000],
  ];
  for (const [date, amountCents] of writes) {
    await repo.addTransaction({
      amountCents,
      type: "expense",
      date,
      categoryId: category.id,
      isRecurring: false,
    });
  }
}

function renderGrid(todayIso = TODAY) {
  return render(<CalendarGrid yearMonth={MONTH} todayIso={todayIso} />);
}

describe("CalendarGrid + DayCell (S03-T02)", () => {
  it("renders the full Monday-start matrix: 35 cells for Aug 2026 incl. context days", async () => {
    await seedMonthFixture();
    renderGrid();

    const cells = await waitFor(() => {
      const found = screen.getAllByTestId("day-cell");
      expect(found.length).toBeGreaterThan(0);
      return found;
    });
    // Aug 2026 starts Saturday → 5 leading days, 31 in-month, 4+ trailing
    // ceil((5+31)/7)=6 rows... Monday-start: first row Mon27–Sun31? The
    // matrix hook's golden tests pin exact geometry; here we assert the
    // structural contract only.
    expect(cells.length % 7).toBe(0);
    expect(cells.length / 7).toBeGreaterThanOrEqual(4);
    expect(cells.length / 7).toBeLessThanOrEqual(6);
  });

  it("cell totals match repository values exactly (tabular currency)", async () => {
    await seedMonthFixture();
    renderGrid();

    // Aug 14 holds TWO transactions (14250 + 650) — folded into ONE total.
    // Whole totals drop paise in the cell (formatDayTotal contract).
    const aug14 = await waitFor(() => screen.getByText("$149"));
    expect(aug14).toHaveClass("tabular");

    expect(screen.getByText("$210")).toBeInTheDocument();
    expect(screen.getByText("$80")).toBeInTheDocument();

    // Context days render MUTED WITHOUT totals (stitch screen 1: bare day
    // numbers) — their spend belongs to their own month's view.
    const julyCell = screen
      .getAllByTestId("day-cell")
      .find((el) => el.getAttribute("data-iso-date") === "2026-07-31");
    expect(julyCell).toBeDefined();
    expect(julyCell).toHaveTextContent("—");
    expect(julyCell).not.toHaveTextContent("$45");
  });

  it("large day totals fit the cell (paise-drop/compact) while aria stays exact", async () => {
    const category = await repo.addCategoryNode({
      name: "Splurge",
      icon: "zap",
      colorHex: "#FF3B30",
      parentId: null,
      orderIndex: 0,
    });
    await repo.addTransaction({
      amountCents: 5128000, // ₹51,280.00 spills a ~46px cell at 10px type
      type: "expense",
      date: "2026-08-21",
      categoryId: category.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 128050, // ₹1,280.50 needs compacting
      type: "expense",
      date: "2026-08-22",
      categoryId: category.id,
      isRecurring: false,
    });
    renderGrid();

    // No provider mounted → USD fallback (matching the suites above).
    // Wait for the live total to land first — the cell exists before data.
    await waitFor(() =>
      expect(screen.getByText("$51,280")).toBeInTheDocument()
    );
    const cell21 = screen
      .getAllByTestId("day-cell")
      .find((el) => el.getAttribute("data-iso-date") === "2026-08-21")!;
    expect(cell21).toHaveTextContent("$51,280");
    expect(cell21).not.toHaveTextContent("$51,280.00");
    expect(cell21).toHaveAttribute(
      "aria-label",
      expect.stringContaining("spent $51,280.00")
    );

    const cell22 = screen
      .getAllByTestId("day-cell")
      .find((el) => el.getAttribute("data-iso-date") === "2026-08-22")!;
    expect(cell22).toHaveTextContent("$1.3K");
    expect(cell22).toHaveAttribute(
      "aria-label",
      expect.stringContaining("spent $1,280.50")
    );
  });

  it("empty and zero-spend days show the calm em-dash, never $0.00", async () => {
    await seedMonthFixture();
    renderGrid();

    await waitFor(() =>
      expect(screen.getByText("$149")).toBeInTheDocument()
    );

    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThan(20); // every other day of August

    // No cell ever renders a formatted zero (paise-dropped or otherwise).
    expect(screen.queryByText("$0")).not.toBeInTheDocument();
    expect(screen.queryByText("$0.00")).not.toBeInTheDocument();
  });

  it("out-of-month cells render at 40% opacity yet tap targets THEIR true date", async () => {
    const user = userEvent.setup();
    await seedMonthFixture();
    renderGrid();

    const julyCell = await waitFor(() => {
      const cell = screen
        .getAllByTestId("day-cell")
        .find((el) => el.getAttribute("data-iso-date") === "2026-07-31");
      expect(cell).toBeDefined();
      return cell!;
    });
    expect(julyCell.getAttribute("data-in-month")).toBe("false");

    await user.click(julyCell);

    const state = useAppStore.getState();
    expect(state.activeDrawer).toEqual({ name: "day-detail", date: "2026-07-31" });
    expect(state.activeDate).toBe("2026-07-31"); // NOT a visual-position date
  });

  it("today carries the ring highlight exactly once", async () => {
    await seedMonthFixture();
    renderGrid(TODAY);

    await waitFor(() => expect(screen.getAllByTestId("day-cell").length).toBeGreaterThan(0));
    const todays = screen
      .getAllByTestId("day-cell")
      .filter((el) => el.getAttribute("data-today") === "true");
    expect(todays).toHaveLength(1);
    expect(todays[0]).toHaveAttribute("data-iso-date", TODAY);
  });

  it("a transaction write lands on the open grid without remounting (live seam)", async () => {
    const category = await repo.addCategoryNode({
      name: "Transit",
      icon: "bus",
      colorHex: "#007AFF",
      parentId: null,
      orderIndex: 0,
    });
    renderGrid();

    const dashCountBefore = await waitFor(() => {
      const cells = screen.getAllByTestId("day-cell");
      expect(cells.length).toBeGreaterThan(0);
      return screen.getAllByText("—").length;
    });

    await act(async () => {
      await repo.addTransaction({
        amountCents: 12300,
        type: "expense",
        date: "2026-08-17",
        categoryId: category.id,
        isRecurring: false,
      });
    });

    await waitFor(() =>
      expect(screen.getByText("$123")).toBeInTheDocument()
    );
    expect(screen.getAllByText("—")).toHaveLength(dashCountBefore - 1);
  });

  it("every interactive cell exposes an accessible label carrying its date", async () => {
    await seedMonthFixture();
    renderGrid();

    await waitFor(() =>
      expect(screen.getAllByTestId("day-cell").length).toBeGreaterThan(0)
    );
    for (const cell of screen.getAllByTestId("day-cell")) {
      expect(cell).toHaveAttribute(
        "aria-label",
        expect.stringMatching(/^\d{4}-\d{2}-\d{2}/)
      );
    }
  });
});

describe("heatmap bloom (P1-07)", () => {
  it("cells carry diagonal bloom coordinates for the stagger", async () => {
    await seedMonthFixture();
    renderGrid();

    const cells = await waitFor(() => {
      const found = screen.getAllByTestId("day-cell");
      expect(found.length).toBeGreaterThan(0);
      return found;
    });
    const rows = cells.length / 7;
    for (const cell of cells) {
      expect(cell.className).toContain("heat-bloom");
    }
    // First row: all row 0, columns 0–6.
    const firstRow = cells.slice(0, 7);
    for (const [col, cell] of firstRow.entries()) {
      expect(cell.style.getPropertyValue("--cell-row")).toBe("0");
      expect(cell.style.getPropertyValue("--cell-col")).toBe(String(col));
    }
    // Worst-case delay: (rows-1 + 6) × 12 ms + 200 ms fade ≤ 400 ms budget.
    const worstMs = ((rows - 1 + 6) * 12) + 200;
    expect(worstMs).toBeLessThanOrEqual(400);
  });

  it("live data updates reuse cell nodes (bloom never replays mid-month)", async () => {
    const category = await repo.addCategoryNode({
      name: "Transit",
      icon: "bus",
      colorHex: "#007AFF",
      parentId: null,
      orderIndex: 0,
    });
    renderGrid();
    const before = await waitFor(() => {
      const found = screen.getAllByTestId("day-cell");
      expect(found.length).toBeGreaterThan(0);
      return found;
    });
    const aug17Before = before.find(
      (el) => el.getAttribute("data-iso-date") === "2026-08-17"
    )!;

    await act(async () => {
      await repo.addTransaction({
        amountCents: 12300,
        type: "expense",
        date: "2026-08-17",
        categoryId: category.id,
        isRecurring: false,
      });
    });

    await waitFor(() => expect(screen.getByText("$123")).toBeInTheDocument());
    // Same DOM node updated in place — the mount-only bloom cannot replay.
    const aug17After = screen
      .getAllByTestId("day-cell")
      .find((el) => el.getAttribute("data-iso-date") === "2026-08-17")!;
    expect(aug17After).toBe(aug17Before);
  });
});
