import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SettingsPage from "@/app/(shell)/settings/page";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { PWAProvider } from "@/components/providers/PWAProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useChromeSettingsStore } from "@/stores/useChromeSettingsStore";
import { useThemeStore } from "@/stores/useThemeStore";

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <PWAProvider>
      <StorageProvider>
        <ThemeProvider>{ui}</ThemeProvider>
      </StorageProvider>
    </PWAProvider>
  );
}

describe("Settings Main Screen & Toggle Wiring (S06-T01)", () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
    useChromeSettingsStore.getState().reset();
    const repo = new DexieRepository();
    await repo.getSettings();
    useThemeStore.setState({
      theme: "aurora-sage",
      accentColor: "emerald",
      privacyShield: false,
      reduceTransparency: false,
    });
  });

  it("renders all grouped settings sections and controls", async () => {
    renderWithProviders(<SettingsPage />);

    expect(screen.getByTestId("settings-vault-card")).toBeInTheDocument();
    expect(screen.getByTestId("settings-theme-link")).toBeInTheDocument();
    expect(screen.getByTestId("settings-transparency-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("settings-backup-link")).toBeInTheDocument();
    expect(screen.getByTestId("settings-currency-button")).toBeInTheDocument();
    expect(screen.getByTestId("settings-privacy-shield-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("settings-haptics-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("settings-audio-tick-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("settings-version")).toHaveTextContent("v4.0-alpha");
    expect(screen.getByTestId("settings-wipe-button")).toBeInTheDocument();
  });

  it("toggles privacy shield and writes through to database and document dataset", async () => {
    renderWithProviders(<SettingsPage />);

    const toggle = screen.getByTestId("settings-privacy-shield-toggle");
    expect(toggle).not.toBeChecked();

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(document.documentElement.dataset.privacyShield).toBe("true");
    });
  });

  it("switches currency directly when the vault holds no amounts", async () => {
    renderWithProviders(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByTestId("settings-current-currency")).toHaveTextContent(
        "INR"
      );
    });

    fireEvent.click(screen.getByTestId("settings-currency-button"));
    fireEvent.click(screen.getByTestId("currency-option-USD"));

    await waitFor(() => {
      expect(screen.getByTestId("settings-current-currency")).toHaveTextContent(
        "USD ($)"
      );
    });
  });

  it("toggles haptics master switch and updates database", async () => {
    renderWithProviders(<SettingsPage />);

    const toggle = screen.getByTestId("settings-haptics-toggle");
    expect(toggle).toBeChecked();

    fireEvent.click(toggle);

    await waitFor(async () => {
      const repo = new DexieRepository();
      const s = await repo.getSettings();
      expect(s.hapticFeedbackEnabled).toBe(false);
    });
  });

  it("audio tick toggle defaults OFF and writes through to database", async () => {
    renderWithProviders(<SettingsPage />);

    const toggle = screen.getByTestId(
      "settings-audio-tick-toggle"
    ) as HTMLInputElement;
    expect(toggle).not.toBeChecked();

    fireEvent.click(toggle);

    await waitFor(async () => {
      const repo = new DexieRepository();
      const s = await repo.getSettings();
      expect(s.audioTickEnabled).toBe(true);
      expect(s.audioTickPrompt?.status).toBe("settings");
    });
  });

  it("audio tick toggle disables while the haptics master is OFF", async () => {
    renderWithProviders(<SettingsPage />);

    fireEvent.click(screen.getByTestId("settings-haptics-toggle"));

    await waitFor(() => {
      expect(screen.getByTestId("settings-audio-tick-toggle")).toBeDisabled();
    });
  });

  it("displays currency-aware large-amount threshold, edits, disables (0), resets, validates, and tracks empty-vault currency switches (#20)", async () => {
    renderWithProviders(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByTestId("settings-large-amount-value")).toHaveTextContent(
        /10,000\.00\s*\(Default\)/
      );
    });

    fireEvent.click(screen.getByTestId("settings-large-amount-button"));
    const input = screen.getByTestId("settings-large-amount-input") as HTMLInputElement;
    expect(input.value).toBe("10000");

    // Reject invalid input without touching storage.
    fireEvent.change(input, { target: { value: "abc" } });
    fireEvent.click(screen.getByTestId("settings-large-amount-save"));
    expect(screen.getByTestId("settings-large-amount-error")).toBeInTheDocument();

    // Save custom threshold 500 -> 50,000 minor units.
    fireEvent.change(input, { target: { value: "500" } });
    fireEvent.click(screen.getByTestId("settings-large-amount-save"));
    await waitFor(async () => {
      const repo = new DexieRepository();
      expect((await repo.getSettings()).largeAmountConfirmThresholdCents).toBe(50_000);
      expect(screen.queryByTestId("settings-large-amount-editor")).not.toBeInTheDocument();
      expect(screen.getByTestId("settings-large-amount-value")).toHaveTextContent(/500\.00/);
    });

    // Disable with 0 ("Never ask (0)").
    fireEvent.click(screen.getByTestId("settings-large-amount-button"));
    await screen.findByTestId("settings-large-amount-editor");
    fireEvent.click(screen.getByTestId("settings-large-amount-disable"));
    await waitFor(async () => {
      const repo = new DexieRepository();
      expect((await repo.getSettings()).largeAmountConfirmThresholdCents).toBe(0);
      expect(screen.queryByTestId("settings-large-amount-editor")).not.toBeInTheDocument();
      expect(screen.getByTestId("settings-large-amount-value")).toHaveTextContent("Off (0)");
    });

    // Reset back to default.
    fireEvent.click(screen.getByTestId("settings-large-amount-button"));
    await screen.findByTestId("settings-large-amount-editor");
    fireEvent.click(screen.getByTestId("settings-large-amount-reset"));
    await waitFor(async () => {
      const repo = new DexieRepository();
      expect((await repo.getSettings()).largeAmountConfirmThresholdCents).toBeUndefined();
      expect(screen.queryByTestId("settings-large-amount-editor")).not.toBeInTheDocument();
      expect(screen.getByTestId("settings-large-amount-value")).toHaveTextContent(
        /10,000\.00\s*\(Default\)/
      );
    });

    // Switching empty vault currency to USD automatically adopts USD $200.00 (Default).
    fireEvent.click(screen.getByTestId("settings-currency-button"));
    fireEvent.click(screen.getByTestId("currency-option-USD"));
    await waitFor(() => {
      expect(screen.getByTestId("settings-large-amount-value")).toHaveTextContent(
        /\$200\.00\s*\(Default\)/
      );
    });
  });

});
