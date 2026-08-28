/**
 * Curated category palette (UI_DESIGN_SPEC §3.1 expanded with accessible,
 * high-contrast harmonious hues). Rendered as pale circular badges (15% tint)
 * with the full-strength hue on the 1.5px icon stroke.
 */
export interface CuratedColor {
  id: string;
  hex: string;
}

export const CATEGORY_PALETTE: readonly CuratedColor[] = [
  { id: "orange", hex: "#FF9500" },
  { id: "green", hex: "#34C759" },
  { id: "emerald", hex: "#10B981" },
  { id: "blue", hex: "#007AFF" },
  { id: "sky", hex: "#0EA5E9" },
  { id: "purple", hex: "#AF52DE" },
  { id: "indigo", hex: "#6366F1" },
  { id: "pink", hex: "#EC4899" },
  { id: "coral", hex: "#FF3B30" },
  { id: "teal", hex: "#30B0C7" },
  { id: "lime", hex: "#84CC16" },
  { id: "gray", hex: "#8E8E93" },
] as const;

export const CATEGORY_PALETTE_HEXES: readonly string[] = CATEGORY_PALETTE.map(
  (c) => c.hex.toUpperCase()
);

const LEGACY_HEXES = new Set([
  "#FF9500", "#34C759", "#007AFF", "#AF52DE", "#30B0C7", "#8E8E93",
  "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#06B6D4", "#EC4899", "#6B7280"
]);

export function isCuratedColorHex(hex: string): boolean {
  const norm = hex.toUpperCase();
  return CATEGORY_PALETTE_HEXES.includes(norm) || LEGACY_HEXES.has(norm);
}
