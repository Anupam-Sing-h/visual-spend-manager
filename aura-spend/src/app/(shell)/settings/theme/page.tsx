"use client";

import Link from "next/link";
import { ChevronLeft, Sparkles } from "lucide-react";
import { useTheme, THEMES, ACCENTS } from "@/components/providers/ThemeProvider";
import { ThemeCardPreview } from "@/components/settings/ThemeCardPreview";
import { useLiveSettings } from "@/services/storage/live";
import { useRepository } from "@/components/providers/StorageProvider";
import { useThemeStore } from "@/stores/useThemeStore";
import { isV2Theme } from "@/lib/theme-config";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { THEME_SWATCHES } from "@/lib/theme-swatches";
import type { ThemeMode, AccentColor } from "@/types/models";

const THEME_METADATA: Record<
  ThemeMode,
  { name: string; description: string }
> = {
  "aurora-sage": {
    name: "Aurora Sage",
    description: "Zen Biophilic · Deep sage night with green ink",
  },
  "twilight-slate": {
    name: "Twilight Slate",
    description: "Night Luxury · Deep slate with cyan speculars",
  },
  "frost-light": {
    name: "Frost Light",
    description: "Daylight Editorial · Crisp white & blue airiness",
  },
  "oled-black": {
    name: "OLED Black",
    description: "True Black · Maximum contrast & battery efficiency",
  },
  porcelain: {
    name: "Porcelain",
    description: "Neutral daylight · High-legibility ink & calm heatmap",
  },
  sandstone: {
    name: "Sandstone",
    description: "Warm paper daylight · Soft, easy on the eyes",
  },
  evergreen: {
    name: "Evergreen",
    description: "Forest night · Neutral sage ink, luminous accents",
  },
  midnight: {
    name: "Midnight",
    description: "Navy night · Slate ink, luminous accents",
  },
};

const ACCENT_METADATA: Record<
  AccentColor,
  { name: string; hex: string; bgClass: string }
> = {
  emerald: {
    name: "Emerald",
    hex: "#10b981",
    bgClass: "bg-emerald-500",
  },
  violet: {
    name: "Violet",
    hex: "#8b5cf6",
    bgClass: "bg-violet-500",
  },
  cyan: {
    name: "Cyan",
    hex: "#06b6d4",
    bgClass: "bg-cyan-500",
  },
  amber: {
    name: "Amber",
    hex: "#f59e0b",
    bgClass: "bg-amber-500",
  },
};

export default function ThemeSettingsPage() {
  const getRepository = useRepository();
  const { theme, accent, setTheme, setAccent } = useTheme();
  const liveSettings = useLiveSettings();
  const reduceTransparency = useThemeStore((s) => s.reduceTransparency);
  const setReduceTransparency = useThemeStore((s) => s.setReduceTransparency);

  const isReduceTransparency =
    liveSettings?.reduceTransparency ?? reduceTransparency;

  const handleThemeSelect = async (selectedTheme: ThemeMode) => {
    setTheme(selectedTheme);
    try {
      const repo = await getRepository();
      await repo.updateSettings({ theme: selectedTheme });
    } catch {
      // Degrades silently
    }
  };

  const handleAccentSelect = async (selectedAccent: AccentColor) => {
    setAccent(selectedAccent);
    try {
      const repo = await getRepository();
      await repo.updateSettings({ accentColor: selectedAccent });
    } catch {
      // Degrades silently
    }
  };

  const handleTransparencyToggle = async (enabled: boolean) => {
    setReduceTransparency(enabled);
    try {
      const repo = await getRepository();
      await repo.updateSettings({ reduceTransparency: enabled });
    } catch {
      // Degrades silently
    }
  };

  return (
    <div className="p-container-margin max-w-lg mx-auto pb-content-clearance">
      {/* Top bar */}
      <header className="mb-6 flex items-center justify-between">
        <Link
          href="/settings"
          data-testid="theme-back-button"
          className="flex min-h-11 items-center gap-1 text-accent text-body font-medium hover:opacity-80 transition-opacity"
        >
          <ChevronLeft size={20} strokeWidth={2} />
          Settings
        </Link>
        <h1 className="text-title font-semibold text-text-primary">
          Appearance
        </h1>
        <div className="w-16" /> {/* Balance header */}
      </header>

      <NoticeHost className="mb-6" />

      <div className="space-y-6">
        {/* Theme Palette Section */}
        <section aria-label="Theme Selection" className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-label uppercase tracking-wider text-text-secondary font-semibold">
              App Theme
            </h2>
            <span className="text-[12px] text-text-secondary">
              Instant apply
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3" data-testid="theme-palette-grid">
            {THEMES.map((themeId) => {
              const meta = THEME_METADATA[themeId];
              return (
                <ThemeCardPreview
                  key={themeId}
                  themeId={themeId}
                  name={meta.name}
                  description={meta.description}
                  accent={accent}
                  badge={isV2Theme(themeId) ? "New" : undefined}
                  isSelected={theme === themeId}
                  onSelect={handleThemeSelect}
                />
              );
            })}
          </div>
        </section>

        {/* Accent Color Section */}
        <section aria-label="Accent Color" className="space-y-3">
          <div className="px-1">
            <h2 className="text-label uppercase tracking-wider text-text-secondary font-semibold">
              Accent Color
            </h2>
          </div>

          <div
            className="rounded-hero border border-hairline bg-card p-4 flex items-center justify-around gap-2"
            data-testid="accent-color-selector"
          >
            {ACCENTS.map((accentId) => {
              const meta = ACCENT_METADATA[accentId];
              const isSelected = accent === accentId;
              return (
                <button
                  key={accentId}
                  type="button"
                  data-testid={`accent-pill-${accentId}`}
                  data-selected={isSelected ? "true" : undefined}
                  onClick={() => handleAccentSelect(accentId)}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-xl transition-all ${
                    isSelected ? "ring-2 ring-accent/50 bg-canvas/60" : "hover:bg-canvas/30"
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-transform ${
                      isSelected ? "scale-110 shadow-md ring-2 ring-white" : ""
                    }`}
                    style={{ backgroundColor: THEME_SWATCHES[theme].accent[accentId].fill }}
                  >
                    {isSelected ? (
                      <Sparkles size={14} style={{ color: THEME_SWATCHES[theme].accent[accentId].on }} />
                    ) : null}
                  </div>
                  <span className="text-[11px] font-medium text-text-primary">
                    {meta.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Display Preferences */}
        <section aria-label="Display Preferences" className="space-y-3">
          <div className="px-1">
            <h2 className="text-label uppercase tracking-wider text-text-secondary font-semibold">
              Preferences
            </h2>
          </div>

          <div className="rounded-hero border border-hairline bg-card divide-y divide-hairline overflow-hidden">
            {/* Reduce Transparency Toggle */}
            <label className="flex items-center justify-between p-4 cursor-pointer">
              <div className="pr-4">
                <span
                  id="theme-reduce-transparency-label"
                  className="block text-body font-medium text-text-primary"
                >
                  Reduce Transparency
                </span>
                <span className="block text-[12px] text-text-secondary mt-0.5" id="theme-reduce-transparency-desc">
                  Replace glass materials with solid surfaces for higher contrast
                </span>
              </div>
              <span className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  data-testid="reduce-transparency-toggle"
                  aria-labelledby="theme-reduce-transparency-label"
                  aria-describedby="theme-reduce-transparency-desc"
                  checked={isReduceTransparency}
                  onChange={(e) => handleTransparencyToggle(e.target.checked)}
                  className="sr-only peer"
                />
                <span className="block w-11 h-6 bg-hairline peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent" />
              </span>
            </label>
          </div>
        </section>
      </div>
    </div>
  );
}
