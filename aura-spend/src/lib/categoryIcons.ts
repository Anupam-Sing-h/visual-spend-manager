import {
  Bus,
  Car,
  Coffee,
  CreditCard,
  Gamepad2,
  Gift,
  Heart,
  Home,
  Plane,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Utensils,
  Wifi,
  Zap,
  type LucideIcon,
} from "lucide-react";

/**
 * Curated category-icon registry (PRD screen 9 ships a curated icon grid).
 *
 * A static map of named imports keeps lucide-react fully tree-shaken — a
 * dynamic `icons[name]` lookup would drag the entire icon set into every
 * consuming route (I21/I22 budget discipline). Sprint 04's editor constrains
 * creation to these names; unknown/legacy ids fall back to a neutral Tag.
 */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  utensils: Utensils,
  coffee: Coffee,
  cart: ShoppingCart,
  bag: ShoppingBag,
  bus: Bus,
  car: Car,
  home: Home,
  wifi: Wifi,
  zap: Zap,
  heart: Heart,
  gift: Gift,
  plane: Plane,
  gamepad: Gamepad2,
  card: CreditCard,
  sparkles: Sparkles,
};

export function categoryIcon(name: string | undefined): LucideIcon {
  return (name !== undefined && CATEGORY_ICONS[name]) || Tag;
}
