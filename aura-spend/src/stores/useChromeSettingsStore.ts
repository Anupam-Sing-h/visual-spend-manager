import { create } from "zustand";

/**
 * Chrome-settings snapshot (haptics, audio tick, privacy shield).
 *
 * Always-mounted root/shell components must not import `live.ts`: that module
 * statically imports the Dexie engine and would put it in every route's
 * initial JS graph. `StorageProvider` fills this store after mount from the
 * lazily-created repository, then keeps it current through a dynamically
 * imported live-query subscription.
 *
 * Defaults mirror the pre-hydration fallbacks used by the hooks: haptics ON,
 * audio tick OFF, privacy shield OFF.
 */
export interface ChromeSettingsSnapshot {
  hapticFeedbackEnabled: boolean;
  audioTickEnabled?: boolean;
  privacyShieldEnabled: boolean;
}

interface ChromeSettingsState extends ChromeSettingsSnapshot {
  hydrated: boolean;
  hydrate: (settings: ChromeSettingsSnapshot) => void;
  reset: () => void;
  setHapticFeedbackEnabled: (enabled: boolean) => void;
  setAudioTickEnabled: (enabled: boolean) => void;
  setPrivacyShieldEnabled: (enabled: boolean) => void;
}

const DEFAULTS = {
  hydrated: false,
  hapticFeedbackEnabled: true,
  audioTickEnabled: undefined,
  privacyShieldEnabled: false,
} satisfies Partial<ChromeSettingsState>;

export const useChromeSettingsStore = create<ChromeSettingsState>()((set) => ({
  ...DEFAULTS,
  hydrate: (settings) =>
    set({
      hydrated: true,
      hapticFeedbackEnabled: settings.hapticFeedbackEnabled,
      audioTickEnabled: settings.audioTickEnabled,
      privacyShieldEnabled: settings.privacyShieldEnabled,
    }),
  reset: () => set(DEFAULTS),
  setHapticFeedbackEnabled: (hapticFeedbackEnabled) =>
    set({ hapticFeedbackEnabled }),
  setAudioTickEnabled: (audioTickEnabled) => set({ audioTickEnabled }),
  setPrivacyShieldEnabled: (privacyShieldEnabled) =>
    set({ privacyShieldEnabled }),
}));
