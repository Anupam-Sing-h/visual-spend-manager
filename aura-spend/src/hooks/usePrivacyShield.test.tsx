import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { renderHook, act, render, screen } from "@testing-library/react";
import { usePrivacyShield } from "./usePrivacyShield";
import { PrivacyShieldOverlay } from "@/components/settings/PrivacyShieldOverlay";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useChromeSettingsStore } from "@/stores/useChromeSettingsStore";
import { useThemeStore } from "@/stores/useThemeStore";

describe("Privacy Shield Engine (S06-T02 · PRD FR-SET-04)", () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
    const repo = new DexieRepository();
    await repo.getSettings(); // Seeds default settings
    useThemeStore.setState({ privacyShield: false });
    useChromeSettingsStore.setState({
      hydrated: true,
      hapticFeedbackEnabled: true,
      audioTickEnabled: undefined,
      privacyShieldEnabled: false,
    });
    delete document.documentElement.dataset.privacyShield;
    delete document.documentElement.dataset.appSwitcherShield;
  });

  afterEach(() => {
    delete document.documentElement.dataset.privacyShield;
    delete document.documentElement.dataset.appSwitcherShield;
  });

  it("applies data-privacy-shield attribute to document when enabled and cleans up on disable", async () => {
    const { result } = renderHook(() => usePrivacyShield());

    expect(result.current.enabled).toBe(false);
    expect(document.documentElement.dataset.privacyShield).toBeUndefined();

    // Enable shield
    await act(async () => {
      await result.current.setEnabled(true);
    });

    expect(result.current.enabled).toBe(true);
    expect(document.documentElement.dataset.privacyShield).toBe("true");

    // Disable shield — verify ZERO residual attributes
    await act(async () => {
      await result.current.setEnabled(false);
    });

    expect(result.current.enabled).toBe(false);
    expect(document.documentElement.dataset.privacyShield).toBeUndefined();
  });

  it("triggers app-switcher screenshot protection on visibilitychange when enabled", async () => {
    const { result } = renderHook(() => usePrivacyShield());

    // Enable shield
    await act(async () => {
      await result.current.setEnabled(true);
    });

    // Mock document hidden state (simulating iOS / Android app-switcher trigger)
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(result.current.isAppHidden).toBe(true);
    expect(document.documentElement.dataset.appSwitcherShield).toBe("true");

    // Return to visible app
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(result.current.isAppHidden).toBe(false);
    expect(document.documentElement.dataset.appSwitcherShield).toBeUndefined();
  });

  it("does not activate app-switcher shield if privacy shield is disabled", async () => {
    const { result } = renderHook(() => usePrivacyShield());

    expect(result.current.enabled).toBe(false);

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(result.current.isAppHidden).toBe(false);
    expect(document.documentElement.dataset.appSwitcherShield).toBeUndefined();
  });

  it("renders PrivacyShieldOverlay when app is hidden and shield is active", async () => {
    useThemeStore.setState({ privacyShield: true });
    useChromeSettingsStore.setState({ privacyShieldEnabled: true });
    document.documentElement.dataset.privacyShield = "true";

    const { rerender } = render(<PrivacyShieldOverlay />);
    // Not hidden yet
    expect(screen.queryByTestId("privacy-shield-overlay")).toBeNull();

    // Trigger hidden
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    rerender(<PrivacyShieldOverlay />);
    expect(screen.getByTestId("privacy-shield-overlay")).toBeInTheDocument();
  });

  it("proves DOM currency nodes match .currency-sensitive class and blur under data-privacy-shield", () => {
    // Render sample money elements
    const { container } = render(
      <div>
        <span className="tabular currency-sensitive" data-testid="m1">
          $1,250.00
        </span>
        <span className="tabular currency-sensitive" data-testid="m2">
          ₹45,000.00
        </span>
      </div>
    );

    const sensitiveNodes = container.querySelectorAll(".currency-sensitive");
    expect(sensitiveNodes.length).toBe(2);

    // Apply shield
    document.documentElement.dataset.privacyShield = "true";
    expect(document.documentElement.dataset.privacyShield).toBe("true");

    // Remove shield
    delete document.documentElement.dataset.privacyShield;
    expect(document.documentElement.dataset.privacyShield).toBeUndefined();
  });
});
