import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState, type ReactNode } from "react";
import * as v from "valibot";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { SheetShell } from "@/components/drawers/SheetShell";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import * as live from "@/services/storage/live";
import { useCurrencyDraftBinding, useCurrencyDraftRepository } from "@/hooks/useCurrencyDraftRepository";
import { AppSettingsSchema } from "@/utils/validation";
import { CurrencyEntryGate } from "./CurrencyEntryGate";

let repo: DexieRepository;
const child = <button type="button">Save amount</button>;
const poll = { timeout: 10_000 };

beforeEach(async () => {
  vi.restoreAllMocks();
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.getSettings();
});

function wrapper({ children }: { children: ReactNode }) {
  return <StorageProvider repository={repo}>{children}</StorageProvider>;
}

function renderGate(active = true) {
  return render(<CurrencyEntryGate active={active}>{child}</CurrencyEntryGate>, { wrapper });
}

async function expectConfirmation(code = "INR") {
  await waitFor(() => expect(screen.getByTestId("currency-confirm")).toHaveTextContent(`Use ${code}`), poll);
  expect(screen.queryByRole("button", { name: "Save amount" })).not.toBeInTheDocument();
}

async function addCategory(monthlyBudgetCapCents?: number) {
  return repo.addCategoryNode({
    name: "Food", icon: "utensils", colorHex: "#10b981", parentId: null,
    orderIndex: 0, monthlyBudgetCapCents,
  });
}

function delaySettingsReloadAfterSwitch() {
  const readPersistedSettings = repo.getSettings.bind(repo);
  const switchCurrency = repo.switchEmptyVaultCurrency.bind(repo);
  let switched = false;
  let release!: () => void;
  let fail!: (reason: Error) => void;
  const pending = new Promise<void>((resolve, reject) => { release = resolve; fail = reject; });
  const started = vi.fn();
  const read = vi.spyOn(repo, "getSettings").mockImplementation(async () => {
    if (switched) {
      started();
      await pending;
    }
    return readPersistedSettings();
  });
  vi.spyOn(repo, "switchEmptyVaultCurrency").mockImplementation(async (...args) => {
    const result = await switchCurrency(...args);
    if (result) switched = true;
    return result;
  });
  return { read, readPersistedSettings, started, release, fail };
}

describe("first money-entry currency confirmation", () => {
  it("keeps a confirmation click intact when live settings arrive between pointer events", async () => {
    const user = userEvent.setup();
    const settings = await repo.getSettings();
    const liveSettings = vi.spyOn(live, "useLiveSettings").mockReturnValue(undefined);
    const view = renderGate();
    await expectConfirmation();
    const button = screen.getByTestId("currency-confirm");
    await user.pointer({ keys: "[MouseLeft>]", target: button });
    liveSettings.mockReturnValue(settings);
    view.rerender(<CurrencyEntryGate>{child}</CurrencyEntryGate>);
    expect(button.isConnected).toBe(true);
    await user.pointer({ keys: "[/MouseLeft]", target: button });
    await waitFor(async () => expect((await repo.getSettings()).currencyConfirmedAt).toEqual(expect.any(String)), poll);
    expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument();
  });

  it("hides money controls until INR acknowledgement is persisted", async () => {
    const user = userEvent.setup();
    const update = repo.updateSettings.bind(repo);
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    const save = vi.spyOn(DexieRepository.prototype, "updateSettings").mockImplementationOnce(async (patch) => {
      await pending;
      return update(patch);
    });
    renderGate();
    expect(screen.queryByRole("button", { name: "Save amount" })).not.toBeInTheDocument();
    await expectConfirmation();
    await user.click(screen.getByTestId("currency-confirm"));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ currencyConfirmedAt: expect.any(String) }), poll);
    expect(screen.queryByRole("button", { name: "Save amount" })).not.toBeInTheDocument();
    await act(async () => { release(); });
    await waitFor(() => expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument(), poll);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save amount" })).toHaveFocus(), poll);
    const settings = await repo.getSettings();
    expect(settings.currencyConfirmedAt).toEqual(expect.any(String));
    expect(settings.onboardingCompletedAt).toBeUndefined();
    expect(v.safeParse(AppSettingsSchema, settings).success).toBe(true);
  });

  it("changes an empty vault through the picker and still requires Use USD", async () => {
    const user = userEvent.setup();
    const switchCurrency = vi.spyOn(repo, "switchEmptyVaultCurrency");
    renderGate();
    await expectConfirmation();
    await user.click(screen.getByTestId("currency-change"));
    await user.click(await screen.findByTestId("currency-option-USD", {}, poll));
    await expectConfirmation("USD");
    expect(switchCurrency).toHaveBeenCalledWith({ currencyCode: "INR", currencyRevision: expect.any(String) }, "USD");
    expect((await repo.getSettings()).currencyConfirmedAt).toBeUndefined();
    await user.click(screen.getByTestId("currency-confirm"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument(), poll);
    expect((await repo.getSettings()).currencyCode).toBe("USD");
  });

  it("selects currency before live settings arrive and still requires acknowledgement", async () => {
    const user = userEvent.setup();
    const opening = await repo.getSettings();
    vi.spyOn(live, "useLiveSettings").mockReturnValue(undefined);
    renderGate();
    await expectConfirmation();
    await user.click(screen.getByTestId("currency-change"));
    await user.click(await screen.findByTestId("currency-option-USD", {}, poll));
    await expectConfirmation("USD");
    const switched = await repo.getSettings();
    expect(switched.currencyCode).toBe("USD");
    expect(switched.currencyRevision).not.toBe(opening.currencyRevision);
    expect(switched.currencyConfirmedAt).toBeUndefined();
    await user.click(screen.getByTestId("currency-confirm"));
    await waitFor(async () => expect((await repo.getSettings()).currencyConfirmedAt)
      .toEqual(expect.any(String)), poll);
    expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument();
  });

  it("rejects a competing currency switch after the picker fallback read", async () => {
    const user = userEvent.setup();
    vi.spyOn(live, "useLiveSettings").mockReturnValue(undefined);
    const switchCurrency = repo.switchEmptyVaultCurrency.bind(repo);
    vi.spyOn(repo, "switchEmptyVaultCurrency").mockImplementationOnce(async (expected, to) => {
      await switchCurrency(expected, "EUR");
      return switchCurrency(expected, to);
    });
    renderGate();
    await expectConfirmation();
    await user.click(screen.getByTestId("currency-change"));
    await user.click(await screen.findByTestId("currency-option-USD", {}, poll));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/currency/i), poll);
    const current = await repo.getSettings();
    expect(current.currencyCode).toBe("EUR");
    expect(current.currencyConfirmedAt).toBeUndefined();
    expect(screen.queryByRole("button", { name: "Save amount" })).not.toBeInTheDocument();
  });

  it("waits for the complete currency revision after selection before enabling confirmation", async () => {
    const user = userEvent.setup();
    const opening = await repo.getSettings();
    const reload = delaySettingsReloadAfterSwitch();
    renderGate();
    await expectConfirmation();
    await user.click(screen.getByTestId("currency-change"));
    try {
      await user.click(await screen.findByTestId("currency-option-USD", {}, poll));
      await waitFor(() => expect(reload.started).toHaveBeenCalled(), poll);
      expect(screen.queryByTestId("currency-confirm")).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("Checking your currency");
      expect(screen.queryByRole("button", { name: "Save amount" })).not.toBeInTheDocument();
      const switched = await reload.readPersistedSettings();
      expect(switched.currencyCode).toBe("USD");
      expect(switched.currencyRevision).not.toBe(opening.currencyRevision);
      expect(switched.currencyConfirmedAt).toBeUndefined();

      await act(async () => { reload.release(); });
      await expectConfirmation("USD");
      await user.click(screen.getByTestId("currency-confirm"));
      await waitFor(() => expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument(), poll);
      expect(await reload.readPersistedSettings()).toMatchObject({
        currencyCode: "USD", currencyRevision: switched.currencyRevision,
        currencyConfirmedAt: expect.any(String),
      });
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    } finally {
      await act(async () => { reload.release(); });
      reload.read.mockRestore();
    }
  });

  it("keeps confirmation unavailable after a picker settings reload fails and allows Retry", async () => {
    const user = userEvent.setup();
    const reload = delaySettingsReloadAfterSwitch();
    renderGate();
    await expectConfirmation();
    await user.click(screen.getByTestId("currency-change"));
    try {
      await user.click(await screen.findByTestId("currency-option-USD", {}, poll));
      await waitFor(() => expect(reload.started).toHaveBeenCalled(), poll);
      await act(async () => { reload.fail(new Error("settings reload failed")); });
      expect(await screen.findByRole("alert", {}, poll)).toHaveTextContent("Could not check your currency");
      expect(screen.queryByTestId("currency-confirm")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Save amount" })).not.toBeInTheDocument();
      expect((await reload.readPersistedSettings()).currencyConfirmedAt).toBeUndefined();

      reload.read.mockRestore();
      await user.click(screen.getByRole("button", { name: "Retry" }));
      await expectConfirmation("USD");
      await user.click(screen.getByTestId("currency-confirm"));
      await waitFor(() => expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument(), poll);
      expect(await reload.readPersistedSettings()).toMatchObject({
        currencyCode: "USD", currencyConfirmedAt: expect.any(String),
      });
    } finally {
      await act(async () => { reload.release(); });
      reload.read.mockRestore();
    }
  });

  it("returns to confirmation when the picker is closed", async () => {
    const user = userEvent.setup();
    renderGate();
    await expectConfirmation();
    await user.click(screen.getByTestId("currency-change"));
    await user.click(await screen.findByRole("button", { name: "Close currency picker" }, poll));
    await expectConfirmation();
    expect((await repo.getSettings()).currencyConfirmedAt).toBeUndefined();
  });

  it("embeds the picker and captures Escape before the outer sheet", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    function MoneySheet() {
      const [open, setOpen] = useState(true);
      return (
        <SheetShell open={open} title="Enter an amount" description="Money entry"
          onOpenChange={(next) => { onOpenChange(next); setOpen(next); }}>
          <CurrencyEntryGate>{child}</CurrencyEntryGate>
        </SheetShell>
      );
    }
    render(<MoneySheet />, { wrapper });
    await expectConfirmation();
    await user.click(screen.getByTestId("currency-change"));
    const picker = await screen.findByTestId("currency-picker-embedded", {}, poll);
    expect(picker).not.toHaveAttribute("role", "dialog");
    expect(picker).not.toHaveClass("fixed");
    expect(screen.queryByTestId("currency-confirmation")).not.toBeInTheDocument();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    await user.keyboard("{Escape}");
    await expectConfirmation();
    expect(screen.getByRole("dialog", { name: "Enter an amount" })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("leaves currency unconfirmed when another tab switches before the acknowledgement write", async () => {
    const user = userEvent.setup();
    renderGate();
    await expectConfirmation();
    const opening = await repo.getSettings();
    const update = DexieRepository.prototype.updateSettings;
    vi.spyOn(DexieRepository.prototype, "updateSettings").mockImplementationOnce(async function (this: DexieRepository, patch) {
      await repo.switchEmptyVaultCurrency(opening, "USD");
      return update.call(this, patch);
    });
    await user.click(screen.getByTestId("currency-confirm"));
    await expectConfirmation("USD");
    expect((await repo.getSettings()).currencyConfirmedAt).toBeUndefined();
  });

  it("preserves a stored legacy currency and an existing acknowledgement", async () => {
    const stamp = "2026-10-20T12:00:00.000Z";
    await repo.updateSettings({ currencyCode: "GBP", currencyConfirmedAt: stamp });
    const save = vi.spyOn(repo, "updateSettings");
    renderGate();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument(), poll);
    expect(screen.queryByTestId("currency-confirmation")).not.toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
    expect((await repo.getSettings()).currencyConfirmedAt).toBe(stamp);
  });

  it("renders confirmed live settings immediately without reading financial history", async () => {
    const settings = await repo.updateSettings({ currencyConfirmedAt: "2026-10-20T12:00:00.000Z" });
    const settingsHook = vi.spyOn(live, "useLiveSettings").mockReturnValue(settings);
    const check = vi.spyOn(repo, "getCurrencyAmountSummary");
    try {
      renderGate();
      expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument();
      expect(screen.queryByTestId("currency-confirmation")).not.toBeInTheDocument();
      expect(check).not.toHaveBeenCalled();
    } finally {
      settingsHook.mockRestore();
    }
  });

  it("uses a stored currency for a fresh vault without changing other settings", async () => {
    await repo.updateSettings({ currencyCode: "EUR", theme: "midnight", onboardingCompletedAt: "2026-10-20T12:00:00.000Z" });
    renderGate();
    await expectConfirmation("EUR");
    fireEvent.click(screen.getByTestId("currency-confirm"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument(), poll);
    expect(await repo.getSettings()).toMatchObject({ currencyCode: "EUR", theme: "midnight" });
  });

  it.each(["tombstone", "category cap", "budget", "bill"])("recognizes legacy %s history and stamps without prompting", async (kind) => {
    const category = await addCategory(kind === "category cap" ? 0 : undefined);
    if (kind === "tombstone") {
      const transaction = await repo.addTransaction({ amountCents: 100, type: "expense", date: "2026-10-20", categoryId: category.id, isRecurring: false });
      await repo.deleteTransaction(transaction.id);
      expect(await repo.countTransactions()).toBe(0);
    } else if (kind === "budget") {
      await repo.setMonthlyBudget({ monthYear: "2026-10", totalBudgetCapCents: 0 });
    } else if (kind === "bill") {
      await repo.addBill({ title: "Rent", icon: "home", colorHex: "#10b981", amountCents: 0,
        frequency: "monthly", nextDueDate: "2026-11-01", autoLog: false, isActive: true, categoryId: category.id });
    }
    renderGate();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument(), poll);
    expect((await repo.getSettings()).currencyConfirmedAt).toEqual(expect.any(String));
    expect((await repo.getSettings()).currencyCode).toBe("INR");
  });

  it("does not treat seeded categories without caps as financial history", async () => {
    await addCategory();
    renderGate();
    await expectConfirmation();
  });

  it("keeps controls hidden after a failed acknowledgement and permits retry", async () => {
    const user = userEvent.setup();
    vi.spyOn(DexieRepository.prototype, "updateSettings").mockRejectedValueOnce(new Error("write failed"));
    renderGate();
    await expectConfirmation();
    await user.click(screen.getByTestId("currency-confirm"));
    expect(await screen.findByRole("alert", {}, poll)).toHaveTextContent("Could not confirm your currency");
    await expectConfirmation();
    await user.click(screen.getByTestId("currency-confirm"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument(), poll);
  });

  it("permits retry when the initial history read fails", async () => {
    const user = userEvent.setup();
    vi.spyOn(repo, "getCurrencyAmountSummary").mockRejectedValue(new Error("read failed"));
    renderGate();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not check your currency");
    expect(screen.queryByRole("button", { name: "Save amount" })).not.toBeInTheDocument();
    vi.mocked(repo.getCurrencyAmountSummary).mockRestore();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await expectConfirmation();
  });

  it("does not confirm currency when live settings arrive during a Retry click", async () => {
    const user = userEvent.setup();
    const settings = await repo.getSettings();
    const liveSettings = vi.spyOn(live, "useLiveSettings").mockReturnValue(undefined);
    const summary = vi.spyOn(repo, "getCurrencyAmountSummary")
      .mockRejectedValue(new Error("read failed"));
    const view = renderGate();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not check your currency");
    const retryButton = screen.getByRole("button", { name: "Retry" });
    await user.pointer({ keys: "[MouseLeft>]", target: retryButton });

    summary.mockRestore();
    liveSettings.mockReturnValue(settings);
    view.rerender(<CurrencyEntryGate>{child}</CurrencyEntryGate>);
    await expectConfirmation();
    await act(async () => {
      await user.pointer({ keys: "[/MouseLeft]", target: retryButton });
    });

    await expectConfirmation();
    expect((await repo.getSettings()).currencyConfirmedAt).toBeUndefined();
    await user.click(screen.getByTestId("currency-confirm"));
    await waitFor(async () => expect((await repo.getSettings()).currencyConfirmedAt)
      .toEqual(expect.any(String)), poll);
    expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument();
  });

  it("tracks another connection's selected currency and acknowledgement", async () => {
    renderGate();
    await expectConfirmation();
    const otherConnection = new DexieRepository();
    await act(async () => {
      await otherConnection.switchEmptyVaultCurrency(await otherConnection.getSettings(), "EUR");
    });
    await expectConfirmation("EUR");
    await act(async () => {
      await otherConnection.updateSettings({ currencyConfirmedAt: new Date().toISOString() });
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Save amount" })).toBeInTheDocument(), poll);
  });

  it("does not check a closed money-entry sheet", async () => {
    const check = vi.spyOn(repo, "getCurrencyAmountSummary");
    const view = renderGate(false);
    expect(screen.queryByTestId("currency-confirmation")).not.toBeInTheDocument();
    expect(check).not.toHaveBeenCalled();
    view.rerender(<CurrencyEntryGate active>{child}</CurrencyEntryGate>);
    await expectConfirmation();
  });

  it("validates the optional acknowledgement as an ISO timestamp", async () => {
    const settings = await repo.getSettings();
    expect(v.safeParse(AppSettingsSchema, settings).success).toBe(true);
    expect(v.safeParse(AppSettingsSchema, { ...settings, currencyConfirmedAt: "yesterday" }).success).toBe(false);
  });
});

describe("money draft confirmation binding", () => {
  it("uses the stored currency for a save before live settings arrive", async () => {
    const settings = await repo.updateSettings({ currencyConfirmedAt: "2026-08-01T00:00:00.000Z" });
    const { result } = renderHook(() => useCurrencyDraftBinding(true, undefined, vi.fn(), true), { wrapper });
    const { repository, currency } = await result.current();
    expect(currency).toEqual({ currencyCode: "INR", currencyRevision: settings.currencyRevision });
    await repository.setMonthlyBudget({ monthYear: "2026-10", totalBudgetCapCents: 100 });
    expect(await repo.getBudgetForMonth("2026-10")).toMatchObject({ totalBudgetCapCents: 100 });
  });

  it("defers binding for the picker, then protects a confirmed draft from later switches", async () => {
    const reset = vi.fn();
    const opening = await repo.getSettings();
    const { result, rerender } = renderHook(({ settings }) => useCurrencyDraftRepository(true, settings, reset, true), {
      wrapper, initialProps: { settings: opening },
    });
    await expect(result.current()).rejects.toThrow("Confirm your currency");
    const switched = await repo.switchEmptyVaultCurrency(opening, "USD");
    rerender({ settings: switched! });
    expect(reset).not.toHaveBeenCalled();
    const confirmed = await repo.updateSettings({ currencyConfirmedAt: new Date().toISOString() });
    // Fast entry after the gate's write can beat the settings live subscription.
    await expect(result.current()).resolves.toBeDefined();
    rerender({ settings: confirmed });
    const queued = result.current;
    const guardedRepository = await queued();
    const changedAgain = await repo.switchEmptyVaultCurrency(confirmed, "EUR");
    rerender({ settings: changedAgain! });
    expect(reset).toHaveBeenCalledTimes(1);
    await expect(queued()).rejects.toThrow("The vault currency changed");
    await expect(guardedRepository.setMonthlyBudget({ monthYear: "2026-10", totalBudgetCapCents: 100 })).rejects.toThrow();
  });

  it("preserves the guard for legacy callers without the confirmation option", async () => {
    const reset = vi.fn();
    const opening = await repo.getSettings();
    const { result, rerender } = renderHook(({ settings }) => useCurrencyDraftRepository(true, settings, reset), {
      wrapper, initialProps: { settings: opening },
    });
    await expect(result.current()).resolves.toBeDefined();
    const next = await repo.switchEmptyVaultCurrency(opening, "USD");
    rerender({ settings: next! });
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
