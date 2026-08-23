import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import type { AppSettingsRecord } from "@/types/models";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import {
  StorageProvider,
  useRepository,
} from "./StorageProvider";

function SeamProbe() {
  const repo = useRepository();
  const [currency, setCurrency] = useState("unset");

  return (
    <div>
      <span data-seam-currency>{currency}</span>
      <button
        type="button"
        onClick={() => {
          repo.getSettings().then((s) => setCurrency(s.currencyCode));
        }}
      >
        read
      </button>
    </div>
  );
}

/**
 * T06 verification #2: swapping StubRepository for a different
 * IExpenseRepository implementation requires ZERO component changes — the
 * consumer above is identical in both renders.
 */
describe("storage seam (S01-T06)", () => {
  it("defaults to the stub engine and serves settings through the interface", async () => {
    const user = userEvent.setup();
    render(
      <StorageProvider>
        <SeamProbe />
      </StorageProvider>
    );

    await user.click(screen.getByRole("button", { name: "read" }));
    await waitFor(() =>
      expect(screen.getByText("USD")).toBeInTheDocument()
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
});
