"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { useRepository } from "@/components/providers/StorageProvider";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import {
  useLiveHasExpenseCountAtLeast,
  useLiveSettings,
} from "@/services/storage/live";
import { useAppStore } from "@/stores/useAppStore";
import { useChromeSettingsStore } from "@/stores/useChromeSettingsStore";

/** Number of saved live expenses before prompting to enable the Tier-3 tick. */
export const AUDIO_TICK_PROMPT_THRESHOLD = 10;

const SESSION_SNOOZE_KEY = "auraspend:audio-tick-prompt:not-now";

function readSessionSnooze(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      window.sessionStorage.getItem(SESSION_SNOOZE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

function writeSessionSnooze(): void {
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(SESSION_SNOOZE_KEY, "1");
    }
  } catch {
    // Private browsing or storage limits fall back to component memory.
  }
}

interface AudioTickPromptCardProps {
  todayIso?: string;
  budgetSuggestionMonthActive?: boolean;
}

/**
 * One-time soft prompt for the Tier-3 audio tick (issue #23).
 *
 * Dynamically imported in CalendarHome so live-query / Dexie never enter the
 * Calendar route's initial JS bundle (I21). Renders strictly on Calendar idle
 * (never during onboarding, never inside Quick-Log or while any sheet is
 * open, and never stacked with an active BudgetSuggestionCard).
 */
export function AudioTickPromptCard({
  todayIso,
  budgetSuggestionMonthActive = false,
}: AudioTickPromptCardProps = {}) {
  const getRepository = useRepository();
  const haptics = useHapticFeedback();
  const settings = useLiveSettings();
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const budgetSuggestionBusy = useAppStore((s) => s.budgetSuggestionBusy);
  const budgetSuggestionCheckedKey = useAppStore(
    (s) => s.budgetSuggestionCheckedKey
  );
  const setChromeAudioTick = useChromeSettingsStore(
    (s) => s.setAudioTickEnabled
  );

  const [audioSupported, setAudioSupported] = useState(false);
  const [sessionSnoozed, setSessionSnoozed] = useState(false);
  const [visible, setVisible] = useState(
    () => typeof document === "undefined" || document.visibilityState !== "hidden"
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingRef = useRef(false);

  useEffect(() => {
    setAudioSupported(typeof AudioContext !== "undefined");
    setSessionSnoozed(readSessionSnooze());
  }, []);

  useEffect(() => {
    const update = () =>
      setVisible(
        typeof document === "undefined" || document.visibilityState !== "hidden"
      );
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  const awaitingBudgetObservationCheck =
    budgetSuggestionMonthActive &&
    todayIso !== undefined &&
    settings?.budgetSuggestion?.status === "observing" &&
    budgetSuggestionCheckedKey !==
      `${todayIso}:${settings.budgetSuggestion.startedOn}`;

  const canCheckCount =
    audioSupported &&
    !sessionSnoozed &&
    visible &&
    activeDrawer === null &&
    !budgetSuggestionBusy &&
    !awaitingBudgetObservationCheck &&
    settings !== undefined &&
    settings.currencyConfirmedAt !== undefined &&
    settings.onboardingCompletedAt !== undefined &&
    settings.hapticFeedbackEnabled === true &&
    settings.audioTickEnabled !== true &&
    settings.audioTickPrompt === undefined &&
    settings.budgetSuggestion?.status !== "offered";

  const hasEnoughExpenses = useLiveHasExpenseCountAtLeast(
    canCheckCount ? AUDIO_TICK_PROMPT_THRESHOLD : null
  );

  if (!canCheckCount || hasEnoughExpenses !== true) {
    return null;
  }

  async function handleEnable(): Promise<void> {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setSaving(true);
    setError(null);
    haptics.previewAudioTick();
    const previous = useChromeSettingsStore.getState().audioTickEnabled;
    setChromeAudioTick(true);
    try {
      const repository = await getRepository();
      await repository.updateSettings({
        audioTickEnabled: true,
        audioTickPrompt: {
          status: "enabled",
          decidedAt: new Date().toISOString(),
        },
      });
    } catch {
      setChromeAudioTick(previous ?? false);
      setError("Could not save your sound preference. Try again.");
    } finally {
      pendingRef.current = false;
      setSaving(false);
    }
  }

  function handleNotNow(): void {
    if (pendingRef.current) return;
    writeSessionSnooze();
    setSessionSnoozed(true);
  }

  async function handleNever(): Promise<void> {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const repository = await getRepository();
      await repository.updateSettings({
        audioTickPrompt: {
          status: "never",
          decidedAt: new Date().toISOString(),
        },
      });
    } catch {
      setError("Could not save your preference. Try again.");
    } finally {
      pendingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <section
      data-testid="audio-tick-prompt"
      aria-labelledby="audio-tick-prompt-heading"
      className="rounded-card border border-hairline bg-card p-card-padding"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent"
        >
          <Volume2 size={18} strokeWidth={1.5} />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="audio-tick-prompt-heading"
            className="text-title font-semibold text-text-primary"
          >
            Want a tick sound on taps?
          </h2>
          <p className="mt-1 text-body text-text-secondary">
            Hear a soft click on keypad presses and saves. Short tick on taps ·
            plays even in silent mode.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="audio-tick-prompt-enable"
          disabled={saving}
          onClick={() => void handleEnable()}
          className="min-h-11 rounded-xl bg-accent px-4 text-body font-semibold text-on-accent transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40"
        >
          Enable
        </button>
        <button
          type="button"
          data-testid="audio-tick-prompt-not-now"
          disabled={saving}
          onClick={handleNotNow}
          className="min-h-11 rounded-xl border border-hairline bg-canvas px-4 text-body font-medium text-text-primary transition-colors hover:bg-hairline/50 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40"
        >
          Not now
        </button>
        <button
          type="button"
          data-testid="audio-tick-prompt-never"
          disabled={saving}
          onClick={() => void handleNever()}
          className="min-h-11 rounded-xl px-3 text-body font-medium text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40"
        >
          Never ask again
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-body text-coral">
          {error}
        </p>
      )}
    </section>
  );
}
