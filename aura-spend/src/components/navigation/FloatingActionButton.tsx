"use client";

import { usePathname, useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { isCalendarContext } from "@/lib/navigation";
import { useAppStore } from "@/stores/useAppStore";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";

export interface FloatingActionButtonProps {
  /** Icon rendered inside the button — defaults to Plus (quick-log). */
  icon?: React.ReactNode;
  /** Accessible name — defaults to "Add expense". */
  label?: string;
  /** Test id — defaults to "fab". Page FABs use their own ids. */
  testId?: string;
  /** When set, press navigates here instead of running onPress/quick-log. */
  href?: string;
  /** Custom press action — defaults to opening Quick-Log. */
  onPress?: () => void;
  /** Visibility override — defaults to calendar-context routes only. */
  visible?: boolean;
}

/**
 * Liquid Glass FAB: springs on press, anchored above the tab bar clear of
 * the safe area. 56×56pt hit area (PRD screen 1); GPU-isolated (I19); press
 * spring suppressed under prefers-reduced-motion (I17).
 *
 * Default instance (no props): visible only on Calendar-context routes and
 * opens Quick-Log on TODAY (P0-03 — the last viewed day is never inherited;
 * day sheets pass their own date) — the entry point of the
 * 2-Tap fast path (I15). Page-owned instances (categories create, reports
 * ledger shortcut) pass explicit icon/label/testId/action/visible.
 */
export function FloatingActionButton({
  icon,
  label = "Add expense",
  testId = "fab",
  href,
  onPress,
  visible,
}: FloatingActionButtonProps = {}) {
  const pathname = usePathname();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const openQuickLog = useAppStore((s) => s.openQuickLog);
  // P0-12: light tick on every FAB press (Tier 1, no-op where unsupported).
  const haptics = useHapticFeedback();

  const isVisible = visible ?? isCalendarContext(pathname);
  if (!isVisible) return null;

  const handlePress = () => {
    haptics.tap();
    if (href !== undefined) {
      router.push(href);
      return;
    }
    if (onPress !== undefined) {
      onPress();
      return;
    }
    openQuickLog();
  };

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="fixed right-container-margin z-50"
      style={{
        // Clear the tab bar (≈72pt chrome) plus the device safe area.
        bottom: "calc(env(safe-area-inset-bottom) + 88px)",
      }}
    >
      <motion.button
        type="button"
        aria-label={label}
        data-testid={testId}
        onClick={handlePress}
        whileTap={reduceMotion ? { opacity: 0.9 } : { scale: 0.97 }}
        transition={
          reduceMotion
            ? { duration: 0.05 }
            : { type: "spring", stiffness: 500, damping: 28 }
        }
        className="specular-top relative flex h-14 w-14 items-center justify-center rounded-full text-on-accent"
        style={{
          // Translucent accent glass with lensed rim (UI_DESIGN_SPEC screen 1).
          backgroundColor:
            "color-mix(in oklab, var(--accent-primary) 82%, transparent)",
          WebkitBackdropFilter:
            "blur(var(--glass-blur)) saturate(var(--glass-saturation))",
          backdropFilter:
            "blur(var(--glass-blur)) saturate(var(--glass-saturation))",
          border: "0.5px solid rgba(255, 255, 255, 0.4)",
          boxShadow: "0 8px 32px rgba(0, 0, 0, 0.22)",
          // I19 — GPU layer isolation.
          transform: "translateZ(0)",
          contain: "paint",
        }}
      >
        {icon ?? <Plus size={26} strokeWidth={1.75} aria-hidden="true" />}
      </motion.button>
    </motion.div>
  );
}
