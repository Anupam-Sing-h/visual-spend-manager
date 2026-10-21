import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { useAppStore } from "@/stores/useAppStore";
import { useThemeStore } from "@/stores/useThemeStore";
import { OnboardingFlow, OnboardingHost } from "./OnboardingFlow";

/** Premium UX P1-08: three skippable steps, fresh vaults only. */
let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  useAppStore.setState({
    activeMonth: "2026-08",
    activeDate: "2026-08-14",
    viewMode: "month",
    activeDrawer: null,
  });
});

function renderFlow(onComplete?: () => void) {
  return render(
    <StorageProvider repository={repo}>
      <OnboardingFlow onComplete={onComplete ?? (() => undefined)} />
    </StorageProvider>
  );
}

function renderHost() {
  return render(
    <StorageProvider repository={repo}>
      <OnboardingHost />
    </StorageProvider>
  );
}

describe("OnboardingFlow steps", () => {
  it("budget step saves the monthly cap through the keypad and advances", async () => {
    const user = userEvent.setup();
    renderFlow();

    // Vaul portals mount async — wait for the sheet.
    await screen.findByTestId("onboarding-flow");
    expect(screen.getByTestId("onboarding-step-budget")).toBeInTheDocument();
    expect(screen.getByTestId("onboarding-budget-save")).toBeDisabled();

    await user.click(screen.getByTestId("key-5"));
    await user.click(screen.getByTestId("key-0"));
    await user.click(screen.getByTestId("key-0"));
    await expect(
      screen.getByTestId("onboarding-budget-save")
    ).toBeEnabled();
    await user.click(screen.getByTestId("onboarding-budget-save"));

    await waitFor(() =>
      expect(screen.getByTestId("onboarding-step-theme")).toBeInTheDocument()
    );
    const currentMonth = new Date().toISOString().slice(0, 7);
    const saved = await repo.getBudgetForMonth(currentMonth);
    expect(saved?.totalBudgetCapCents).toBe(50000);
  });

  it("theme step repaints live and advances", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    renderFlow(onComplete);

    // Jump to the theme step via a saved budget.
    await user.click(screen.getByTestId("key-1"));
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-budget-save")).toBeEnabled()
    );
    await user.click(screen.getByTestId("onboarding-budget-save"));
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-step-theme")).toBeInTheDocument()
    );

    await user.click(screen.getByTestId("onboarding-theme-midnight"));
    expect(useThemeStore.getState().theme).toBe("midnight");
    await user.click(screen.getByTestId("onboarding-accent-violet"));
    expect(useThemeStore.getState().accentColor).toBe("violet");
    await user.click(screen.getByTestId("onboarding-theme-next"));
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-step-expense")).toBeInTheDocument()
    );
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("skip completes without touching anything", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    renderFlow(onComplete);
    await screen.findByTestId("onboarding-flow");
    await user.click(screen.getByTestId("onboarding-skip"));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("log-first completes onboarding and opens Quick-Log", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    renderFlow(onComplete);

    await user.click(screen.getByTestId("key-1"));
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-budget-save")).toBeEnabled()
    );
    await user.click(screen.getByTestId("onboarding-budget-save"));
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-step-theme")).toBeInTheDocument()
    );
    await user.click(screen.getByTestId("onboarding-theme-next"));
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-step-expense")).toBeInTheDocument()
    );
    // Empty taxonomy in unit tests: learn by creating.
    await user.click(screen.getByTestId("onboarding-create-toggle"));
    await user.type(screen.getByTestId("onboarding-category-name"), "Coffee runs");
    await user.click(screen.getByTestId("onboarding-icon-utensils"));
    await user.click(screen.getByTestId("onboarding-category-save"));
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-log-first")).toBeEnabled()
    );
    await user.click(screen.getByTestId("onboarding-log-first"));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().activeDrawer).toEqual(
      expect.objectContaining({ name: "quick-log" })
    );
  });

  it("selects a seeded category and prefills Quick-Log with it", async () => {
    const { ensureSeedTaxonomy } = await import(
      "@/services/storage/seedTaxonomy"
    );
    await ensureSeedTaxonomy(repo);
    const nodes = await repo.getAllCategoryNodes();
    const food = nodes.find((n) => n.name === "Food & Dining")!;

    const user = userEvent.setup();
    const onComplete = vi.fn();
    renderFlow(onComplete);

    await user.click(screen.getByTestId("key-1"));
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-budget-save")).toBeEnabled()
    );
    await user.click(screen.getByTestId("onboarding-budget-save"));
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-step-theme")).toBeInTheDocument()
    );
    await user.click(screen.getByTestId("onboarding-theme-next"));
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-step-expense")).toBeInTheDocument()
    );
    // Seeded roots arrive via the live seam — wait for them.
    const pick = await screen.findByTestId(`onboarding-pick-${food.id}`);
    await user.click(pick);
    await user.click(screen.getByTestId("onboarding-log-first"));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().activeDrawer).toEqual(
      expect.objectContaining({
        name: "quick-log",
        prefillCategoryId: food.id,
      })
    );
  });
});

describe("OnboardingHost gate", () => {
  it("shows nothing until the live seam resolves, then shows the flow", async () => {
    renderHost();
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-flow")).toBeInTheDocument()
    );
  });

  it("stays hidden once completed (flag set)", async () => {
    await repo.updateSettings({
      onboardingCompletedAt: new Date().toISOString(),
    });
    const { container } = renderHost();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(container.querySelector('[data-testid="onboarding-flow"]')).toBeNull();
  });

  it("stays hidden for returning vaults (history exists, no flag)", async () => {
    const cat = await repo.addCategoryNode({
      name: "Food",
      icon: "utensils",
      colorHex: "#34C759",
      parentId: null,
      orderIndex: 0,
    });
    await repo.addTransaction({
      amountCents: 1000,
      type: "expense",
      date: "2026-08-01",
      categoryId: cat.id,
      isRecurring: false,
    });
    const { container } = renderHost();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(container.querySelector('[data-testid="onboarding-flow"]')).toBeNull();
  });

  it("completing via skip stamps the flag and dismisses", async () => {
    const user = userEvent.setup();
    renderHost();
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-flow")).toBeInTheDocument()
    );
    await user.click(screen.getByTestId("onboarding-skip"));
    await waitFor(() =>
      expect(screen.queryByTestId("onboarding-flow")).toBeNull()
    );
    const settings = await repo.getSettings();
    expect(settings.onboardingCompletedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});
