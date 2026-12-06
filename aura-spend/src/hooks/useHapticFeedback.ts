"use client";

import { useCallback, useMemo } from "react";
import { useChromeSettingsStore } from "@/stores/useChromeSettingsStore";

/**
 * Three-tier tactile feedback ladder (TECH §13 · I17 · S03-T07).
 *
 *   Tier 1  navigator.vibrate patterns — Android Chromium ONLY. The
 *           capability is FEATURE-DETECTED at call time and silently
 *           no-ops elsewhere (iOS Safari has no vibrate at all); code paths
 *           must never assume it fired.
 *   Tier 2  Spring press states — rendered by motion primitives in every
 *           interactive component (always present, all platforms).
 *   Tier 3  Optional audio tick (P2-10) — a ≤30ms WebAudio sine blip on the
 *           same trigger points as Tier 1, gated by the `audioTickEnabled`
 *           setting (default OFF) AND the master switch. This is the only
 *           tactile channel iOS gets (no vibrate API there at all).
 *
 * Master switch: `hapticFeedbackEnabled` (PRD FR-SET-05) gates every tier
 * simultaneously. Before settings hydrate the default (ON) applies, while
 * the audio tick stays OFF until explicitly enabled (`?? false`).
 */

// Silent-switch honesty (P2-10, owner order): WebAudio CANNOT read the iOS
// silent switch, so "respects silent-switch etiquette" is unshippable as
// worded — this tick plays even in silent mode. The Settings label says so
// outright; never promise mute-switch deference in copy or docs.

const PATTERN_TAP_MS = 8;
const PATTERN_COMMIT_MS = 16;
const PATTERN_ERROR_MS = [10, 30] as const;

/** Tier-3 blip voices (Hz) — tap neutral, commit lifted, error low. */
const TICK_HZ_TAP = 660;
const TICK_HZ_COMMIT = 880;
const TICK_HZ_ERROR = 220;
/** Envelope length in seconds — the ≤30ms TECH_STACK §13 budget. */
const TICK_SECONDS = 0.025;

export type VibrationPattern = number | number[];

function supportsVibration(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

function supportsAudioTick(): boolean {
  return typeof AudioContext !== "undefined";
}

/**
 * Lazy Tier-3 singleton (I17): created on the first enabled trigger — i.e.
 * inside a user gesture — so iOS Safari's suspended-until-gesture autoplay
 * policy is satisfied by construction. Never created at import, never
 * assumed running: a suspended or missing context is a silent no-op.
 */
let sharedAudioContext: AudioContext | null = null;

function ensureAudioContext(): AudioContext | null {
  if (!supportsAudioTick()) return null;
  if (sharedAudioContext === null) {
    sharedAudioContext = new AudioContext();
  }
  return sharedAudioContext;
}

function scheduleTone(context: AudioContext, hertz: number): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = hertz;
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.2, context.currentTime + 0.005);
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    context.currentTime + TICK_SECONDS
  );
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + TICK_SECONDS + 0.01);
}

function playTick(hertz: number): void {
  try {
    const context = ensureAudioContext();
    if (!context) return;
    if (context.state === "suspended") {
      void context.resume();
      return;
    }
    scheduleTone(context, hertz);
  } catch {
    // Audio is best-effort feedback, never load-bearing (I17).
  }
}

/**
 * Plays a single confirmation tick directly inside an Enable user gesture,
 * bypassing pre-update `audioOn` hook closures and resuming a suspended
 * AudioContext before scheduling the tone.
 */
function playPreviewTick(): void {
  try {
    const context = ensureAudioContext();
    if (!context) return;
    if (context.state === "suspended") {
      void Promise.resolve(context.resume())
        .then(() => {
          if (context.state !== "closed") {
            scheduleTone(context, TICK_HZ_COMMIT);
          }
        })
        .catch(() => undefined);
      return;
    }
    scheduleTone(context, TICK_HZ_COMMIT);
  } catch {
    // Audio is best-effort feedback, never load-bearing (I17).
  }
}

export interface HapticFeedback {
  /** Light keypad/chip tick — pattern 8 ms. */
  tap: () => void;
  /** Successful save/bill-paid confirmation — pattern 16 ms. */
  commit: () => void;
  /** Rejected/invalid action — pattern [10,30]. */
  error: () => void;
  /** Direct user-gesture preview tick when enabling Tier-3 audio. */
  previewAudioTick: () => void;
  /** True when Tier 1 can actually fire on this device. */
  vibrationSupported: boolean;
  /** Resolved master toggle (settings default ON pre-hydration). */
  enabled: boolean;
}

export function useHapticFeedback(): HapticFeedback {
  // Snapshot is hydrated post-mount by StorageProvider without importing the
  // Dexie seam here (issue #5: the shell FAB is always in the initial graph).
  const hapticFeedbackEnabled = useChromeSettingsStore(
    (s) => s.hapticFeedbackEnabled
  );
  const audioTickEnabled = useChromeSettingsStore((s) => s.audioTickEnabled);
  // Settings default ON (PRD FR-SET defaults); undefined ⇒ enabled.
  const enabled = hapticFeedbackEnabled;
  // Tier 3 stays OFF until explicitly enabled; legacy rows without the key
  // resolve to false here (no migration needed for an opt-in).
  const audioOn = enabled && (audioTickEnabled ?? false);
  const vibrationSupported = useMemo(supportsVibration, []);

  const fire = useCallback(
    (pattern: VibrationPattern, hertz: number) => {
      if (!enabled) return;
      if (vibrationSupported) navigator.vibrate(pattern);
      // The tick is vibration-independent by design: it is iOS's only
      // tactile channel, where vibrationSupported is always false.
      if (audioOn) playTick(hertz);
    },
    [enabled, vibrationSupported, audioOn]
  );

  const previewAudioTick = useCallback(() => {
    if (!enabled) return;
    playPreviewTick();
  }, [enabled]);

  return {
    tap: () => fire(PATTERN_TAP_MS, TICK_HZ_TAP),
    commit: () => fire(PATTERN_COMMIT_MS, TICK_HZ_COMMIT),
    error: () => fire(PATTERN_ERROR_MS as unknown as number[], TICK_HZ_ERROR),
    previewAudioTick,
    vibrationSupported,
    enabled,
  };
}
