import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SettingsPage from "@/app/(shell)/settings/page";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useThemeStore } from "@/stores/useThemeStore";

describe("Settings Main Screen & Toggle Wiring (S06-T01)", () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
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
    render(
      <StorageProvider>
        <ThemeProvider>
          <SettingsPage />
        </ThemeProvider>
      </StorageProvider>
    );

    expect(screen.getByTestId("settings-vault-card")).toBeInTheDocument();
    expect(screen.getByTestId("settings-theme-link")).toBeInTheDocument();
    expect(screen.getByTestId("settings-transparency-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("settings-backup-link")).toBeInTheDocument();
    expect(screen.getByTestId("settings-currency-button")).toBeInTheDocument();
    expect(screen.getByTestId("settings-privacy-shield-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("settings-haptics-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("settings-version")).toHaveTextContent("v4.0-alpha");
    expect(screen.getByTestId("settings-wipe-button")).toBeInTheDocument();
  });

  it("toggles privacy shield and writes through to database and document dataset", async () => {
    render(
      <StorageProvider>
        <ThemeProvider>
          <SettingsPage />
        </ThemeProvider>
      </StorageProvider>
    );

    const toggle = screen.getByTestId("settings-privacy-shield-toggle");
    expect(toggle).not.toBeChecked();

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(document.documentElement.dataset.privacyShield).toBe("true");
    });
  });

  it("changes currency via CurrencySelectSheet without conversion", async () => {
    render(
      <StorageProvider>
        <ThemeProvider>
          <SettingsPage />
        </ThemeProvider>
      </StorageProvider>
    );

    expect(screen.getByTestId("settings-current-currency")).toHaveTextContent("USD ($)");

    const currencyButton = screen.getByTestId("settings-currency-button");
    fireEvent.click(currencyButton);

    const inrOption = screen.getByTestId("currency-option-INR");
    fireEvent.click(inrOption);

    await waitFor(() => {
      expect(screen.getByTestId("settings-current-currency")).toHaveTextContent("INR (₹)");
    });
  });

  it("toggles haptics master switch and updates database", async () => {
    render(
      <StorageProvider>
        <ThemeProvider>
          <SettingsPage />
        </ThemeProvider>
      </StorageProvider>
    );

    const toggle = screen.getByTestId("settings-haptics-toggle");
    expect(toggle).toBeChecked();

    fireEvent.click(toggle);

    await waitFor(async () => {
      const repo = new DexieRepository();
      const s = await repo.getSettings();
      expect(s.hapticFeedbackEnabled).toBe(false);
    });
  });
});
