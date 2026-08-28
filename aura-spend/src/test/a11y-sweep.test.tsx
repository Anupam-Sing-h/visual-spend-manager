import { render } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import axe from "axe-core";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { PWAProvider } from "@/components/providers/PWAProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { LiquidGlassTabBar } from "@/components/navigation/LiquidGlassTabBar";
import { InstallPromptCard } from "@/components/pwa/InstallPromptCard";
import { IOSInstallSheet } from "@/components/pwa/IOSInstallSheet";
import { PersistenceBanner } from "@/components/settings/PersistenceBanner";
import { CurrencySelectSheet } from "@/components/settings/CurrencySelectSheet";
import { WipeAllConfirmModal } from "@/components/settings/WipeAllConfirmModal";
import { NumpadKeypad } from "@/components/drawers/NumpadKeypad";
import { SmartLeafChips } from "@/components/drawers/SmartLeafChips";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <PWAProvider>
      <StorageProvider>{ui}</StorageProvider>
    </PWAProvider>
  );
}

async function scanA11y(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: {
      // Color contrast in JSDOM lacks real computed layout styles; tested in theme-contrast.test.ts
      "color-contrast": { enabled: false },
    },
  });

  const criticalAndSerious = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious"
  );

  return { results, violations: criticalAndSerious };
}

describe("Comprehensive Axe-Core A11y Sweep (S07-T07 · Audit #11)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await resetDatabaseForTests();
  });

  it("LiquidGlassTabBar has zero critical/serious a11y violations", async () => {
    const { container } = renderWithProviders(<LiquidGlassTabBar />);
    const { violations } = await scanA11y(container);
    expect(violations).toEqual([]);
  });

  it("InstallPromptCard has zero critical/serious a11y violations", async () => {
    const { container } = renderWithProviders(<InstallPromptCard />);
    const { violations } = await scanA11y(container);
    expect(violations).toEqual([]);
  });

  it("IOSInstallSheet has zero critical/serious a11y violations", async () => {
    const { container } = renderWithProviders(
      <IOSInstallSheet isOpen={true} onClose={vi.fn()} />
    );
    const { violations } = await scanA11y(container);
    expect(violations).toEqual([]);
  });

  it("PersistenceBanner has zero critical/serious a11y violations", async () => {
    const { container } = renderWithProviders(<PersistenceBanner />);
    const { violations } = await scanA11y(container);
    expect(violations).toEqual([]);
  });

  it("CurrencySelectSheet has zero critical/serious a11y violations", async () => {
    const { container } = renderWithProviders(
      <CurrencySelectSheet
        isOpen={true}
        currentCurrency="USD"
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />
    );
    const { violations } = await scanA11y(container);
    expect(violations).toEqual([]);
  });

  it("WipeAllConfirmModal has zero critical/serious a11y violations", async () => {
    const { container } = renderWithProviders(
      <WipeAllConfirmModal
        isOpen={true}
        onSuccess={vi.fn()}
        onClose={vi.fn()}
      />
    );
    const { violations } = await scanA11y(container);
    expect(violations).toEqual([]);
  });

  it("NumpadKeypad has zero critical/serious a11y violations", async () => {
    const { container } = renderWithProviders(
      <NumpadKeypad display="42.50" onDisplayChange={vi.fn()} />
    );
    const { violations } = await scanA11y(container);
    expect(violations).toEqual([]);
  });

  it("SmartLeafChips has zero critical/serious a11y violations", async () => {
    const { container } = renderWithProviders(
      <SmartLeafChips
        chips={[
          {
            id: "1",
            name: "Coffee",
            icon: "coffee",
            colorHex: "#007AFF",
            parentId: null,
            orderIndex: 0,
            isArchived: false,
            isDeleted: false,
            syncStatus: "synced",
            version: 1,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ]}
        onSelect={vi.fn()}
      />
    );
    const { violations } = await scanA11y(container);
    expect(violations).toEqual([]);
  });
});
