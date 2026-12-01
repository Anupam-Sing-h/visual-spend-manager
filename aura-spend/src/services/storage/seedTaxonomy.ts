import type {
  IExpenseRepository,
  StarterCategoryNode,
} from "./IExpenseRepository";

/**
 * Starter taxonomy (P1-08a): a minimal, neutral set so Quick-Log works on a
 * fresh install — onboarding step 3 can pick instead of demanding creation.
 * Colours come from the curated palette, icons from the curated grid.
 */
export const SEED_TAXONOMY: readonly StarterCategoryNode[] = [
  {
    name: "Food & Dining",
    icon: "utensils",
    colorHex: "#FF9500",
    children: [
      { name: "Groceries", icon: "shopping-cart", colorHex: "#FF9500" },
      { name: "Restaurants", icon: "coffee", colorHex: "#FF9500" },
    ],
  },
  {
    name: "Transport",
    icon: "car",
    colorHex: "#007AFF",
    children: [
      { name: "Fuel", icon: "fuel", colorHex: "#007AFF" },
      { name: "Public Transit", icon: "bus", colorHex: "#007AFF" },
    ],
  },
  {
    name: "Shopping",
    icon: "shopping-bag",
    colorHex: "#AF52DE",
    children: [],
  },
  {
    name: "Bills & Utilities",
    icon: "receipt",
    colorHex: "#30B0C7",
    children: [],
  },
  {
    name: "Health",
    icon: "health",
    colorHex: "#EC4899",
    children: [],
  },
  {
    name: "Fun & Gifts",
    icon: "gift",
    colorHex: "#34C759",
    children: [],
  },
];

/**
 * Seed-once starter taxonomy. Runs only when ALL of these hold:
 *   - no `taxonomySeededAt` marker (never seeded), AND
 *   - the vault is truly fresh (zero categories, transactions and budgets).
 *
 * A vault with history but no marker (pre-seed installs) is ADOPTED, not
 * seeded: the marker is stamped so the check stays cheap and deletions are
 * never resurrected. Node ids are random UUIDs per I02; idempotency comes
 * from the marker, not the ids.
 *
 * Issue #56: the nodes and the marker are installed in ONE storage
 * transaction, so an interrupted seed persists nothing — not a single node and
 * not the marker. The next boot therefore sees a fresh vault and seeds the
 * full set, which is why this path needs no partial-state resume.
 */
export async function ensureSeedTaxonomy(
  repo: IExpenseRepository
): Promise<{ seeded: boolean }> {
  const settings = await repo.getSettings();
  if (settings.taxonomySeededAt != null) return { seeded: false };

  const [categories, transactions, budgets] = await Promise.all([
    repo.getAllCategoryNodes(),
    repo.countTransactions(),
    repo.countBudgets(),
  ]);
  const fresh =
    categories.every((category) => category.systemKey !== undefined) &&
    transactions === 0 &&
    budgets === 0;
  if (!fresh) {
    // Adopt non-fresh vaults: stamp the marker, seed nothing.
    await repo.updateSettings({
      taxonomySeededAt: new Date().toISOString(),
    });
    return { seeded: false };
  }

  return await repo.seedStarterTaxonomy(SEED_TAXONOMY);
}
