"use client";

import { useCallback, useMemo } from "react";
import { useLiveSettings } from "@/services/storage/live";

/**
 * Three-tier tactile feedback ladder (TECH §13 · I17 · S03-T07).
 *
 *   Tier 1  navigator.vibrate patterns — Android Chromium ONLY. The
 *           capability is FEATURE-DETECTED at call time and silently
 *           no-ops elsewhere (iOS Safari has no vibrate at all); code paths
 *           must never assume it fired.
 *   Tier 2  Spring press states — rendered by motion primitives in every
 *           interactive component (always present, all platforms).
 *   Tier 3  Optional audio tick — arrives with Sprint 06's settings
 *           surface; deliberately ABSENT this sprint (default-OFF proven by
 *           construction: there is no audio code path at all yet).
 *
 * Master switch: `hapticFeedbackEnabled` (PRD FR-SET-05) gates every tier
 * simultaneously. Before settings hydrate the default (ON) applies.
 */

const PATTERN_TAP_MS = 8;
const PATTERN_COMMIT_MS = 16;
const PATTERN_ERROR_MS = [10, 30] as const;

export type VibrationPattern = number | number[];

function supportsVibration(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

export interface HapticFeedback {
  /** Light keypad/chip tick — pattern 8 ms. */
  tap: () => void;
  /** Successful save/bill-paid confirmation — pattern 16 ms. */
  commit: () => void;
  /** Rejected/invalid action — pattern [10,30]. */
  error: () => void;
  /** True when Tier 1 can actually fire on this device. */
  vibrationSupported: boolean;
  /** Resolved master toggle (settings default ON pre-hydration). */
  enabled: boolean;
}

export function useHapticFeedback(): HapticFeedback {
  const settings = useLiveSettings();
  // Settings default ON (PRD FR-SET defaults); undefined ⇒ enabled.
  const enabled = settings?.hapticFeedbackEnabled ?? true;
  const vibrationSupported = useMemo(supportsVibration, []);

  const fire = useCallback(
    (pattern: VibrationPattern) => {
      if (!enabled || !vibrationSupported) return;
      navigator.vibrate(pattern);
    },
    [enabled, vibrationSupported]
  );

  return {
    tap: () => fire(PATTERN_TAP_MS),
    commit: () => fire(PATTERN_COMMIT_MS),
    error: () => fire(PATTERN_ERROR_MS as unknown as number[]),
    vibrationSupported,
    enabled,
  };
}
