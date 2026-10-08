import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "@/stores/useAppStore";
import { BudgetGhostCard } from "./BudgetGhostCard";

// CalendarHome's drawers use the router once mounted.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
import CalendarHome from "./CalendarHome";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";

/** Premium UX P1-09: no-budget nudge with a ghost heatmap + one CTA. */
describe("BudgetGhostCard", () => {
  it("renders the ghost grid, guidance copy and a budget CTA", async () => {
    const user = userEvent.setup();
    render(<BudgetGhostCard />);
    expect(screen.getByTestId("budget-ghost")).toBeInTheDocument();
    expect(screen.getByText("Set a budget to light up your calendar")).toBeInTheDocument();
    await user.click(screen.getByTestId("budget-ghost-cta"));
    expect(useAppStore.getState().showOnboarding).toBe(true);
  });

  describe("calendar wiring", () => {
    let repo: DexieRepository;

    beforeEach(async () => {
      await resetDatabaseForTests();
      repo = new DexieRepository();
      // Hydration restores these verbatim (P0-04 pattern) — otherwise the
      // real today (October) would overwrite the August fixture.
      window.localStorage.setItem(
        "auraspend-view-prefs",
        JSON.stringify({ activeMonth: "2026-08", activeDate: "2026-08-14", viewMode: "month" })
      );
      useAppStore.setState({
        activeMonth: "2026-08",
        activeDate: "2026-08-14",
        viewMode: "month",
        activeDrawer: null,
        showOnboarding: false,
      });
    });

    it("shows the nudge when the month has no budget, hides it once set", async () => {
      render(
        <StorageProvider repository={repo}>
          <CalendarHome />
        </StorageProvider>
      );
      // Live budget fetch + dynamic calendar chunks starve under
      // parallel-suite load.
      await waitFor(
        () => expect(screen.getByTestId("budget-ghost")).toBeInTheDocument(),
        { timeout: 15000 }
      );

      await repo.setMonthlyBudget({
        monthYear: "2026-08",
        totalBudgetCapCents: 40000,
      });
      await waitFor(
        () => expect(screen.queryByTestId("budget-ghost")).toBeNull(),
        { timeout: 8000 }
      );
    });
  });
});
