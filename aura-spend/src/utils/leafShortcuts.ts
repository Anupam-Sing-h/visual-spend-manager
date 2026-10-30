import type { CategoryNode, Transaction } from "@/types/models";

/**
 * Leaf-shortcut scorer (TECH §8.4 · PRD FR-LOG-02 · invariant I15).
 *
 *   score = 0.7 × normalizedFrequency(30d) + 0.3 × exp(−hoursSinceLastUse / 24)
 *
 * Pure function over plain arrays — the repository and the live seam feed it
 * and Sprint 03's chip row consumes the output verbatim (top-6 = 2-tap rule).
 * Deterministic: identical inputs (including the injected clock) yield an
 * identical ranking; ties fall through orderIndex → name → id.
 */

const TRAILING_LOG_COUNT = 50;
const FREQUENCY_WINDOW_MS = 30 * 24 * 3600_000;
const FREQUENCY_WEIGHT = 0.7;
const RECENCY_WEIGHT = 0.3;
const HOUR_MS = 3600_000;

export type InstantInput = number | Date | string;

function toEpochMs(instant: InstantInput): number {
  if (instant instanceof Date) return instant.getTime();
  return typeof instant === "number" ? instant : Date.parse(instant);
}

/**
 * Rank leaf categories for the quick-log chips.
 *
 * @param transactions full transaction pool (tombstones filtered internally)
 * @param categories   full category pool (archived/non-leaf filtered internally)
 * @param limit        chip count, default 6 (I15)
 * @param now          injected clock: epoch ms, Date or ISO string
 */
export function computeLeafShortcuts(
  transactions: readonly Transaction[],
  categories: readonly CategoryNode[],
  limit = 6,
  now: InstantInput = Date.now()
): CategoryNode[] {
  const chipCount = Math.max(0, Math.trunc(limit));
  if (chipCount === 0 || categories.length === 0) return [];

  // candidates: live, unarchived LEAVES (nothing live hangs below them)
  const parentsOfLive = new Set<string>();
  for (const category of categories) {
    if (!category.isDeleted && category.parentId !== null) {
      parentsOfLive.add(category.parentId);
    }
  }
  const candidates = categories.filter(
    (category) =>
      !category.isDeleted &&
      !category.isArchived &&
      category.systemKey === undefined &&
      !parentsOfLive.has(category.id)
  );
  if (candidates.length === 0) return [];

  const candidateIds = new Set(candidates.map((c) => c.id));

  // trailing 50 logs (newest first), newest-to-oldest by naive local time
  const logs = transactions
    .filter((t) => !t.isDeleted && candidateIds.has(t.categoryId))
    .map((t) => ({
      categoryId: t.categoryId,
      timestamp: Date.parse(`${t.date}T${t.time ?? "00:00"}`),
    }))
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, TRAILING_LOG_COUNT);

  const nowMs = toEpochMs(now);
  if (Number.isNaN(nowMs)) return candidates.slice(0, chipCount);
  const windowStart = nowMs - FREQUENCY_WINDOW_MS;

  const lastUseMs = new Map<string, number>();
  const countInWindow = new Map<string, number>();
  for (const log of logs) {
    lastUseMs.set(
      log.categoryId,
      Math.max(lastUseMs.get(log.categoryId) ?? Number.NEGATIVE_INFINITY, log.timestamp)
    );
    if (log.timestamp >= windowStart && log.timestamp <= nowMs) {
      countInWindow.set(log.categoryId, (countInWindow.get(log.categoryId) ?? 0) + 1);
    }
  }

  let maxWindowCount = 0;
  for (const count of countInWindow.values()) {
    if (count > maxWindowCount) maxWindowCount = count;
  }

  const scored = candidates.map((category) => {
    const count = countInWindow.get(category.id) ?? 0;
    const normalizedFrequency =
      maxWindowCount > 0 ? count / maxWindowCount : 0;

    const last = lastUseMs.get(category.id);
    const rawHours =
      last === undefined
        ? Number.POSITIVE_INFINITY
        : (nowMs - last) / HOUR_MS;
    const hoursSinceLastUse = Math.max(0, rawHours); // future stamps clamp to 0

    const score =
      FREQUENCY_WEIGHT * normalizedFrequency +
      RECENCY_WEIGHT * Math.exp(-hoursSinceLastUse / 24);

    return { category, score };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.category.orderIndex - b.category.orderIndex ||
      a.category.name.localeCompare(b.category.name) ||
      a.category.id.localeCompare(b.category.id)
  );

  return scored.slice(0, chipCount).map((entry) => entry.category);
}
