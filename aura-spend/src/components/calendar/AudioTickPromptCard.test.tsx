import { StrictMode } from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";
import { useChromeSettingsStore } from "@/stores/useChromeSettingsStore";
import type { AppSettings } from "@/types/models";
import {
  AUDIO_TICK_PROMPT_THRESHOLD,
  AudioTickPromptCard,
} from "./AudioTickPromptCard";
import { BudgetSuggestionCard } from "./BudgetSuggestionCard";

const LIVE_TIMEOUT = 15000;

let repo: DexieRepository;
let oscStartMock: ReturnType<typeof vi.fn>;
let resumeMock: ReturnType<typeof vi.fn>;
let sharedMockCtx:
  | {
      createOscillator: ReturnType<typeof vi.fn>;
      createGain: ReturnType<typeof vi.fn>;
      destination: object;
      currentTime: number;
      state: string;
      resume: ReturnType<typeof vi.fn>;
    }
  | undefined;
let sharedOsc: {
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  frequency: { value: number };
  type: string;
};

class ThrowingSettingsRepo extends DexieRepository {
  override async updateSettings(): Promise<never> {
    throw new Error("settings write failed");
  }
}

function installAudioStub(state: "running" | "suspended" = "running"): void {
  if (sharedMockCtx === undefined) {
    oscStartMock = vi.fn();
    resumeMock = vi.fn().mockResolvedValue(undefined);
    sharedOsc = {
      connect: vi.fn(),
      start: oscStartMock,
      stop: vi.fn(),
      frequency: { value: 0 },
      type: "",
    };
    const gainNode = {
      connect: vi.fn(),
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
    };
    sharedMockCtx = {
      createOscillator: vi.fn(() => sharedOsc),
      createGain: vi.fn(() => gainNode),
      destination: {},
      currentTime: 0,
      state,
      resume: resumeMock,
    };
  }
  sharedMockCtx.state = state;
  oscStartMock.mockClear();
  resumeMock.mockClear();
  vi.stubGlobal(
    "AudioContext",
    vi.fn(function () {
      return sharedMockCtx;
    }) as unknown as typeof AudioContext
  );
}

async function seedVault(options: {
  expenseCount?: number;
  settings?: Partial<AppSettings>;
} = {}): Promise<void> {
  const { expenseCount = AUDIO_TICK_PROMPT_THRESHOLD, settings = {} } = options;
  await repo.updateSettings({
    currencyConfirmedAt: "2026-12-01T10:00:00.000Z",
    onboardingCompletedAt: "2026-12-01T10:01:00.000Z",
    hapticFeedbackEnabled: true,
    audioTickEnabled: false,
    ...settings,
  });
  useChromeSettingsStore.getState().hydrate({
    hapticFeedbackEnabled: settings.hapticFeedbackEnabled ?? true,
    audioTickEnabled: settings.audioTickEnabled ?? false,
    privacyShieldEnabled: false,
  });

  const cat = await repo.addCategoryNode({
    name: "Coffee",
    icon: "coffee",
    colorHex: "#10B981",
    parentId: null,
    orderIndex: 0,
  });
  for (let i = 0; i < expenseCount; i++) {
    await repo.addTransaction({
      amountCents: 200 + i,
      type: "expense",
      date: "2026-12-02",
      categoryId: cat.id,
      isRecurring: false,
    });
  }
}

function renderPrompt(repository: DexieRepository = repo) {
  return render(
    <StorageProvider repository={repository}>
      <AudioTickPromptCard />
    </StorageProvider>
  );
}

async function settleUi(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
}

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  window.sessionStorage.clear();
  useAppStore.setState({
    activeDrawer: null,
    budgetSuggestionBusy: false,
    budgetSuggestionCheckedKey: null,
  });
  useChromeSettingsStore.getState().reset();
  installAudioStub("running");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AudioTickPromptCard (#23)", () => {
  it("stays hidden at 9 live expenses (ignoring tombstones, income, and transfers), then appears on the 10th", async () => {
    await seedVault({ expenseCount: 9 });
    const [cat] = await repo.getAllCategoryNodes();
    const deleted = await repo.addTransaction({
      amountCents: 150,
      type: "expense",
      date: "2026-12-02",
      categoryId: cat!.id,
      isRecurring: false,
    });
    await repo.deleteTransaction(deleted.id);
    await repo.addTransaction({
      amountCents: 5000,
      type: "income",
      date: "2026-12-02",
      categoryId: cat!.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 1000,
      type: "transfer",
      date: "2026-12-02",
      categoryId: cat!.id,
      isRecurring: false,
    });

    renderPrompt();
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();

    await repo.addTransaction({
      amountCents: 250,
      type: "expense",
      date: "2026-12-02",
      categoryId: cat!.id,
      isRecurring: false,
    });
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
  });

  it("renders at 10 expenses with silent-mode honesty copy and 44px named action buttons", async () => {
    await seedVault({ expenseCount: 10 });
    renderPrompt();

    const prompt = await screen.findByTestId(
      "audio-tick-prompt",
      {},
      { timeout: LIVE_TIMEOUT }
    );
    expect(prompt).toHaveTextContent("Want a tick sound on taps?");
    expect(prompt).toHaveTextContent("plays even in silent mode");

    for (const label of ["Enable", "Not now", "Never ask again"]) {
      const button = screen.getByRole("button", { name: label });
      expect(button).toHaveClass("min-h-11");
    }
  });

  it("yields to open drawers and BudgetSuggestionCard claiming/offered states without stacking", async () => {
    await seedVault({ expenseCount: 10 });
    useAppStore.setState({ activeDrawer: { name: "quick-log" } });
    renderPrompt();
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();

    act(() => {
      useAppStore.setState({ activeDrawer: null });
    });
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });

    act(() => {
      useAppStore.setState({ budgetSuggestionBusy: true });
    });
    await waitFor(
      () =>
        expect(
          screen.queryByTestId("audio-tick-prompt")
        ).not.toBeInTheDocument(),
      { timeout: LIVE_TIMEOUT }
    );

    await repo.updateSettings({
      budgetSuggestion: {
        status: "offered",
        offerId: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
        offeredAt: "2026-12-04T09:00:00.000Z",
        targetMonth: "2026-12",
      },
    });
    act(() => {
      useAppStore.setState({ budgetSuggestionBusy: false });
    });
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();

    await repo.updateSettings({
      budgetSuggestion: {
        status: "resolved",
        outcome: "skipped",
        resolvedAt: "2026-12-04T09:05:00.000Z",
      },
    });
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
  });

  it("stays suppressed when haptics is OFF, audioTickEnabled is ON, Settings touched audioTickPrompt, or AudioContext is absent", async () => {
    await seedVault({
      expenseCount: 10,
      settings: { hapticFeedbackEnabled: false },
    });
    const mutedView = renderPrompt();
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();
    await repo.updateSettings({ hapticFeedbackEnabled: true });
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
    mutedView.unmount();

    await resetDatabaseForTests();
    repo = new DexieRepository();
    await seedVault({
      expenseCount: 10,
      settings: { audioTickEnabled: true },
    });
    const enabledView = renderPrompt();
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();
    await repo.updateSettings({ audioTickEnabled: false });
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
    enabledView.unmount();

    await resetDatabaseForTests();
    repo = new DexieRepository();
    await seedVault({
      expenseCount: 10,
      settings: {
        audioTickEnabled: false,
        audioTickPrompt: {
          status: "settings",
          decidedAt: "2026-12-04T08:00:00.000Z",
        },
      },
    });
    const settingsTouchedView = renderPrompt();
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();
    await repo.updateSettings({ audioTickPrompt: undefined });
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
    settingsTouchedView.unmount();

    vi.stubGlobal("AudioContext", undefined);
    await resetDatabaseForTests();
    repo = new DexieRepository();
    await seedVault({ expenseCount: 10 });
    renderPrompt();
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();
  });

  it("gates independently on currencyConfirmedAt, onboardingCompletedAt, and visible document state", async () => {
    await repo.updateSettings({
      hapticFeedbackEnabled: true,
      audioTickEnabled: false,
      currencyConfirmedAt: "2026-12-01T10:00:00.000Z",
    });
    const cat = await repo.addCategoryNode({
      name: "Bills",
      icon: "receipt",
      colorHex: "#0EA5E9",
      parentId: null,
      orderIndex: 0,
    });
    for (let i = 0; i < 10; i++) {
      await repo.addTransaction({
        amountCents: 300,
        type: "expense",
        date: "2026-12-02",
        categoryId: cat.id,
        isRecurring: false,
      });
    }

    const visSpy = vi
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("visible");
    const awaitingOnboarding = renderPrompt();
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();

    await repo.updateSettings({
      onboardingCompletedAt: "2026-12-01T10:01:00.000Z",
    });
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
    awaitingOnboarding.unmount();

    await resetDatabaseForTests();
    repo = new DexieRepository();
    await repo.updateSettings({
      hapticFeedbackEnabled: true,
      audioTickEnabled: false,
      onboardingCompletedAt: "2026-12-01T10:01:00.000Z",
    });
    const cat2 = await repo.addCategoryNode({
      name: "Food",
      icon: "utensils",
      colorHex: "#10B981",
      parentId: null,
      orderIndex: 0,
    });
    for (let i = 0; i < 10; i++) {
      await repo.addTransaction({
        amountCents: 300,
        type: "expense",
        date: "2026-12-02",
        categoryId: cat2.id,
        isRecurring: false,
      });
    }
    const awaitingCurrency = renderPrompt();
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();

    await repo.updateSettings({
      currencyConfirmedAt: "2026-12-01T10:00:00.000Z",
    });
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });

    visSpy.mockReturnValue("hidden");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(
      () =>
        expect(
          screen.queryByTestId("audio-tick-prompt")
        ).not.toBeInTheDocument(),
      { timeout: LIVE_TIMEOUT }
    );

    visSpy.mockReturnValue("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
    awaitingCurrency.unmount();
  });

  it("Enable activates audioTickEnabled, plays a preview tick (including suspended context), persists, and disappears", async () => {
    const user = userEvent.setup();
    installAudioStub("suspended");
    await seedVault({ expenseCount: 10 });
    renderPrompt();

    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
    await user.click(screen.getByTestId("audio-tick-prompt-enable"));

    await waitFor(
      () =>
        expect(
          screen.queryByTestId("audio-tick-prompt")
        ).not.toBeInTheDocument(),
      { timeout: LIVE_TIMEOUT }
    );
    expect(resumeMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(oscStartMock).toHaveBeenCalledTimes(1));
    expect(sharedOsc.frequency.value).toBe(880);
    expect(useChromeSettingsStore.getState().audioTickEnabled).toBe(true);
    const saved = await repo.getSettings();
    expect(saved.audioTickEnabled).toBe(true);
    expect(saved.audioTickPrompt?.status).toBe("enabled");
  });

  it("Enable shows an alert and rolls back store on persistence failure", async () => {
    const user = userEvent.setup();
    await seedVault({ expenseCount: 10 });
    renderPrompt(new ThrowingSettingsRepo());

    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
    await user.click(screen.getByTestId("audio-tick-prompt-enable"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save your sound preference"
    );
    expect(useChromeSettingsStore.getState().audioTickEnabled).toBe(false);
  });

  it("Not now snoozes for the current session only without changing persisted settings", async () => {
    const user = userEvent.setup();
    await seedVault({ expenseCount: 10 });
    const firstRender = renderPrompt();

    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
    await user.click(screen.getByTestId("audio-tick-prompt-not-now"));

    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();
    const saved = await repo.getSettings();
    expect(saved.audioTickEnabled).toBe(false);
    expect(saved.audioTickPrompt).toBeUndefined();
    firstRender.unmount();

    const sameSessionRender = renderPrompt();
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();
    sameSessionRender.unmount();

    window.sessionStorage.clear();
    renderPrompt();
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
  });

  it("Never ask again persists permanently and stays hidden across fresh sessions", async () => {
    const user = userEvent.setup();
    await seedVault({ expenseCount: 10 });
    const firstRender = renderPrompt();

    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
    await user.click(screen.getByTestId("audio-tick-prompt-never"));

    await waitFor(
      () =>
        expect(
          screen.queryByTestId("audio-tick-prompt")
        ).not.toBeInTheDocument(),
      { timeout: LIVE_TIMEOUT }
    );
    const saved = await repo.getSettings();
    expect(saved.audioTickEnabled).toBe(false);
    expect(saved.audioTickPrompt?.status).toBe("never");
    firstRender.unmount();

    window.sessionStorage.clear();
    renderPrompt();
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();
  });

  it("Never ask again surfaces an error alert if persistence fails", async () => {
    const user = userEvent.setup();
    await seedVault({ expenseCount: 10 });
    renderPrompt(new ThrowingSettingsRepo());

    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });
    await user.click(screen.getByTestId("audio-tick-prompt-never"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save your preference"
    );
  });

  it("coordinates with BudgetSuggestionCard in StrictMode without flashing or stacking, even before chunk mount or on mid-claim unmount", async () => {
    await repo.updateSettings({
      currencyConfirmedAt: "2026-03-01T10:00:00.000Z",
      onboardingCompletedAt: "2026-03-01T10:01:00.000Z",
      hapticFeedbackEnabled: true,
      audioTickEnabled: false,
      budgetSuggestion: { status: "observing", startedOn: "2026-03-01" },
    });
    const cat = await repo.addCategoryNode({
      name: "Food",
      icon: "utensils",
      colorHex: "#10B981",
      parentId: null,
      orderIndex: 0,
    });
    for (let i = 0; i < 5; i++) {
      await repo.addTransaction({
        amountCents: 500,
        type: "expense",
        date: "2026-03-02",
        categoryId: cat.id,
        isRecurring: false,
      });
      await repo.addTransaction({
        amountCents: 600,
        type: "expense",
        date: "2026-03-10",
        categoryId: cat.id,
        isRecurring: false,
      });
    }

    // Before BudgetSuggestionCard even mounts, AudioTickPromptCard must wait.
    const audioOnlyView = render(
      <StrictMode>
        <StorageProvider repository={repo}>
          <AudioTickPromptCard
            todayIso="2026-03-15"
            budgetSuggestionMonthActive={true}
          />
        </StorageProvider>
      </StrictMode>
    );
    await settleUi();
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();
    audioOnlyView.unmount();

    // Together in StrictMode: BudgetSuggestionCard claims without AudioTickPromptCard flashing.
    const seenPromptWhileClaiming = { current: false };
    const originalClaim = repo.claimBudgetSuggestion.bind(repo);
    let releaseClaim!: () => void;
    vi.spyOn(repo, "claimBudgetSuggestion").mockImplementation(async (input) => {
      await new Promise<void>((resolve) => {
        releaseClaim = resolve;
      });
      return originalClaim(input);
    });

    const user = userEvent.setup();
    render(
      <StrictMode>
        <StorageProvider repository={repo}>
          <AudioTickPromptCard
            todayIso="2026-03-15"
            budgetSuggestionMonthActive={true}
          />
          <BudgetSuggestionCard yearMonth="2026-03" todayIso="2026-03-15" />
        </StorageProvider>
      </StrictMode>
    );

    await waitFor(() => expect(releaseClaim).toBeTypeOf("function"), {
      timeout: LIVE_TIMEOUT,
    });
    await settleUi();
    if (screen.queryByTestId("audio-tick-prompt")) {
      seenPromptWhileClaiming.current = true;
    }
    expect(seenPromptWhileClaiming.current).toBe(false);
    expect(useAppStore.getState().budgetSuggestionBusy).toBe(true);

    releaseClaim();
    await screen.findByTestId("budget-suggestion-card", {}, { timeout: LIVE_TIMEOUT });
    expect(screen.queryByTestId("audio-tick-prompt")).not.toBeInTheDocument();

    // Skipping the offer releases the slot so AudioTickPromptCard appears cleanly.
    await user.click(screen.getByTestId("budget-suggestion-skip"));
    await waitFor(
      () =>
        expect(
          screen.queryByTestId("budget-suggestion-card")
        ).not.toBeInTheDocument(),
      { timeout: LIVE_TIMEOUT }
    );
    await screen.findByTestId("audio-tick-prompt", {}, { timeout: LIVE_TIMEOUT });

    // Also verify mid-claim unmount holds busy=true until retirement settles.
    cleanup();
    await resetDatabaseForTests();
    repo = new DexieRepository();
    await repo.updateSettings({
      currencyConfirmedAt: "2026-03-01T10:00:00.000Z",
      onboardingCompletedAt: "2026-03-01T10:01:00.000Z",
      hapticFeedbackEnabled: true,
      audioTickEnabled: false,
      budgetSuggestion: { status: "observing", startedOn: "2026-03-01" },
    });
    const cat2 = await repo.addCategoryNode({
      name: "Food",
      icon: "utensils",
      colorHex: "#10B981",
      parentId: null,
      orderIndex: 0,
    });
    await repo.addTransaction({
      amountCents: 500,
      type: "expense",
      date: "2026-03-02",
      categoryId: cat2.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 600,
      type: "expense",
      date: "2026-03-10",
      categoryId: cat2.id,
      isRecurring: false,
    });

    const originalClaim2 = repo.claimBudgetSuggestion.bind(repo);
    let releaseMidClaim!: () => void;
    vi.spyOn(repo, "claimBudgetSuggestion").mockImplementation(async (input) => {
      await new Promise<void>((resolve) => {
        releaseMidClaim = resolve;
      });
      return originalClaim2(input);
    });

    const suggestionOnly = render(
      <StorageProvider repository={repo}>
        <BudgetSuggestionCard yearMonth="2026-03" todayIso="2026-03-15" />
      </StorageProvider>
    );
    await waitFor(() => expect(releaseMidClaim).toBeTypeOf("function"), {
      timeout: LIVE_TIMEOUT,
    });
    suggestionOnly.unmount();
    await settleUi();
    expect(useAppStore.getState().budgetSuggestionBusy).toBe(true);

    releaseMidClaim();
    await waitFor(
      () => expect(useAppStore.getState().budgetSuggestionBusy).toBe(false),
      { timeout: LIVE_TIMEOUT }
    );
    await waitFor(
      async () =>
        expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
          status: "resolved",
          outcome: "retired",
        }),
      { timeout: LIVE_TIMEOUT }
    );
  });
});
