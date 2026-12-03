import { describe, expect, it } from "vitest";
import {
  CATEGORY_ICON_IDS,
  CATEGORY_ICONS,
  type CategoryIconId,
  categoryIcon,
  formatIconLabelFromAria,
  iconAriaLabel,
  isCuratedIconId,
  normalizeCategoryIconId,
  resolveCategoryIcon,
} from "./categoryIcons";

/**
 * Integration review guard: the registry is the documented UNION of the
 * Sprint-03 badge vocabulary and the Sprint-04 editor grid (TECH §23).
 * Legacy aliases must keep resolving — persisted categories reference them.
 */
describe("categoryIcons union registry", () => {
  it("grid list matches the map keys exactly (no drift either way)", () => {
    const mapKeys = new Set(Object.keys(CATEGORY_ICONS));
    const listKeys = new Set<string>(CATEGORY_ICON_IDS);
    for (const key of mapKeys) {
      expect(listKeys.has(key), `map key missing from grid: ${key}`).toBe(true);
    }
    for (const key of listKeys) {
      expect(mapKeys.has(key), `grid id missing from map: ${key}`).toBe(true);
    }
  });

  it("legacy aliases resolve instead of falling back to neutral", () => {
    for (const alias of ["cart", "bag"]) {
      expect(isCuratedIconId(alias)).toBe(false);
      expect(resolveCategoryIcon(alias)).not.toBeNull();
      // Must NOT be the neutral fallback — aliases carry real icons.
      expect(resolveCategoryIcon(alias)).toBe(
        CATEGORY_ICONS[
          (alias === "cart" ? "shopping-cart" : "shopping-bag") as CategoryIconId
        ]
      );
      expect(categoryIcon(alias)).toBe(
        CATEGORY_ICONS[
          (alias === "cart" ? "shopping-cart" : "shopping-bag") as CategoryIconId
        ]
      );
    }
  });

  it("unknown ids fall back to neutral icons without throwing", () => {
    expect(() => resolveCategoryIcon("not-a-real-icon")).not.toThrow();
    expect(() => categoryIcon(undefined)).not.toThrow();
    expect(isCuratedIconId("")).toBe(false);
  });

  it("derives readable icon labels from the existing Icon aria-label source", () => {
    expect(formatIconLabelFromAria(iconAriaLabel("shopping-cart"))).toBe(
      "Shopping cart"
    );
    expect(formatIconLabelFromAria(iconAriaLabel("gamepad"))).toBe("Gamepad");
    expect(formatIconLabelFromAria("")).toBe("");
    expect(formatIconLabelFromAria("Icon   ")).toBe("");
    for (const id of CATEGORY_ICON_IDS) {
      const aria = iconAriaLabel(id);
      expect(aria).toBe(`Icon ${id}`);
      const label = formatIconLabelFromAria(aria);
      expect(label.length).toBeGreaterThan(0);
      expect(label).not.toContain("-");
    }
  });

  it("normalizes legacy aliases and unknown icon ids onto curated grid keys", () => {
    expect(normalizeCategoryIconId("cart")).toBe("shopping-cart");
    expect(normalizeCategoryIconId("bag")).toBe("shopping-bag");
    expect(normalizeCategoryIconId("tags")).toBe("tag");
    expect(normalizeCategoryIconId("book-open")).toBe("book");
    expect(normalizeCategoryIconId("credit-card")).toBe("card");
    expect(normalizeCategoryIconId("unknown-icon")).toBe(CATEGORY_ICON_IDS[0]);
    expect(normalizeCategoryIconId(undefined)).toBe(CATEGORY_ICON_IDS[0]);
  });
});
