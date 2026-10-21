import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { PWAProvider } from "@/components/providers/PWAProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";
import { AppDrawers } from "./AppDrawers";

// Sibling drawers use the router at module render (mocked app router).
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

/**
 * P1-09 fix: the drawer host lives in the shell layout, so Quick-Log (and
 * friends) open from EVERY route — the reports/categories/ledger empty
 * states deep-link here. Regression: the host used to mount only on `/`,
 * leaving those CTAs flipping store state that nothing rendered.
 */
describe("AppDrawers (shell-mounted host)", () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
    useAppStore.setState({ activeDrawer: null });
  });

  function renderHost() {
    const repo = new DexieRepository();
    return render(
      <PWAProvider>
        <StorageProvider repository={repo}>
          <AppDrawers />
        </StorageProvider>
      </PWAProvider>
    );
  }

  it("opens Quick-Log from store state with no calendar on screen", async () => {
    renderHost();
    expect(screen.queryByTestId("sheet-content")).toBeNull();
    act(() => {
      useAppStore.getState().openQuickLog();
    });
    // Dynamic drawer chunks transform slowly under parallel-suite load.
    await waitFor(
      () => expect(screen.getByTestId("sheet-content")).toBeInTheDocument(),
      { timeout: 15000 }
    );
    act(() => {
      useAppStore.getState().closeDrawer();
    });
    await waitFor(
      () => expect(screen.queryByTestId("sheet-content")).toBeNull(),
      { timeout: 8000 }
    );
  });

  it("opens day detail from store state", async () => {
    renderHost();
    act(() => {
      useAppStore.getState().openDayDetail("2026-08-14");
    });
    await waitFor(
      () => expect(screen.getByTestId("sheet-content")).toBeInTheDocument(),
      { timeout: 8000 }
    );
  });

  it("returns focus to the FAB when the invitation trigger has been removed", async () => {
    renderHost();
    const invitationTrigger = document.createElement("button");
    invitationTrigger.textContent = "Add your first expense";
    const fab = document.createElement("button");
    fab.setAttribute("data-testid", "fab");
    fab.textContent = "Add expense";
    document.body.append(invitationTrigger, fab);
    try {
      invitationTrigger.focus();
      expect(invitationTrigger).toHaveFocus();
      act(() => useAppStore.getState().openQuickLog());
      await waitFor(() => expect(screen.getByTestId("sheet-content")).toBeInTheDocument(), { timeout: 15000 });
      // A successful first save removes its invitation from the calendar.
      invitationTrigger.remove();
      act(() => useAppStore.getState().closeDrawer());
      await waitFor(() => expect(screen.queryByTestId("sheet-content")).toBeNull(), { timeout: 8000 });
      await waitFor(() => expect(fab).toHaveFocus());
    } finally {
      invitationTrigger.remove();
      fab.remove();
    }
  });
});
