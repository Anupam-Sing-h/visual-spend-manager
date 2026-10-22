import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StrictMode, useState } from "react";
import type { AppSettingsRecord } from "@/types/models";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useChromeSettingsStore } from "@/stores/useChromeSettingsStore";
import {
  StorageProvider,
  useRepository,
} from "./StorageProvider";

beforeEach(async () => {
  useChromeSettingsStore.getState().reset();
  await resetDatabaseForTests();
});

function SeamProbe() {
  const getRepository = useRepository();
  const [currency, setCurrency] = useState("unset");

  return (
    <div>
      <span data-seam-currency>{currency}</span>
      <button
        type="button"
        onClick={() => {
          void getRepository().then((repo) =>
            repo.getSettings().then((settings) => setCurrency(settings.currencyCode))
          );
        }}
      >
        read
      </button>
    </div>
  );
}

/**
 * S03-T01 retired the StubRepository: the default engine is now the real
 * DexieRepository (booting on fake-indexeddb in this suite). Swapping
 * engines still requires ZERO consumer changes — the probe above is
 * identical in both renders.
 */
describe("storage seam (S01-T06, swapped S03-T01)", () => {
  it("defaults to the live Dexie engine and serves settings through the interface", async () => {
    const user = userEvent.setup();
    render(
      <StorageProvider>
        <SeamProbe />
      </StorageProvider>
    );

    await user.click(screen.getByRole("button", { name: "read" }));
    await waitFor(() =>
      expect(screen.getByText("INR")).toBeInTheDocument()
    );
  });

  it("accepts an interface-typed injected repository with no component changes", async () => {
    const user = userEvent.setup();

    // Minimal fake engine — same interface, different behavior.
    const fakeSettings: AppSettingsRecord = {
      id: "app-settings",
      theme: "oled-black",
      accentColor: "cyan",
      currencyCode: "EUR",
      autoSnapshotEnabled: false,
      reduceTransparency: true,
      hapticFeedbackEnabled: false,
      privacyShieldEnabled: false,
    };
    const fakeRepo = {
      getSettings: async () => fakeSettings,
      updateSettings: async (patch: Partial<AppSettingsRecord>) => ({
        ...fakeSettings,
        ...patch,
      }),
    } as IExpenseRepository;

    render(
      <StorageProvider repository={fakeRepo}>
        <SeamProbe />
      </StorageProvider>
    );

    await user.click(screen.getByRole("button", { name: "read" }));
    await waitFor(() =>
      expect(screen.getByText("EUR")).toBeInTheDocument()
    );
  });

  it("hydrates the chrome-settings snapshot from the injected repository", async () => {
    const fakeSettings: AppSettingsRecord = {
      id: "app-settings",
      theme: "oled-black",
      accentColor: "cyan",
      currencyCode: "EUR",
      autoSnapshotEnabled: false,
      reduceTransparency: false,
      hapticFeedbackEnabled: false,
      audioTickEnabled: true,
      privacyShieldEnabled: true,
    };
    const fakeRepo = {
      getSettings: async () => fakeSettings,
      updateSettings: async (patch: Partial<AppSettingsRecord>) => ({
        ...fakeSettings,
        ...patch,
      }),
    } as IExpenseRepository;

    render(
      <StorageProvider repository={fakeRepo}>
        <span>boot</span>
      </StorageProvider>
    );

    await waitFor(() => {
      const chrome = useChromeSettingsStore.getState();
      expect(chrome.hydrated).toBe(true);
      expect(chrome.hapticFeedbackEnabled).toBe(false);
      expect(chrome.audioTickEnabled).toBe(true);
      expect(chrome.privacyShieldEnabled).toBe(true);
    });
  });

  it("throws when a consumer mounts without the provider", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<SeamProbe />)).toThrow(/StorageProvider/);
    errorSpy.mockRestore();
  });

  it("boot-seeds the settings singleton so live settings resolve on fresh installs (RC6-02)", async () => {
    // Default engine (no injection): mounting alone must create the row —
    // previously nothing seeded until the user changed a setting, leaving
    // every `?? fallback` on screen on fresh installs.
    render(
      <StorageProvider>
        <span>boot</span>
      </StorageProvider>
    );

    const probe = new DexieRepository();
    await waitFor(async () => {
      const settings = await probe.getSettings();
      expect(settings.currencyCode).toBe("INR");
      expect(settings.theme).toBe("frost-light");
    });
    await waitFor(() =>
      expect(useChromeSettingsStore.getState().hydrated).toBe(true)
    );
    expect(useChromeSettingsStore.getState().hapticFeedbackEnabled).toBe(true);
  });

  it("follows settings writes through the lazy live subscription", async () => {
    render(
      <StrictMode>
        <StorageProvider>
          <span>boot</span>
        </StorageProvider>
      </StrictMode>
    );

    await waitFor(() =>
      expect(useChromeSettingsStore.getState().hydrated).toBe(true)
    );

    const repo = new DexieRepository();
    await repo.updateSettings({
      hapticFeedbackEnabled: false,
      privacyShieldEnabled: true,
    });

    await waitFor(
      () => {
        const chrome = useChromeSettingsStore.getState();
        expect(chrome.hapticFeedbackEnabled).toBe(false);
        expect(chrome.privacyShieldEnabled).toBe(true);
      },
      { timeout: 10000 }
    );
  });

  it("ignores a settings read that resolves after unmount", async () => {
    const settings = await new DexieRepository().getSettings();
    let finish!: (value: AppSettingsRecord) => void;
    const pending = new Promise<AppSettingsRecord>((resolve) => { finish = resolve; });
    const getSettings = vi.fn(() => pending);
    const repository = { getSettings } as unknown as IExpenseRepository;
    const { unmount } = render(<StorageProvider repository={repository}><span>boot</span></StorageProvider>);
    await waitFor(() => expect(getSettings).toHaveBeenCalled());
    unmount();
    useChromeSettingsStore.getState().hydrate({ hapticFeedbackEnabled: false, audioTickEnabled: true, privacyShieldEnabled: true });
    await act(async () => { finish(settings); });
    const chrome = useChromeSettingsStore.getState();
    expect(chrome.hapticFeedbackEnabled).toBe(false);
    expect(chrome.audioTickEnabled).toBe(true);
    expect(chrome.privacyShieldEnabled).toBe(true);
  });
});
