import { describe, expect, it } from "vitest";
import type { CategoryNode, Transaction } from "@/types/models";
import { computeLeafShortcuts } from "@/utils/leafShortcuts";

// fixed clock — every expectation is hand-computed against it
const NOW = Date.parse("2026-08-25T12:00:00Z");
const HOUR = 3600_000;

function category(id: string, overrides: Partial<CategoryNode> = {}): CategoryNode {
  return {
    id,
    name: id,
    icon: "star",
    colorHex: "#00AA88",
    parentId: null,
    orderIndex: 0,
    isDeleted: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    syncStatus: "local_only",
    version: 1,
    ...overrides,
  };
}

function log(categoryId: string, hoursAgo: number, seq = 0): Transaction {
  const iso = new Date(NOW - hoursAgo * HOUR).toISOString();
  return {
    id: `tx-${categoryId}-${hoursAgo}-${seq}`,
    createdAt: iso,
    updatedAt: iso,
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    amountCents: 500,
    type: "expense",
    date: iso.slice(0, 10),
    time: iso.slice(11, 16),
    categoryId,
    isRecurring: false,
  };
}

describe("computeLeafShortcuts — §8.4 score math", () => {
  // L1: 5 uses/30d (the max), last use 24h ago → 0.7·1 + 0.3·e^(−1) ≈ .81036
  // L2: 1 use/30d, last use 48h ago    → 0.7·.2 + 0.3·e^(−2) ≈ .18060
  // L3: unused                          → 0
  const parent = category("P1");
  const l1 = category("L1", { orderIndex: 2, parentId: "P1" });
  const l2 = category("L2", { orderIndex: 1, parentId: "P1" });
  const l3 = category("L3", { orderIndex: 0, parentId: "P1" });

  const tombstoned = log("L1", 30);
  tombstoned.isDeleted = true;

  const pool = [
    log("L1", 24),
    log("L1", 48),
    log("L1", 72),
    log("L1", 96),
    log("L1", 120),
    log("L2", 48),
    log("P1", 1), // non-candidate noise
    tombstoned, // tombstones never influence scores
  ];

  it("ranks by score, not insertion or orderIndex alone", () => {
    const ranked = computeLeafShortcuts(pool, [parent, l1, l2, l3], 6, NOW);
    expect(ranked.map((c) => c.id)).toEqual(["L1", "L2", "L3"]);
  });

  it("excludes system categories from the candidate pool", () => {
    const system = category("SYS", { systemKey: "uncategorized" });
    const leaf = category("LEAF");

    expect(
      computeLeafShortcuts([], [system, leaf], 6, NOW).map((c) => c.id)
    ).toEqual(["LEAF"]);
  });

  it("excludes parents and archived leaves from the candidate pool", () => {
    const child = { ...l1 };
    const archived = { ...category("A1"), isArchived: true };
    const ranked = computeLeafShortcuts(
      [log("A1", 0), log("P1", 2)],
      [parent, child, archived],
      6,
      NOW
    );
    expect(ranked.map((c) => c.id)).toEqual(["L1"]);
  });

  it("recency decay can outrank frequency (formula cross-check)", () => {
    const solo = category("SOLO");
    const busy = category("BUSY");

    // equal window counts (1 each): fresher stamp wins
    const tieCounts = [log("BUSY", 40), log("SOLO", 23)];
    expect(
      computeLeafShortcuts(tieCounts, [busy, solo], 6, NOW).map((c) => c.id)
    ).toEqual(["SOLO", "BUSY"]);

    // BUSY's higher frequency beats SOLO once stamps age together
    const busyHeavy = [
      log("BUSY", 23),
      log("BUSY", 40),
      log("BUSY", 44),
      log("SOLO", 23),
    ];
    expect(
      computeLeafShortcuts(busyHeavy, [busy, solo], 6, NOW).map((c) => c.id)
    ).toEqual(["BUSY", "SOLO"]);
  });

  it("ties on zero score break by orderIndex then by name", () => {
    const zeta = { ...category("ID-Z"), name: "Zeta", orderIndex: 5 };
    const alpha = { ...category("ID-A"), name: "Alpha", orderIndex: 3 };
    expect(
      computeLeafShortcuts([], [zeta, alpha], 6, NOW).map((c) => c.name)
    ).toEqual(["Alpha", "Zeta"]);

    const sameOrderB = { ...category("B-ID"), name: "Zeta", orderIndex: 4 };
    const sameOrderA = { ...category("A-ID"), name: "Alpha", orderIndex: 4 };
    expect(
      computeLeafShortcuts([], [sameOrderB, sameOrderA], 6, NOW).map((c) => c.name)
    ).toEqual(["Alpha", "Zeta"]);
  });

  it("trailing window is capped at 50 logs — older logs cannot change outcomes", () => {
    const busy = category("BUSY");
    const sixtyLogs = Array.from({ length: 60 }, (_, i) => log("BUSY", i));

    const withAll = computeLeafShortcuts(sixtyLogs, [busy], 1, NOW);
    const newestFiftyOnly = computeLeafShortcuts(
      sixtyLogs.slice(0, 50),
      [busy],
      1,
      NOW
    );
    // if any log beyond the newest 50 influenced scoring, these would differ
    expect(withAll).toEqual(newestFiftyOnly);
  });

  it("injected clock shifts outcomes deterministically (time independence)", () => {
    const old = category("OLD");
    const fresh = category("NEW");
    // OLD: 2 uses ~100h ago · NEW: 1 use 20h ago → OLD's frequency dominates
    const txs = [log("OLD", 100), log("OLD", 104), log("NEW", 20)];
    expect(
      computeLeafShortcuts(txs, [old, fresh], 6, NOW).map((c) => c.id)
    ).toEqual(["OLD", "NEW"]);

    // Date-instance clocks are accepted alongside epoch ms / ISO strings
    expect(
      computeLeafShortcuts(txs, [old, fresh], 6, new Date(NOW)).map((c) => c.id)
    ).toEqual(["OLD", "NEW"]);

    // 650h later BOTH of OLD's logs fell out of the 30-day window while
    // NEW's did not — the ranking flips purely from injected time
    const later = NOW + 650 * HOUR;
    expect(
      computeLeafShortcuts(txs, [old, fresh], 6, later).map((c) => c.id)
    ).toEqual(["NEW", "OLD"]);

    // determinism: same inputs twice → identical output arrays
    const runA = computeLeafShortcuts(txs, [old, fresh], 6, later);
    const runB = computeLeafShortcuts(txs, [old, fresh], 6, later);
    expect(runA.map((c) => c.id)).toEqual(runB.map((c) => c.id));
  });

  it("future-dated logs clamp to zero decay and skip the frequency window", () => {
    const future = log("FUT", -100); // ~4 days ahead of the injected NOW
    const ranked = computeLeafShortcuts([future], [category("FUT")], 6, NOW);
    expect(ranked).toHaveLength(1);
  });

  it("limit semantics and degenerate inputs", () => {
    const leaves = [category("A"), category("B"), category("C")];
    expect(computeLeafShortcuts([], leaves, 0, NOW)).toEqual([]);
    expect(computeLeafShortcuts([], leaves, 2, NOW)).toHaveLength(2);
    expect(computeLeafShortcuts([], [], 6, NOW)).toEqual([]);
    expect(computeLeafShortcuts([], leaves)).toHaveLength(3); // default clock
  });

  it("a pool with NO eligible candidates yields nothing", () => {
    // every finite forest HAS a leaf, so the zero path needs archives:
    const goneA = { ...category("GONE-A"), isArchived: true };
    const goneB = { ...category("GONE-B"), isArchived: true };
    expect(computeLeafShortcuts([log("GONE-A", 1)], [goneA, goneB], 6, NOW)).toEqual(
      []
    );
  });

  it("an unparseable injected clock degrades to candidate order", () => {
    const leaves = [category("B"), category("A")];
    const ranked = computeLeafShortcuts(
      [log("B", 1)],
      leaves,
      6,
      "not-a-timestamp"
    );
    // no scoring applied — stable input order preserved
    expect(ranked.map((c) => c.id)).toEqual(["B", "A"]);
  });

  it("absolute-final tie-break: identical score/orderIndex/name → id asc", () => {
    const cloneB = { ...category("ZZ-ID"), name: "Twin", orderIndex: 7 };
    const cloneA = { ...category("AA-ID"), name: "Twin", orderIndex: 7 };
    const ranked = computeLeafShortcuts([], [cloneB, cloneA], 6, NOW);
    expect(ranked.map((c) => c.id)).toEqual(["AA-ID", "ZZ-ID"]);
  });
});
