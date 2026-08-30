import type { LucideIcon } from "lucide-react";
import {
  Baby,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  Coffee,
  CreditCard,
  Dog,
  Dumbbell,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Music,
  PiggyBank,
  Pill,
  Plane,
  Receipt,
  Shield,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  Tags,
  Utensils,
  Wifi,
  Wrench,
  Zap,
} from "lucide-react";

/**
 * Curated category-icon registry.
 * Static named imports keep lucide-react fully tree-shaken.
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
  bus: Bus,
  wifi: Wifi,
  zap: Zap,
  heart: Heart,
  gamepad: Gamepad2,
  card: CreditCard,
  sparkles: Sparkles,
  book: BookOpen,
  school: GraduationCap,
  fitness: Dumbbell,
  health: Pill,
  tools: Wrench,
  music: Music,
  apparel: Shirt,
  shield: Shield,
  work: Briefcase,
  baby: Baby,
  pet: Dog,
  fuel: Fuel,
  phone: Smartphone,
  receipt: Receipt,
} as const satisfies Record<string, LucideIcon>;

export type CategoryIconId = keyof typeof CATEGORY_ICONS;

/** Stable, deduplicated list of selectable icons for the edit drawer grid. */
export const CATEGORY_ICON_IDS: readonly CategoryIconId[] = [
  "utensils",
  "coffee",
  "shopping-cart",
  "shopping-bag",
  "car",
  "home",
  "plane",
  "film",
  "heart-pulse",
  "piggy-bank",
  "gift",
  "tag",
  "bus",
  "wifi",
  "zap",
  "heart",
  "gamepad",
  "card",
  "sparkles",
  "book",
  "school",
  "fitness",
  "health",
  "tools",
  "music",
  "apparel",
  "shield",
  "work",
  "baby",
  "pet",
  "fuel",
  "phone",
  "receipt",
] as const;

/** Alias mappings for legacy IDs */
const ALIASES: Record<string, LucideIcon> = {
  cart: ShoppingCart,
  bag: ShoppingBag,
  tags: Tags,
  "book-open": BookOpen,
  "credit-card": CreditCard,
};

export function isCuratedIconId(value: string): value is CategoryIconId {
  return Object.hasOwn(CATEGORY_ICONS, value);
}

/** Typed curated id → icon, neutral `Tags` fallback. */
export function resolveCategoryIcon(icon: string): LucideIcon {
  if (isCuratedIconId(icon)) return CATEGORY_ICONS[icon];
  if (icon in ALIASES) return ALIASES[icon]!;
  return Tags;
}

/** Arbitrary/legacy icon name → icon, neutral `Tag` fallback. */
export function categoryIcon(name: string | undefined): LucideIcon {
  if (!name) return Tag;
  if (isCuratedIconId(name)) return CATEGORY_ICONS[name];
  if (name in ALIASES) return ALIASES[name]!;
  return Tag;
}
