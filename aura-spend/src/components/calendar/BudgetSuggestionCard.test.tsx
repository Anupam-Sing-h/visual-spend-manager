import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "@/lib/toast";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import type { BudgetSuggestionSaveResult } from "@/services/storage/IExpenseRepository";
import { useAppStore } from "@/stores/useAppStore";
import { BudgetSuggestionCard } from "./BudgetSuggestionCard";

vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const MONTH = "2026-03";
const TODAY = "2026-03-15";
const LIVE_TIMEOUT = 15000;

let repo: DexieRepository;
let vibrateSpy: ReturnType<typeof vi.fn>;

class ThrowingRepo extends DexieRepository {
  override withCurrencyGuard(): this {
    return this;
  }

  override async saveSuggestedMonthlyBudget(): Promise<BudgetSuggestionSaveResult> {
    throw new Error("boom");
  }
}

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  window.localStorage.clear();
  useAppStore.setState({
    activeDrawer: null,
    budgetSuggestionBusy: false,
    budgetSuggestionCheckedKey: null,
  });
  vi.clearAllMocks();
  vibrateSpy = vi.fn();
  Object.defineProperty(navigator, "vibrate", {
    value: vibrateSpy,
    configurable: true,
  });
});

afterEach(async () => {
  cleanup();
  // Let the unmount-retire timeout reach IndexedDB before the next reset.
  await new Promise((resolve) => setTimeout(resolve, 100));
});

async function seedSuggestionData(): Promise<void> {
  await repo.updateSettings({
    currencyConfirmedAt: "2026-03-01T12:00:00.000Z",
    budgetSuggestion: { status: "observing", startedOn: "2026-03-01" },
  });
  const category = await repo.addCategoryNode({
    name: "Food",
    icon: "utensils",
    colorHex: "#34C759",
    parentId: null,
    orderIndex: 0,
  });
  await repo.addTransaction({
    amountCents: 2500,
    type: "expense",
    date: "2026-03-01",
    categoryId: category.id,
    isRecurring: false,
  });
  await repo.addTransaction({
    amountCents: 1500,
    type: "expense",
    date: "2026-03-08",
    categoryId: category.id,
    isRecurring: false,
  });
}

function renderCard(repository: DexieRepository = repo) {
  return render(
    <StorageProvider repository={repository}>
      <BudgetSuggestionCard yearMonth={MONTH} todayIso={TODAY} />
    </StorageProvider>
  );
}

async function renderClaimedCard(repository: DexieRepository = repo) {
  const view = renderCard(repository);
  await waitFor(
    () =>
      expect(
        screen.getByTestId("budget-suggestion-card")
      ).toBeInTheDocument(),
    { timeout: LIVE_TIMEOUT }
  );
  return view;
}

async function expectResolved(
  outcome: "accepted" | "skipped" | "suppressed" | "retired"
): Promise<void> {
  await waitFor(
    async () => {
      const settings = await repo.getSettings();
      expect(settings.budgetSuggestion).toMatchObject({
        status: "resolved",
        outcome,
      });
    },
    { timeout: LIVE_TIMEOUT }
  );
}

describe("BudgetSuggestionCard (issue #18)", () => {
  it("accepts the suggested amount and records the accepted outcome", async () => {
    await seedSuggestionData();
    const user = userEvent.setup();
    await renderClaimedCard();

    await user.click(screen.getByTestId("budget-suggestion-use"));

    await waitFor(
      () =>
        expect(screen.queryByTestId("budget-suggestion-card")).toBeNull(),
      { timeout: LIVE_TIMEOUT }
    );
    const budget = await repo.getBudgetForMonth(MONTH);
    expect(budget?.totalBudgetCapCents).toBeGreaterThan(0);
    await expectResolved("accepted");
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringContaining("Budget set:")
    );
    expect(vibrateSpy).toHaveBeenCalledWith(16);
  });

  it("saves an edited amount below month-to-date spending", async () => {
    await seedSuggestionData();
    const user = userEvent.setup();
    await renderClaimedCard();

    await user.click(screen.getByTestId("budget-suggestion-edit"));
    const input = screen.getByTestId("budget-suggestion-input");
    await user.clear(input);
    await user.type(input, "1");
    expect(screen.getByTestId("budget-suggestion-overage")).toBeInTheDocument();

    await user.click(screen.getByTestId("budget-suggestion-save"));

    await waitFor(
      () =>
        expect(screen.queryByTestId("budget-suggestion-card")).toBeNull(),
      { timeout: LIVE_TIMEOUT }
    );
    const budget = await repo.getBudgetForMonth(MONTH);
    expect(budget?.totalBudgetCapCents).toBe(100);
    await expectResolved("accepted");
  });

  it("cancelling an edit returns to the same offer", async () => {
    await seedSuggestionData();
    const user = userEvent.setup();
    const { unmount } = await renderClaimedCard();
    const originalAmount = screen.getByTestId("budget-suggestion-amount").textContent;

    await user.click(screen.getByTestId("budget-suggestion-edit"));
    const input = screen.getByTestId("budget-suggestion-input");
    await user.clear(input);
    await user.type(input, "5");
    await user.click(screen.getByTestId("budget-suggestion-cancel"));

    expect(screen.getByTestId("budget-suggestion-card")).toBeInTheDocument();
    expect(screen.getByTestId("budget-suggestion-amount").textContent).toBe(
      originalAmount
    );
    expect(screen.queryByTestId("budget-suggestion-input")).toBeNull();

    unmount();
    await expectResolved("retired");
  });

  it("skips the offer permanently", async () => {
    await seedSuggestionData();
    const user = userEvent.setup();
    await renderClaimedCard();

    await user.click(screen.getByTestId("budget-suggestion-skip"));

    await waitFor(
      () =>
        expect(screen.queryByTestId("budget-suggestion-card")).toBeNull(),
      { timeout: LIVE_TIMEOUT }
    );
    await expectResolved("skipped");
  });

  it("keeps the draft and shows the error when the save fails", async () => {
    await seedSuggestionData();
    const throwingRepo = new ThrowingRepo();
    const user = userEvent.setup();
    const { unmount } = await renderClaimedCard(throwingRepo);

    await user.click(screen.getByTestId("budget-suggestion-edit"));
    const input = screen.getByTestId("budget-suggestion-input");
    await user.clear(input);
    await user.type(input, "42");
    await user.click(screen.getByTestId("budget-suggestion-save"));

    await waitFor(
      () =>
        expect(screen.getByTestId("budget-suggestion-error")).toHaveTextContent(
          "boom"
        ),
      { timeout: LIVE_TIMEOUT }
    );
    expect(screen.getByTestId("budget-suggestion-input")).toHaveValue("42");
    expect(screen.getByTestId("budget-suggestion-card")).toBeInTheDocument();

    unmount();
    await expectResolved("retired");
  });

  it("does not replay a consumed offer across an unmount and remount", async () => {
    await seedSuggestionData();
    const { unmount } = await renderClaimedCard();

    await expect(
      repo.claimBudgetSuggestion({ todayIso: TODAY, targetMonth: MONTH })
    ).resolves.toBeNull();

    unmount();
    await expectResolved("retired");

    renderCard();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.queryByTestId("budget-suggestion-card")).toBeNull();
  });

  it("retires the offer when the viewed month changes", async () => {
    await seedSuggestionData();
    const view = await renderClaimedCard();

    view.rerender(
      <StorageProvider repository={repo}>
        <BudgetSuggestionCard yearMonth="2026-02" todayIso={TODAY} />
      </StorageProvider>
    );

    await expectResolved("retired");
    expect(screen.queryByTestId("budget-suggestion-card")).toBeNull();
  });

  it("is suppressed by a competing positive manual budget", async () => {
    await seedSuggestionData();
    await renderClaimedCard();

    await repo.setMonthlyBudget({
      monthYear: MONTH,
      totalBudgetCapCents: 50000,
    });

    await waitFor(
      () =>
        expect(screen.queryByTestId("budget-suggestion-card")).toBeNull(),
      { timeout: LIVE_TIMEOUT }
    );
    await expectResolved("suppressed");
  });

  it("retires a claimed offer when the card unmounts", async () => {
    await seedSuggestionData();
    const { unmount } = await renderClaimedCard();

    unmount();

    await expectResolved("retired");
  });
});
