"use client";

import type { ThemeMode } from "@/types/models";
import { Check } from "lucide-react";

interface ThemeCardPreviewProps {
  themeId: ThemeMode;
  name: string;
  description: string;
  isSelected: boolean;
  onSelect: (themeId: ThemeMode) => void;
}

// Token palette mappings specifically for the live mini UI representation
const THEME_PALETTES: Record<
  ThemeMode,
  {
    bgCanvas: string;
    cardBg: string;
    textPrimary: string;
    border: string;
    chipBg: string;
    dayBg: string;
    activeDayBg: string;
  }
> = {
  "aurora-sage": {
    bgCanvas: "#f2f5f3",
    cardBg: "#ffffff",
    textPrimary: "#1b251f",
    border: "#dce3de",
    chipBg: "#2d6a4f",
    dayBg: "#e8edea",
    activeDayBg: "rgba(45, 106, 79, 0.35)",
  },
  "twilight-slate": {
    bgCanvas: "#0f172a",
    cardBg: "#1e293b",
    textPrimary: "#f8fafc",
    border: "#334155",
    chipBg: "#38bdf8",
    dayBg: "#334155",
    activeDayBg: "rgba(56, 189, 248, 0.4)",
  },
  "frost-light": {
    bgCanvas: "#f8fafc",
    cardBg: "#ffffff",
    textPrimary: "#0f172a",
    border: "#e2e8f0",
    chipBg: "#0284c7",
    dayBg: "#f1f5f9",
    activeDayBg: "rgba(2, 132, 199, 0.3)",
  },
  "oled-black": {
    bgCanvas: "#000000",
    cardBg: "#121212",
    textPrimary: "#ffffff",
    border: "#27272a",
    chipBg: "#ffffff",
    dayBg: "#18181b",
    activeDayBg: "rgba(255, 255, 255, 0.4)",
  },
};

export function ThemeCardPreview({
  themeId,
  name,
  description,
  isSelected,
  onSelect,
}: ThemeCardPreviewProps) {
  const palette = THEME_PALETTES[themeId];

  return (
    <button
      type="button"
      data-testid={`theme-card-${themeId}`}
      data-selected={isSelected ? "true" : undefined}
      onClick={() => onSelect(themeId)}
      className={`group relative flex flex-col text-left transition-all duration-200 focus-visible:ring-2 focus-visible:ring-accent rounded-2xl p-3 border ${
        isSelected
          ? "border-accent ring-2 ring-accent/30 bg-card"
          : "border-hairline bg-card/60 hover:bg-card hover:border-hairline"
      }`}
    >
      {/* Live mini UI swatch */}
      <div
        className="relative w-full aspect-[1/1.2] rounded-xl overflow-hidden p-2.5 flex flex-col gap-1.5 shadow-sm transition-transform duration-150 group-active:scale-98"
        style={{
          backgroundColor: palette.bgCanvas,
          borderColor: palette.border,
          borderWidth: "1px",
        }}
      >
        {/* Mini header bar */}
        <div
          className="w-full h-5 rounded-md flex items-center justify-between px-2"
          style={{ backgroundColor: palette.cardBg, borderColor: palette.border, borderWidth: "0.5px" }}
        >
          <div className="w-10 h-1.5 rounded-full" style={{ backgroundColor: palette.chipBg }} />
          <div className="w-3 h-3 rounded-full opacity-60" style={{ backgroundColor: palette.textPrimary }} />
        </div>

        {/* 7-column weekday indicators */}
        <div className="grid grid-cols-7 gap-1 mt-0.5">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-1 rounded-full opacity-30"
              style={{ backgroundColor: palette.textPrimary }}
            />
          ))}
        </div>

        {/* Calendar days grid */}
        <div className="grid grid-cols-7 gap-1 mt-0.5">
          {Array.from({ length: 14 }).map((_, i) => {
            const isActive = i === 3;
            return (
              <div
                key={i}
                className="aspect-square rounded-sm flex items-center justify-center text-[7px]"
                style={{
                  backgroundColor: isActive ? palette.activeDayBg : palette.dayBg,
                  border: isActive ? `1px solid ${palette.chipBg}` : "none",
                }}
              />
            );
          })}
        </div>

        {/* Selection checkmark badge */}
        {isSelected ? (
          <div
            data-testid={`theme-check-${themeId}`}
            className="absolute bottom-2 right-2 w-5 h-5 rounded-full bg-accent text-white flex items-center justify-center shadow-md animate-in fade-in zoom-in-75 duration-150"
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
        <span className="block text-[11px] text-text-secondary line-clamp-1">
          {description}
        </span>
      </div>
    </button>
  );
}
