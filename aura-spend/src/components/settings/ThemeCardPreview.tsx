"use client";

import type { AccentColor, ThemeMode } from "@/types/models";
import { Check } from "lucide-react";
import { THEME_SWATCHES } from "@/lib/theme-swatches";

interface ThemeCardPreviewProps {
  themeId: ThemeMode;
  name: string;
  description: string;
  /** Currently chosen accent — previews show it exactly as it will render. */
  accent: AccentColor;
  isSelected: boolean;
  /** Small "New" tag for the v2 palettes. */
  badge?: string;
  onSelect: (themeId: ThemeMode) => void;
}

/**
 * Mini calendar rendering of a palette (P0-08). Every colour comes from
 * THEME_SWATCHES, which the contrast test cross-checks against the real
 * globals.css tokens — so the card is a truthful picture of the theme.
 * Cells cycle the four heat bands; cell 3 is "today" (accent ring).
 */
const HEAT_PATTERN = [0, 1, -1, 2, 0, 3, 1, -1, 0, 2, 1, -1, 0, 1] as const;

export function ThemeCardPreview({
  themeId,
  name,
  description,
  accent,
  isSelected,
  badge,
  onSelect,
}: ThemeCardPreviewProps) {
  const swatch = THEME_SWATCHES[themeId];
  const accentFill = swatch.accent[accent].fill;

  return (
    <button
      type="button"
      data-testid={`theme-card-${themeId}`}
      data-selected={isSelected ? "true" : undefined}
      aria-pressed={isSelected}
      onClick={() => onSelect(themeId)}
      className={`group relative flex flex-col text-left transition-all duration-200 focus-visible:ring-2 focus-visible:ring-accent rounded-2xl p-3 border ${
        isSelected
          ? "border-accent ring-2 ring-accent/30 bg-card"
          : "border-hairline bg-card/60 hover:bg-card hover:border-hairline"
      }`}
    >
      {/* Live mini UI swatch */}
      <div
        data-testid={`theme-preview-${themeId}`}
        data-preview-canvas={swatch.canvas}
        className="relative w-full aspect-[1/1.2] rounded-xl overflow-hidden p-2.5 flex flex-col gap-1.5 shadow-sm transition-transform duration-150 group-active:scale-(--press-scale)"
        style={{
          backgroundColor: swatch.canvas,
          border: `1px solid ${swatch.hairline}`,
        }}
      >
        {/* Mini header: accent pill + secondary-ink label */}
        <div
          className="w-full h-5 rounded-md flex items-center justify-between px-2"
          style={{ backgroundColor: swatch.card, border: `0.5px solid ${swatch.hairline}` }}
        >
          <div className="w-10 h-1.5 rounded-full" style={{ backgroundColor: accentFill }} />
          <div className="w-6 h-1 rounded-full" style={{ backgroundColor: swatch.textSecondary }} />
        </div>

        {/* Month card with weekday row + heat cells */}
        <div
          className="flex flex-1 flex-col gap-1 rounded-md p-1.5"
          style={{ backgroundColor: swatch.card }}
        >
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 7 }).map((_, i) => (
              <div
                key={i}
                className="h-1 rounded-full"
                style={{ backgroundColor: swatch.textSecondary, opacity: 0.6 }}
              />
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {HEAT_PATTERN.map((band: number, i) => {
              const isToday = i === 3;
              const heatBg = band < 0 ? undefined : swatch.heat[band];
              return (
                <div
                  key={i}
                  className="aspect-square rounded-sm"
                  style={{
                    backgroundColor: heatBg ?? "transparent",
                    boxShadow: isToday ? `0 0 0 1px ${accentFill}` : undefined,
                  }}
                />
              );
            })}
          </div>
          <div className="mt-auto h-1.5 w-2/3 rounded-full" style={{ backgroundColor: swatch.textPrimary, opacity: 0.85 }} />
        </div>

        {badge ? (
          <span
            className="absolute left-2 bottom-2 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide"
            style={{ backgroundColor: accentFill, color: swatch.accent[accent].on }}
          >
            {badge}
          </span>
        ) : null}

        {/* Selection checkmark badge */}
        {isSelected ? (
          <div
            data-testid={`theme-check-${themeId}`}
            className="absolute bottom-2 right-2 w-5 h-5 rounded-full bg-accent text-on-accent flex items-center justify-center shadow-md animate-in fade-in zoom-in-75 duration-150"
          >
            <Check size={12} strokeWidth={3} />
          </div>
        ) : null}
      </div>

      {/* Label and description */}
      <div className="mt-2.5 px-0.5">
        <span className="block text-body font-semibold text-text-primary">
          {name}
        </span>
        <span className="block text-[11px] text-text-secondary line-clamp-2">
          {description}
        </span>
      </div>
    </button>
  );
}
