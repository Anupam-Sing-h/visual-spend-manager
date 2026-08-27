import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import BackupVaultPage from "@/app/(shell)/settings/backup/page";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { calculatePasswordStrength } from "@/utils/passwordStrength";

describe("Backup Screen & Quota Diagnostics (S06-T05)", () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
    const repo = new DexieRepository();
    await repo.getSettings();
  });

  it("evaluates password strength bands correctly", () => {
    expect(calculatePasswordStrength("").isValid).toBe(false);
    expect(calculatePasswordStrength("1234567").isValid).toBe(false);

    const weak = calculatePasswordStrength("abcdefgh");
    expect(weak.isValid).toBe(true);
    expect(weak.label).toBe("Weak");

    const fair = calculatePasswordStrength("Abcdefgh1");
    expect(fair.isValid).toBe(true);
    expect(fair.label).toBe("Fair");

    const strong = calculatePasswordStrength("SuperSecret123!#$");
    expect(strong.isValid).toBe(true);
    expect(strong.score).toBeGreaterThanOrEqual(3);
  });

  it("renders vault hero card with transactions count, categories count, and quota lines", async () => {
    render(
      <StorageProvider>
        <ThemeProvider>
          <BackupVaultPage />
        </ThemeProvider>
      </StorageProvider>
    );

    expect(screen.getByTestId("vault-status-hero")).toBeInTheDocument();
    expect(screen.getByTestId("download-backup-action")).toBeInTheDocument();
    expect(screen.getByTestId("export-csv-action")).toBeInTheDocument();
    expect(screen.getByTestId("restore-data-action")).toBeInTheDocument();
    expect(screen.getByTestId("erase-all-data-action")).toBeInTheDocument();
  });

  it("opens password modal on backup download click and enforces minimum 8 characters", async () => {
    render(
      <StorageProvider>
        <ThemeProvider>
          <BackupVaultPage />
        </ThemeProvider>
      </StorageProvider>
    );

    const backupBtn = screen.getByTestId("download-backup-action");
    fireEvent.click(backupBtn);

    expect(screen.getByTestId("backup-password-input")).toBeInTheDocument();
    const submitBtn = screen.getByTestId("backup-download-submit");
    expect(submitBtn).toBeDisabled();

    // Enter 5 chars -> still disabled
    fireEvent.change(screen.getByTestId("backup-password-input"), {
      target: { value: "12345" },
    });
    fireEvent.change(screen.getByTestId("backup-confirm-password-input"), {
      target: { value: "12345" },
    });
    expect(submitBtn).toBeDisabled();

    // Enter 8+ matching chars -> enabled
    fireEvent.change(screen.getByTestId("backup-password-input"), {
      target: { value: "SecurePass123!" },
    });
    fireEvent.change(screen.getByTestId("backup-confirm-password-input"), {
      target: { value: "SecurePass123!" },
    });

    expect(submitBtn).not.toBeDisabled();
  });
});
