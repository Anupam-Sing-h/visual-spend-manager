"use client";

import { forwardRef } from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/cn";
import { PRESS_SCALE, dur, spring } from "@/lib/motion";

type Variant = "glass" | "solid";

interface GlassButtonProps extends HTMLMotionProps<"button"> {
  variant?: Variant;
}

const VARIANT_CLASS: Record<Variant, string> = {
  glass:
    "border border-glass-border bg-glass text-accent specular-top relative",
  solid: "bg-accent text-on-accent",
};

/**
 * Tactile button primitive (TECH §13): spring press (scale ~0.97) on all
 * platforms; suppressed under prefers-reduced-motion (I17), which leaves a
 * plain opacity press so feedback never disappears entirely.
 * Touch target ≥ 44×44pt (PRD §8.4).
 */
export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(
  function GlassButton(
    { variant = "glass", className, type = "button", children, ...rest },
    ref
  ) {
    const reduceMotion = useReducedMotion();

    return (
      <motion.button
        ref={ref}
        type={type}
        whileTap={reduceMotion ? { opacity: 0.9 } : { scale: PRESS_SCALE }}
        transition={reduceMotion ? { duration: dur.press } : spring.press}
        className={cn(
          "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-body font-medium select-none disabled:opacity-50 disabled:pointer-events-none",
          VARIANT_CLASS[variant],
          className
        )}
        {...rest}
      >
        {children}
      </motion.button>
    );
  }
);
