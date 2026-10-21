import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useAppStore } from "@/stores/useAppStore";
import { KpiCard } from "./KpiCard";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  window.localStorage.removeItem("auraspend-kpi-collapsed");
  useAppStore.setState({ activeMonth: "2026-08", activeDate: "2026-08-14", viewMode: "month", activeDrawer: null });
});

function renderSummary() {
  return render(<StorageProvider repository={repo}><KpiCard yearMonth="2026-08" todayIso="2026-08-14" /></StorageProvider>);
}

describe("optional month budget control", () => {
  it.each(["missing", "zero"])("keeps the %s budget summary compact with an editor and no usage chip", async (kind) => {
    if (kind === "zero") await repo.setMonthlyBudget({ monthYear: "2026-08", totalBudgetCapCents: 0 });
    renderSummary();
    expect(await screen.findByTestId("kpi-budget-edit")).toBeInTheDocument();
    expect(screen.getByTestId("kpi-collapse-toggle")).toHaveAccessibleName("Expand KPI card");
    expect(screen.queryByTestId("kpi-chip")).toBeNull();
    expect(screen.queryByTestId("budget-ghost")).toBeNull();
  });

  it("opens the editor for the viewed month rather than the current month", async () => {
    const user = userEvent.setup();
    renderSummary();
    await user.click(await screen.findByTestId("kpi-budget-edit"));
    expect(useAppStore.getState().activeDrawer).toEqual({ name: "overspend", month: "2026-08" });
  });

  it("a positive month budget adds the usage chip and keeps budget management", async () => {
    renderSummary();
    expect(await screen.findByTestId("kpi-budget-edit")).toBeInTheDocument();
    expect(screen.queryByTestId("kpi-chip")).toBeNull();
    await repo.setMonthlyBudget({ monthYear: "2026-08", totalBudgetCapCents: 40000 });
    await waitFor(() => expect(screen.getByTestId("kpi-chip")).toHaveTextContent("left"), { timeout: 8000 });
    expect(screen.getByTestId("kpi-budget-edit")).toBeInTheDocument();
  });
});
