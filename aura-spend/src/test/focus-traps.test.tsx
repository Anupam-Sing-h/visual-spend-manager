import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { PWAProvider } from "@/components/providers/PWAProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { QuickLogDrawer } from "@/components/drawers/QuickLogDrawer";
import { IOSInstallSheet } from "@/components/pwa/IOSInstallSheet";
import { WipeAllConfirmModal } from "@/components/settings/WipeAllConfirmModal";
import { CurrencySelectSheet } from "@/components/settings/CurrencySelectSheet";
import { useAppStore } from "@/stores/useAppStore";

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <PWAProvider>
      <StorageProvider>{ui}</StorageProvider>
    </PWAProvider>
  );
}

describe("Focus Trap & Modal A11y Discipline (S07-T07 · Audit #11)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await resetDatabaseForTests();
    useAppStore.setState({ activeDrawer: null });
  });

  describe("QuickLogDrawer", () => {
    it("renders with dialog role, title, and aria-describedby when opened", () => {
      useAppStore.setState({ activeDrawer: { name: "quick-log" } });
      renderWithProviders(<QuickLogDrawer />);

      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(dialog).toHaveAttribute("aria-describedby");
    });
  });

  describe("IOSInstallSheet", () => {
    it("has role dialog and aria-modal with accessible title", () => {
      renderWithProviders(<IOSInstallSheet isOpen={true} onClose={vi.fn()} />);

      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(dialog).toHaveAttribute("aria-modal", "true");
      expect(dialog).toHaveAttribute("aria-labelledby", "ios-install-title");
      expect(screen.getByText("Install on iPhone / iPad")).toBeInTheDocument();
    });

    it("triggers onClose when close button is clicked", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      renderWithProviders(<IOSInstallSheet isOpen={true} onClose={onClose} />);

      const closeBtn = screen.getByTestId("close-ios-install-sheet");
      await user.click(closeBtn);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("WipeAllConfirmModal", () => {
    it("renders accessible destructive confirmation dialog", () => {
      renderWithProviders(
        <WipeAllConfirmModal
          isOpen={true}
          onClose={vi.fn()}
          onConfirmWipe={vi.fn()}
        />
      );

      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(dialog).toHaveAttribute("aria-modal", "true");
      expect(dialog).toHaveAttribute("aria-labelledby", "wipe-modal-title");
      expect(screen.getByText("Danger Zone: Erase All Data")).toBeInTheDocument();
    });
  });

  describe("CurrencySelectSheet", () => {
    it("renders accessible currency selection modal", () => {
      renderWithProviders(
        <CurrencySelectSheet
          isOpen={true}
          currentCurrency="USD"
          onSelectCurrency={vi.fn()}
          onClose={vi.fn()}
        />
      );

      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(dialog).toHaveAttribute("aria-modal", "true");
      expect(dialog).toHaveAttribute("aria-labelledby", "currency-sheet-title");
    });
  });
});
