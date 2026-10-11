"use client";

import { usePathname, useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { PRESS_SCALE, dur, spring } from "@/lib/motion";
import { isCalendarContext } from "@/lib/navigation";
import { useAppStore } from "@/stores/useAppStore";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { useScrollTuck } from "@/hooks/useScrollTuck";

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
 *
 * P2-04 tuck: every instance tucks away on scroll-down and returns on
 * scroll-up (transform + opacity, `dur.quick`) for consistent chrome
 * behavior on calendar, categories and reports alike; all instances also
 * hide behind any open drawer. Tucked = `aria-hidden` + off the tab order
 * — keyboard and screen-reader users never meet an off-screen CTA.
 * No tuck at all under reduced motion (hook contract). NOTE: the ticket's
 * "+ rotates to × while Quick-Log is open" was deliberately dropped — the
 * open sheet paints above the FAB (same z-50, later DOM), so a rotation
 * would be invisible; hiding is the honest affordance.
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
  // P2-04: scroll tuck (every instance) + hide behind open drawers.
  const tucked = useScrollTuck();
  const drawerOpen = useAppStore((s) => s.activeDrawer !== null);

  const isVisible = visible ?? isCalendarContext(pathname);
  if (!isVisible) return null;

  const hidden = tucked || drawerOpen;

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
      data-testid="fab-wrap"
      aria-hidden={hidden}
      initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
      animate={{ opacity: hidden ? 0 : 1, scale: 1, y: hidden ? 24 : 0 }}
      transition={{ duration: dur.quick }}
      className="fixed right-container-margin z-50"
      style={{
        // Clear the tab bar (≈72pt chrome) plus the device safe area.
        bottom: "calc(env(safe-area-inset-bottom) + 88px)",
        visibility: hidden ? "hidden" : "visible",
      }}
    >
      <motion.button
        type="button"
        aria-label={label}
        data-testid={testId}
        tabIndex={hidden ? -1 : undefined}
        onClick={handlePress}
        whileTap={reduceMotion ? { opacity: 0.9 } : { scale: PRESS_SCALE }}
        transition={reduceMotion ? { duration: dur.press } : spring.press}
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
