"use client";

import { resolveCategoryIcon } from "@/lib/categoryIcons";

interface CategoryIconBadgeProps {
  icon: string;
  colorHex: string;
  /** Outer diameter in px; icon renders at ~50%. */
  size?: number;
}

/**
 * Pale-tint circular badge with a full-strength 1.5px-stroke lucide glyph
 * (UI_DESIGN_SPEC §3.1 badge anatomy). Purely presentational → aria-hidden;
 * accessible naming is the owning row's responsibility.
 */
export function CategoryIconBadge({
  icon,
  colorHex,
  size = 40,
}: CategoryIconBadgeProps) {
  const Icon = resolveCategoryIcon(icon);
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: `color-mix(in srgb, ${colorHex} 15%, transparent)`,
        color: colorHex,
      }}
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={1.5} />
    </span>
  );
}
