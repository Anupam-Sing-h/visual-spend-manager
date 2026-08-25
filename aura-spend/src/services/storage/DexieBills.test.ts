import Dexie from "dexie";
import { beforeEach, describe, expect, it } from "vitest";
import {
  AuraSpendDatabase,
  getDatabase,
  resetDatabaseForTests,
} from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";

/**
 * S03-T12 verification: the FIRST forward-only schema migration (I04).
 * - Upgrade path: a database created at v1 with legacy-shaped fixtures
 *   opens cleanly under v2 code; existing rows are untouched.
 * - Fresh installs get v2 directly.
 * - The shipped v1 store-definition strings remain byte-identical.
 */

beforeEach(async () => {
  await resetDatabaseForTests();
});

/** Replicates the EXACT Sprint-02 v1 schema for legacy-fixture creation. */
class LegacyV1Database extends Dexie {
  transactions!: Dexie.Table;
  categories!: Dexie.Table;

  constructor() {
    super("AuraSpendDB");
    this.version(1).stores({
      transactions:
        "id, date, categoryId, type, isRecurring, [date+categoryId], syncStatus",
      categories: "id, parentId, orderIndex, syncStatus",
      budgets: "id, monthYear, syncStatus",
      appSettings: "id",
      receiptBlobs: "id, transactionId",
    });
  }
}

const LEGACY_TX = {
  id: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  createdAt: "2026-07-01T09:00:00.000Z",
  updatedAt: "2026-07-01T09:00:00.000Z",
  isDeleted: false,
  syncStatus: "local_only",
  version: 2,
  amountCents: 2500,
  type: "expense",
  date: "2026-07-15",
  categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3302",
  isRecurring: false,
};

describe("DexieDatabase schema evolution v1 → v2 (S03-T12)", () => {
  it("upgrade path: v1 fixture database opens under v2 with data intact", async () => {
    // Session 1 — the Sprint-02 app creates a v1 database and writes rows.
    const legacy = new LegacyV1Database();
    await legacy.open();
    await legacy.transactions.add(LEGACY_TX);
    const legacyVersion = legacy.verno; // 1
    legacy.close();

    expect(legacyVersion).toBe(1);

    // Session 2 — Sprint-03 code opens the same database: upgrade fires.
    const upgraded = new AuraSpendDatabase();
    await upgraded.open();

    expect(upgraded.verno).toBe(2);
    expect(upgraded.tables.map((t) => t.name)).toContain("bills");

    // Existing data untouched by the additive migration.
    const carried = await upgraded.transactions.get(LEGACY_TX.id);
    expect(carried).toBeDefined();
    expect(carried!.amountCents).toBe(2500);
    expect(carried!.version).toBe(2);

    // New store is immediately usable.
    await upgraded.bills.add({
      id: crypto.randomUUID(),
      createdAt: "2026-08-25T10:00:00.000Z",
      updatedAt: "2026-08-25T10:00:00.000Z",
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
      title: "Fiber Internet",
      icon: "wifi",
      colorHex: "#007AFF",
      amountCents: 7999,
      frequency: "monthly",
      nextDueDate: "2026-09-05",
      autoLog: false,
      isActive: true,
      categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3302",
    });
    expect(await upgraded.bills.count()).toBe(1);

    upgraded.close();
  });

  it("fresh installs get v2 directly with all six stores", async () => {
    const fresh = new AuraSpendDatabase();
    await fresh.open();

    expect(fresh.verno).toBe(2);
    const names = new Set(fresh.tables.map((t) => t.name));
    for (const expected of [
      "transactions",
      "categories",
      "budgets",
      "appSettings",
      "receiptBlobs",
      "bills",
    ]) {
      expect(names.has(expected)).toBe(true);
    }
    await fresh.close();
  });

  it("the shipped v1 store definitions remain byte-identical (diff-review gate)", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const source = readFileSync(
      join(import.meta.dirname, "DexieDatabase.ts"),
      "utf8"
    );

    // The v1 block must still declare exactly these index strings…
    const v1IndexStrings = [
      '"id, date, categoryId, type, isRecurring, [date+categoryId], syncStatus"',
      '"id, parentId, orderIndex, syncStatus"',
      '"id, monthYear, syncStatus"',
      '"id"',
      '"id, transactionId"',
    ];
    for (const expected of v1IndexStrings) {
      expect(source).toContain(expected.replace(/"/g, '"'));
    }

    // …and version(2) must be purely additive (bills only).
    const v2Block = source.slice(source.indexOf("this.version(2)"));
    expect(v2Block).toContain('"id, nextDueDate, isActive, syncStatus"');
    expect(v2Block).not.toContain("transactions:");
    expect(v2Block).not.toContain("categories:");
  });

  it("singleton + reset helpers keep working across the migration boundary", async () => {
    const db = getDatabase();
    await db.open();
    expect(db.verno).toBe(2);
    await resetDatabaseForTests();
    const reborn = getDatabase();
    await reborn.open();
    expect(await reborn.bills.count()).toBe(0);
  });
});

describe("Bill CRUD on DexieRepository (S03-T12)", () => {
  it("add/update/delete round-trip with validation guards", async () => {
    const repo = new DexieRepository();
    const category = await repo.addCategoryNode({
      name: "Housing",
      icon: "home",
      colorHex: "#AF52DE",
      parentId: null,
      orderIndex: 0,
    });

    const bill = await repo.addBill({
      title: "Fiber Internet",
      icon: "wifi",
      colorHex: "#007AFF",
      amountCents: 7999,
      frequency: "monthly",
      nextDueDate: "2026-09-05",
      autoLog: false,
      isActive: true,
      categoryId: category.id,
    });
    expect(bill.version).toBe(1);

    // Update stamps version bump and preserves base fields.
    const updated = await repo.updateBill(bill.id, { amountCents: 8499 });
    expect(updated.amountCents).toBe(8499);
    expect(updated.version).toBe(2);
    expect(updated.createdAt).toBe(bill.createdAt);

    // Sorted read.
    await repo.addBill({
      title: "Gym",
      icon: "heart",
      colorHex: "#34C759",
      amountCents: 2999,
      frequency: "monthly",
      nextDueDate: "2026-08-28",
      autoLog: false,
      isActive: true,
      categoryId: category.id,
    });
    const all = await repo.getAllBills();
    expect(all.map((b) => b.title)).toEqual(["Gym", "Fiber Internet"]);

    // Soft tombstone hides from reads but keeps the row recoverable.
    await repo.deleteBill(all[0]!.id);
    const afterDelete = await repo.getAllBills();
    expect(afterDelete).toHaveLength(1);
    const raw = await (await import("@/services/storage/DexieDatabase")).getDatabase();
    expect(await raw.bills.get(all[0]!.id)).toMatchObject({ isDeleted: true });
  });

  it("rejects malformed bills at intake (float cents, bad date, bad color)", async () => {
    const repo = new DexieRepository();
    const category = await repo.addCategoryNode({
      name: "Housing",
      icon: "home",
      colorHex: "#AF52DE",
      parentId: null,
      orderIndex: 0,
    });

    const valid = {
      title: "Rent",
      icon: "home",
      colorHex: "#FF9500",
      amountCents: 120000,
      frequency: "monthly" as const,
      autoLog: false,
      isActive: true,
      categoryId: category.id,
    };

    await expect(
      repo.addBill({ ...valid, amountCents: 99.5, nextDueDate: "2026-09-01" })
    ).rejects.toThrow();
    await expect(
      repo.addBill({ ...valid, nextDueDate: "2026-13-40" })
    ).rejects.toThrow();
    await expect(
      repo.addBill({ ...valid, nextDueDate: "2026-02-29", colorHex: "#FF9500" })
    ).rejects.toThrow(); // 2026 is not a leap year
    await expect(
      repo.addBill({ ...valid, nextDueDate: "2026-09-01", colorHex: "orange" })
    ).rejects.toThrow();
    await expect(
      repo.addBill({ ...valid, nextDueDate: "2026-09-01", frequency: "daily" as never })
    ).rejects.toThrow();
  });

  it("updating a missing or tombstoned bill throws RecordNotFoundError", async () => {
    const repo = new DexieRepository();
    const category = await repo.addCategoryNode({
      name: "Housing",
      icon: "home",
      colorHex: "#AF52DE",
      parentId: null,
      orderIndex: 0,
    });
    const bill = await repo.addBill({
      title: "Streaming",
      icon: "gamepad",
      colorHex: "#34C759",
      amountCents: 1599,
      frequency: "monthly",
      nextDueDate: "2026-09-10",
      autoLog: false,
      isActive: true,
      categoryId: category.id,
    });
    await repo.deleteBill(bill.id);

    await expect(repo.updateBill(bill.id, { amountCents: 100 })).rejects.toThrow(
      /not found/
    );
  });
});
