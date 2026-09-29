import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import type { AppSettingsRecord } from "@/types/models";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import {
  StorageProvider,
  useRepository,
} from "./StorageProvider";

beforeEach(async () => {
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
  });
});
