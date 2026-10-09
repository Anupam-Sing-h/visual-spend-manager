import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import manifest from "@/app/manifest";
import { InstallPromptCard } from "./InstallPromptCard";
import { IOSInstallSheet } from "./IOSInstallSheet";
import * as PWAProviderModule from "@/components/providers/PWAProvider";

describe("PWA Manifest & Installability (S07-T02)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("manifest conforms to TECH §9.3 spec", () => {
    const m = manifest();
    expect(m.name).toContain("AuraSpend");
    expect(m.short_name).toBe("AuraSpend");
    expect(m.display).toBe("standalone");
    expect(m.orientation).toBe("portrait");
    // P0-10: launch splash matches the default light canvas (was #0F1412,
    // which flashed dark before a light first paint).
    expect(m.background_color).toBe("#F2F2F7");
    // P1-11 follow-up: static manifest chrome is neutral too (was #007AFF,
    // which flashed blue on cold boots before JS applied the per-theme
    // colour). Runtime per-theme retint is unchanged (ThemePicker tests).
    expect(m.theme_color).toBe("#F2F2F7");
    expect(m.start_url).toBe("/");

    const icons = m.icons ?? [];
    expect(icons.length).toBeGreaterThanOrEqual(4);

    const sizes = icons.map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");

    const purposes = icons.map((i) => i.purpose);
    expect(purposes).toContain("any");
    expect(purposes).toContain("maskable");
  });

  it("renders installed badge when running in standalone mode", () => {
    vi.spyOn(PWAProviderModule, "usePWA").mockReturnValue({
      isOnline: true,
      registration: null,
      updateAvailable: false,
      applyUpdate: vi.fn(),
      canInstall: false,
      isInstalled: true,
      promptInstall: vi.fn(),
    });

    render(<InstallPromptCard />);
    expect(screen.getByTestId("pwa-installed-badge")).toBeInTheDocument();
    expect(screen.getByText(/AuraSpend is Installed/i)).toBeInTheDocument();
  });

  it("renders install button when canInstall is true and prompts user on click", async () => {
    const user = userEvent.setup();
    const promptInstall = vi.fn().mockResolvedValue(true);

    vi.spyOn(PWAProviderModule, "usePWA").mockReturnValue({
      isOnline: true,
      registration: null,
      updateAvailable: false,
      applyUpdate: vi.fn(),
      canInstall: true,
      isInstalled: false,
      promptInstall,
    });

    render(<InstallPromptCard />);
    expect(screen.getByTestId("pwa-install-card")).toBeInTheDocument();
    const btn = screen.getByTestId("pwa-install-button");
    expect(btn).toBeInTheDocument();

    await user.click(btn);
    expect(promptInstall).toHaveBeenCalledTimes(1);
  });

  it("renders iOS instructions card on iOS userAgent and opens IOSInstallSheet", async () => {
    const user = userEvent.setup();
    vi.spyOn(PWAProviderModule, "usePWA").mockReturnValue({
      isOnline: true,
      registration: null,
      updateAvailable: false,
      applyUpdate: vi.fn(),
      canInstall: false,
      isInstalled: false,
      promptInstall: vi.fn(),
    });

    // Mock iOS user agent
    const origUa = navigator.userAgent;
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
      configurable: true,
    });

    render(<InstallPromptCard />);
    expect(screen.getByTestId("pwa-ios-install-card")).toBeInTheDocument();

    const instrBtn = screen.getByTestId("open-ios-install-sheet");
    await user.click(instrBtn);

    expect(screen.getByTestId("ios-install-sheet")).toBeInTheDocument();
    expect(screen.getAllByText(/Add to Home Screen/i).length).toBeGreaterThanOrEqual(1);

    const closeBtn = screen.getByTestId("close-ios-install-sheet");
    await user.click(closeBtn);

    expect(screen.queryByTestId("ios-install-sheet")).not.toBeInTheDocument();

    Object.defineProperty(navigator, "userAgent", {
      value: origUa,
      configurable: true,
    });
  });

  it("closes IOSInstallSheet when 'Got it' button is clicked", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<IOSInstallSheet isOpen={true} onClose={onClose} />);
    expect(screen.getByTestId("ios-install-sheet")).toBeInTheDocument();

    const gotItBtn = screen.getByRole("button", { name: /got it/i });
    await user.click(gotItBtn);

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
