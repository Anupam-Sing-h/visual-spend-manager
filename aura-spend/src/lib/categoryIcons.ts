import type { LucideIcon } from "lucide-react";
import {
  Car,
  Coffee,
  Film,
  Gift,
  HeartPulse,
  Home,
  PiggyBank,
  Plane,
  ShoppingBag,
  ShoppingCart,
  Tags,
  Utensils,
} from "lucide-react";

/**
 * Curated category icon registry (PRD FR-CAT-01 · Screen 9 stitch context).
 * A fixed lucide subset — uniform 1.5px stroke, no saturated novelty — is
 * the entire selectable universe for the icon grid; free-form strings from
 * older snapshots resolve to the neutral `Tags` fallback so nothing crashes.
 */
export const CATEGORY_ICONS = {
  utensils: Utensils,
  coffee: Coffee,
  "shopping-cart": ShoppingCart,
  "shopping-bag": ShoppingBag,
  car: Car,
  home: Home,
  plane: Plane,
  film: Film,
  "heart-pulse": HeartPulse,
  "piggy-bank": PiggyBank,
  gift: Gift,
  tag: Tags,
} as const satisfies Record<string, LucideIcon>;

export type CategoryIconId = keyof typeof CATEGORY_ICONS;

/** Stable insertion order = grid order in the edit drawer. */
export const CATEGORY_ICON_IDS = Object.keys(CATEGORY_ICONS) as CategoryIconId[];

export function isCuratedIconId(value: string): value is CategoryIconId {
  return Object.hasOwn(CATEGORY_ICONS, value);
}

export function resolveCategoryIcon(icon: string): LucideIcon {
  return isCuratedIconId(icon) ? CATEGORY_ICONS[icon] : Tags;
}
