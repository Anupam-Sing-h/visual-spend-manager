/**
 * Curated six-hue category palette (UI_DESIGN_SPEC §3.1 — the canonical set:
 * Muted Orange, Green, Blue, Purple, Teal, Gray). Rendered as pale circular
 * badges (15% tint) with the full-strength hue on the 1.5px icon stroke.
 * The edit drawer offers EXACTLY these six — no free-form color input.
 */
export interface CuratedColor {
  id: string;
  hex: string;
}

export const CATEGORY_PALETTE: readonly CuratedColor[] = [
  { id: "orange", hex: "#FF9500" },
  { id: "green", hex: "#34C759" },
  { id: "blue", hex: "#007AFF" },
  { id: "purple", hex: "#AF52DE" },
  { id: "teal", hex: "#30B0C7" },
  { id: "gray", hex: "#8E8E93" },
] as const;

export const CATEGORY_PALETTE_HEXES: readonly string[] = CATEGORY_PALETTE.map(
  (c) => c.hex
);

export function isCuratedColorHex(hex: string): boolean {
  return CATEGORY_PALETTE_HEXES.includes(hex.toUpperCase());
}
