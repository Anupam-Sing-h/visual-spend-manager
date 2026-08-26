import type { LucideIcon } from "lucide-react";
import {
  Bus,
  Car,
  Coffee,
  CreditCard,
  Film,
  Gamepad2,
  Gift,
  Heart,
  HeartPulse,
  Home,
  PiggyBank,
  Plane,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Tags,
  Utensils,
  Wifi,
  Zap,
} from "lucide-react";

/**
 * Curated category-icon registry — the UNION of the Sprint-03 (badge/leaf
 * consumers) and Sprint-04 (manager/editor grid) vocabularies. A fixed
 * lucide subset — uniform 1.5px stroke, no saturated novelty — is the
 * entire selectable universe for the icon grid; free-form strings from
 * older snapshots resolve to a neutral fallback so nothing crashes.
 *
 * Static named imports keep lucide-react fully tree-shaken — a dynamic
 * `icons[name]` lookup would drag the entire icon set into every consuming
 * route (I21/I22 budget discipline).
 */
export const CATEGORY_ICONS = {
  // Sprint-04 editor grid order (canonical curated sequence)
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
  // Sprint-03 badge vocabulary (aliases + extras)
  cart: ShoppingCart,
  bag: ShoppingBag,
  bus: Bus,
  wifi: Wifi,
  zap: Zap,
  heart: Heart,
  gamepad: Gamepad2,
  card: CreditCard,
  sparkles: Sparkles,
} as const satisfies Record<string, LucideIcon>;

export type CategoryIconId = keyof typeof CATEGORY_ICONS;

/** Stable insertion order = grid order in the edit drawer. */
export const CATEGORY_ICON_IDS = Object.keys(CATEGORY_ICONS) as CategoryIconId[];

/** Wide lookup surface for arbitrary-string indexing (Sprint-03 consumers). */
const ICON_LOOKUP: Record<string, LucideIcon> = CATEGORY_ICONS;

export function isCuratedIconId(value: string): value is CategoryIconId {
  return Object.hasOwn(CATEGORY_ICONS, value);
}

/** Sprint-04 API: typed curated id → icon, neutral `Tags` fallback. */
export function resolveCategoryIcon(icon: string): LucideIcon {
  return isCuratedIconId(icon) ? CATEGORY_ICONS[icon] : Tags;
}

/** Sprint-03 API: arbitrary/legacy icon name → icon, neutral `Tag` fallback. */
export function categoryIcon(name: string | undefined): LucideIcon {
  return (name !== undefined && ICON_LOOKUP[name]) || Tag;
}
