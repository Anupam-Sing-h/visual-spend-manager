import { Blob as NodeBlob } from "node:buffer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuraSpendDatabase,
  getDatabase,
  resetDatabaseForTests,
} from "@/services/storage/DexieDatabase";

beforeEach(async () => {
  await resetDatabaseForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AuraSpendDatabase schema v2 (TECH §6, evolved S03-T12)", () => {
  it("opens against fake-indexeddb and declares exactly the 6 stores", async () => {
    const db = new AuraSpendDatabase();
    await db.open();
    // S03-T12 added `bills` additively (I04); the five v1 stores are unchanged
    // and their definitions are pinned by the source-scan + upgrade tests in
    // DexieBills.test.ts.
    expect(db.verno).toBe(2);
    expect([...db.tables].map((t) => t.name).sort()).toEqual([
      "appSettings",
      "bills",
      "budgets",
      "categories",
      "receiptBlobs",
      "transactions",
    ]);
    await db.delete();
  });

  it("transactions store: compound [date+categoryId] + declared indexes", async () => {
    const db = new AuraSpendDatabase();
    await db.open();
    const schema = db.transactions.schema;
    expect(schema.primKey.name).toBe("id");
    for (const indexName of [
      "date",
      "categoryId",
      "type",
      "isRecurring",
      "syncStatus",
    ]) {
      expect(schema.idxByName[indexName]).toBeDefined();
    }
    const compoundIndex = Object.values(schema.idxByName).find((idx) =>
      Array.isArray(idx.keyPath)
    );
    expect(compoundIndex?.keyPath).toEqual(["date", "categoryId"]);
    expect(Object.keys(schema.idxByName)).toContain("[date+categoryId]");
    await db.delete();
  });

  it("categories / budgets / appSettings / receiptBlobs indexes", async () => {
    const db = new AuraSpendDatabase();
    await db.open();

    expect(db.categories.schema.idxByName["parentId"]).toBeDefined();
    expect(db.categories.schema.idxByName["orderIndex"]).toBeDefined();
    expect(db.categories.schema.idxByName["syncStatus"]).toBeDefined();

    expect(db.budgets.schema.idxByName["monthYear"]).toBeDefined();
    expect(db.budgets.schema.idxByName["syncStatus"]).toBeDefined();

    // singleton table: primary key only
    expect(Object.keys(db.appSettings.schema.idxByName)).toEqual([]);

    expect(db.receiptBlobs.schema.idxByName["transactionId"]).toBeDefined();
    await db.delete();
  });

  it("persists and reads back a Blob row natively (I13)", async () => {
    const db = new AuraSpendDatabase();
    await db.open();
    // Node-realm Blob: fake-indexeddb's structuredClone round-trips it intact
    // (jsdom-realm Blobs are foreign objects to the Node-side cloner).
    const blob = new NodeBlob([new Uint8Array([1, 2, 3])], {
      type: "image/png",
    }) as unknown as Blob;
    await db.receiptBlobs.put({
      id: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
      transactionId: "3f2504e0-4f89-11d3-9a0c-0305e82c3302",
      mimeType: "image/png",
      byteSize: blob.size,
      createdAt: "2026-08-25T00:00:00.000Z",
      blob,
    });
    const row = await db.receiptBlobs.get(
      "3f2504e0-4f89-11d3-9a0c-0305e82c3301"
    );
    // structuredClone across the IDB boundary yields a Blob-like whose realm
    // differs from Node's global Blob — assert behavior + bytes instead.
    expect(row?.blob).toBeDefined();
    const bytes = new Uint8Array(await row!.blob.arrayBuffer());
    expect([...bytes]).toEqual([1, 2, 3]);
    expect(row?.byteSize).toBe(3);
    await db.delete();
  });
});

describe("client singleton guard", () => {
  it("returns the SAME instance across repeated calls", () => {
    const a = getDatabase();
    const b = getDatabase();
    expect(a).toBe(b);
    expect(a).toBeInstanceOf(AuraSpendDatabase);
  });

  it("throws the specified error outside a browser context (I06)", async () => {
    vi.stubGlobal("window", undefined);

    // fresh module registry so no instance was cached pre-stub
    vi.resetModules();
    const fresh = await import("@/services/storage/DexieDatabase");

    expect(() => fresh.getDatabase()).toThrowError(
      "AuraSpendDatabase is client-only (Invariant I06)."
    );
  });

  it("resetDatabaseForTests closes the singleton and wipes data", async () => {
    const db = getDatabase();
    await db.open();
    await db.appSettings.put({
      id: "app-settings",
      theme: "aurora-sage",
      accentColor: "emerald",
      currencyCode: "USD",
      autoSnapshotEnabled: true,
      reduceTransparency: false,
      hapticFeedbackEnabled: true,
      privacyShieldEnabled: false,
    });

    await resetDatabaseForTests();

    const fresh = getDatabase();
    await fresh.open();
    expect(await fresh.appSettings.count()).toBe(0);
    expect(fresh).not.toBe(db);
  });
});
