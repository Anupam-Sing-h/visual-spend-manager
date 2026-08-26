"use client";

import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { isCalendarContext } from "@/lib/navigation";
import { useAppStore } from "@/stores/useAppStore";

/**
 * Liquid Glass FAB (screens 1–3 behavior): visible only on Calendar-context
 * routes, springs on press, anchored above the tab bar clear of the safe
 * area. 56×56pt hit area (PRD screen 1); GPU-isolated (I19); press spring
 * suppressed under prefers-reduced-motion (I17).
 *
 * Tap opens Quick-Log prefilled with the selected date — the FAB is the
 * entry point of the 2-Tap fast path (I15).
 */
export function FloatingActionButton() {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const openQuickLog = useAppStore((s) => s.openQuickLog);

  if (!isCalendarContext(pathname)) return null;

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
        aria-label="Add expense"
        data-testid="fab"
        onClick={() => openQuickLog()}
        whileTap={reduceMotion ? { opacity: 0.9 } : { scale: 0.97 }}
        transition={
          reduceMotion
            ? { duration: 0.05 }
            : { type: "spring", stiffness: 500, damping: 28 }
        }
        className="specular-top relative flex h-14 w-14 items-center justify-center rounded-full text-white"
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
        <Plus size={26} strokeWidth={1.75} aria-hidden="true" />
      </motion.button>
    </motion.div>
  );
}
