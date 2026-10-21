/* eslint-disable no-restricted-imports */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { PrintReportView } from "./PrintReportView";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";

let mockSearchParams = new URLSearchParams("month=2026-08");

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams,
  useRouter: () => ({
    back: vi.fn(),
  }),
}));

describe("Print-to-PDF Pipeline (S06-T10 · PRD FR-RPT-03)", () => {
  beforeEach(async () => {
    mockSearchParams = new URLSearchParams("month=2026-08");
    await resetDatabaseForTests();
    const repo = new DexieRepository();
    await repo.getSettings();

    const cat1 = await repo.addCategoryNode({
      name: "Food & Dining",
      icon: "utensils",
      colorHex: "#10b981",
      parentId: null,
      orderIndex: 0,
    });

    const cat2 = await repo.addCategoryNode({
      name: "Housing & Utilities",
      icon: "home",
      colorHex: "#3b82f6",
      parentId: null,
      orderIndex: 1,
    });

    await repo.addTransaction({
      amountCents: 6500,
      type: "expense",
      date: "2026-08-10",
      categoryId: cat1.id,
      note: "Dinner with friends",
      tags: ["restaurant"],
      isRecurring: false,
    });

    await repo.addTransaction({
      amountCents: 120000,
      type: "income",
      date: "2026-08-01",
      categoryId: cat2.id,
      note: "Monthly Salary",
      isRecurring: true,
    });

    await repo.setMonthlyBudget({
      monthYear: "2026-08",
      totalBudgetCapCents: 200000,
    });
  });

  it("renders printable statement with month header, KPIs, category breakdown, and itemized ledger", async () => {
    render(<PrintReportView month="2026-08" />);

    expect(screen.getByTestId("printable-statement")).toBeInTheDocument();
    expect(screen.getByTestId("print-month-title")).toHaveTextContent("August 2026");

    await waitFor(() => {
      expect(screen.getByTestId("print-kpi-spent")).toBeInTheDocument();
      expect(screen.getByTestId("print-kpi-income")).toBeInTheDocument();
      expect(screen.getByTestId("print-category-table")).toBeInTheDocument();
      expect(screen.getByTestId("print-transactions-table")).toBeInTheDocument();
    });
  });

  it("stored zero month budget prints no cap context", async () => {
    const repo = new DexieRepository();
    render(<PrintReportView month="2026-08" />);
    await waitFor(() => expect(screen.getByTestId("print-kpi-budget")).not.toHaveTextContent("No Cap Set"));
    await repo.setMonthlyBudget({ monthYear: "2026-08", totalBudgetCapCents: 0 });
    await waitFor(() => expect(screen.getByTestId("print-kpi-budget")).toHaveTextContent("No Cap Set"));
  });

  it("resolves month dynamically from query parameter without path restrictions", async () => {
    mockSearchParams = new URLSearchParams("month=2026-09");
    render(<PrintReportView />);

    expect(screen.getByTestId("printable-statement")).toBeInTheDocument();
    expect(screen.getByTestId("print-month-title")).toHaveTextContent("September 2026");
  });

  it("triggers window.print on print button click", async () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    render(<PrintReportView month="2026-08" />);

    const printBtn = screen.getByTestId("print-trigger-button");
    fireEvent.click(printBtn);

    expect(printSpy).toHaveBeenCalled();
    printSpy.mockRestore();
  });

  it("filtered mode renders the query-scoped view grouped by day (ledger parity)", async () => {
    mockSearchParams = new URLSearchParams(
      "month=2026-08&q=Dinner&type=expense&from=2026-08-01&to=2026-08-31"
    );
    render(<PrintReportView />);

    expect(screen.getByTestId("printable-statement")).toBeInTheDocument();
    expect(screen.getByTestId("print-month-title")).toHaveTextContent(
      "Filtered Statement"
    );
    await waitFor(() => {
      expect(screen.getByTestId("print-filter-summary")).toHaveTextContent(
        /Dinner/
      );
      // Only the matching dinner row appears, grouped under its day header.
      expect(screen.getByTestId("print-transactions-table")).toBeInTheDocument();
      expect(screen.getAllByTestId("print-day-total")).toHaveLength(1);
    });
    expect(screen.queryByText("Monthly Salary")).not.toBeInTheDocument();
  });
});
