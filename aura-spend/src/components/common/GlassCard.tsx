import { forwardRef } from "react";
import { cn } from "@/lib/cn";

type GlassRadius = "card" | "hero" | "sheet";

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Semantic container element. */
  as?: "div" | "section" | "article";
  radius?: GlassRadius;
  /**
   * Nested glass uses `--glass-surface-nested` (e.g., controls inside a
   * sheet). Stacking depth anywhere must stay ≤ 2 backdrop layers (I19).
   */
  nested?: boolean;
}

const RADIUS_CLASS: Record<GlassRadius, string> = {
  card: "rounded-card",
  hero: "rounded-hero",
  sheet: "rounded-sheet rounded-b-none",
};

/**
 * Liquid Glass surface primitive — control layer ONLY (I18).
 * One backdrop-filter layer per card; GPU-isolated via translateZ(0) +
 * contain: paint (I19). Flat content must use solid cards instead.
 */
export const GlassCard = forwardRef<HTMLDivElement, GlassCardProps>(
  function GlassCard(
    { as = "div", radius = "card", nested = false, className, style, ...rest },
    ref
  ) {
    const Tag = as;

    return (
      <Tag
        ref={ref}
        className={cn(
          "specular-top relative overflow-hidden text-text-primary",
          RADIUS_CLASS[radius],
          className
        )}
        style={{
          backgroundColor: nested
            ? "var(--glass-surface-nested)"
            : "var(--glass-surface)",
          WebkitBackdropFilter:
            "blur(var(--glass-blur)) saturate(var(--glass-saturation))",
          backdropFilter:
            "blur(var(--glass-blur)) saturate(var(--glass-saturation))",
          border: "0.5px solid var(--glass-border)",
          // I19 — GPU layer isolation.
          transform: "translateZ(0)",
          contain: "paint",
          ...style,
        }}
        {...rest}
      />
    );
  }
);
