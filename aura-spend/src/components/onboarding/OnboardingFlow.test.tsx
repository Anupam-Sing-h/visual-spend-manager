import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { useAppStore } from "@/stores/useAppStore";
import { OnboardingHost } from "./OnboardingFlow";

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  useAppStore.setState({
    activeMonth: "2026-08", activeDate: "2026-08-14",
    viewMode: "month", activeDrawer: null,
  });
});

function renderHost() {
  return render(<StorageProvider repository={repo}><OnboardingHost /></StorageProvider>);
}

async function addCategory(cap?: number) {
  return repo.addCategoryNode({
    name: "Food", icon: "utensils", colorHex: "#34C759", parentId: null, orderIndex: 0,
    ...(cap === undefined ? {} : { monthlyBudgetCapCents: cap }),
  });
}

describe("inline first-expense invitation", () => {
  it("shows an inline invitation without setup steps or a modal", async () => {
    renderHost();
    const invite = await screen.findByTestId("onboarding-flow");
    expect(invite.tagName).toBe("SECTION");
    expect(screen.getByRole("heading", { name: "Your spending, day by day." })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByTestId("onboarding-budget-save")).toBeNull();
    expect(await repo.getBudgetForMonth("2026-08")).toBeNull();
  });

  it("starter taxonomy without financial values still permits the invitation", async () => {
    const { ensureSeedTaxonomy } = await import("@/services/storage/seedTaxonomy");
    await ensureSeedTaxonomy(repo);
    renderHost();
    expect(await screen.findByTestId("onboarding-flow")).toBeInTheDocument();
  });

  it("opens ordinary Quick-Log without completing or prefilling a category", async () => {
    const user = userEvent.setup();
    renderHost();
    await user.click(await screen.findByTestId("onboarding-log-first"));
    expect(useAppStore.getState().activeDrawer).toEqual({ name: "quick-log" });
    expect((await repo.getSettings()).onboardingCompletedAt).toBeUndefined();
    expect(screen.getByTestId("onboarding-flow")).toBeInTheDocument();
  });

  it("cancelling Quick-Log leaves the invitation eligible after remount", async () => {
    const user = userEvent.setup();
    const first = renderHost();
    await user.click(await screen.findByTestId("onboarding-log-first"));
    useAppStore.getState().closeDrawer();
    first.unmount();
    renderHost();
    expect(await screen.findByTestId("onboarding-flow")).toBeInTheDocument();
    expect((await repo.getSettings()).onboardingCompletedAt).toBeUndefined();
  });

  it("dismissal persists completion without creating financial history", async () => {
    const user = userEvent.setup();
    const first = renderHost();
    await user.click(await screen.findByTestId("onboarding-skip"));
    await waitFor(() => expect(screen.queryByTestId("onboarding-flow")).toBeNull());
    const completedAt = (await repo.getSettings()).onboardingCompletedAt;
    expect(completedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    first.unmount();
    renderHost();
    expect((await repo.getSettings()).onboardingCompletedAt).toBe(completedAt);
    expect(screen.queryByTestId("onboarding-flow")).toBeNull();
    expect(await repo.getCurrencyAmountSummary()).toMatchObject({ transactionCount: 0, budgetCount: 0 });
  });

  it("keeps the invitation after a failed dismissal and permits retry", async () => {
    const user = userEvent.setup();
    renderHost();
    await screen.findByTestId("onboarding-flow");
    const save = vi.spyOn(repo, "updateSettings").mockRejectedValueOnce(new Error("write failed"));
    await user.click(screen.getByTestId("onboarding-skip"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not dismiss");
    expect((await repo.getSettings()).onboardingCompletedAt).toBeUndefined();
    await user.click(screen.getByTestId("onboarding-skip"));
    await waitFor(() => expect(screen.queryByTestId("onboarding-flow")).toBeNull());
    save.mockRestore();
  });

  it("a successful expense completes onboarding and removes the invitation live", async () => {
    const category = await addCategory();
    renderHost();
    await screen.findByTestId("onboarding-flow");
    await repo.addTransaction({ amountCents: 4200, type: "expense", date: "2026-08-14", categoryId: category.id, isRecurring: false });
    await waitFor(() => expect(screen.queryByTestId("onboarding-flow")).toBeNull());
    expect((await repo.getSettings()).onboardingCompletedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(await repo.getBudgetForMonth("2026-08")).toBeNull();
  });
});

describe("returning vault invitation gate", () => {
  it.each(["transaction", "tombstone", "category cap", "month budget", "bill"] as const)(
    "suppresses and durably completes a legacy vault with %s history",
    async (history) => {
      const category = await addCategory(history === "category cap" ? 5000 : undefined);
      if (history === "transaction" || history === "tombstone") {
        const transaction = await repo.addTransaction({ amountCents: 1000, type: "expense", date: "2026-08-01", categoryId: category.id, isRecurring: false });
        if (history === "tombstone") await repo.deleteTransaction(transaction.id);
      } else if (history === "month budget") {
        await repo.setMonthlyBudget({ monthYear: "2026-08", totalBudgetCapCents: 10000 });
      } else if (history === "bill") {
        await repo.addBill({ title: "Rent", icon: "house", amountCents: 10000, frequency: "monthly", nextDueDate: "2026-09-01", autoLog: false, isActive: true, categoryId: category.id, colorHex: "#34C759" });
      }
      await repo.updateSettings({ onboardingCompletedAt: undefined });
      renderHost();
      await waitFor(async () => expect((await repo.getSettings()).onboardingCompletedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/));
      expect(screen.queryByTestId("onboarding-flow")).toBeNull();
    }
  );
});
