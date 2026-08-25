import { Blob as NodeBlob } from "node:buffer";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReceiptAttachment } from "@/types/models";
import {
  DexieRepository,
  ReceiptTooLargeError,
  RecordNotFoundError,
  UnsupportedReceiptMediaError,
} from "@/services/storage/DexieRepository";
import {
  getDatabase,
  resetDatabaseForTests,
} from "@/services/storage/DexieDatabase";

let repo: DexieRepository;

/** Deterministic pseudo-random bytes (mulberry32) — reproducible hashes. */
function deterministicBytes(length: number, seed = 0x2545f491): Uint8Array {
  const bytes = new Uint8Array(length);
  let s = seed;
  for (let i = 0; i < length; i++) {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    bytes[i] = ((t ^ (t >>> 14)) >>> 0) & 0xff;
  }
  return bytes;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes as unknown as ArrayBuffer
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function seedTx(): Promise<{ id: string }> {
  return repo.addTransaction({
    amountCents: 1800,
    type: "expense",
    date: "2026-08-25",
    categoryId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
    isRecurring: false,
  });
}

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
});

describe("receipt blob attachments (TECH §7 receipts / FR-LOG-04 / I13)", () => {
  it("round-trips a 1 MB blob byte-identically with metadata preserved", async () => {
    const tx = await seedTx();
    const originalBytes = deterministicBytes(1024 * 1024);
    const file = new NodeBlob([originalBytes], {
      type: "image/jpeg",
    }) as unknown as Blob;

    const attached = await repo.attachReceipt(tx.id, file, "image/jpeg");
    expect(attached.byteSize).toBe(1024 * 1024);
    expect(attached.mimeType).toBe("image/jpeg");

    const stored = await repo.getReceipt(attached.id);
    expect(stored).not.toBeNull();
    expect(stored!.transactionId).toBe(tx.id);

    const storedBytes = new Uint8Array(await stored!.blob.arrayBuffer());
    expect(await sha256Hex(originalBytes)).toBe(await sha256Hex(storedBytes));

    // owning transaction now points at the blob row
    const updatedTx = await repo.getTransactionById(tx.id);
    expect(updatedTx!.receiptId).toBe(attached.id);
  });

  it("rejects >5 MB intake with a friendly typed error", async () => {
    const tx = await seedTx();
    const oversized = new NodeBlob(
      [deterministicBytes(5 * 1024 * 1024 + 1)],
      { type: "image/png" }
    ) as unknown as Blob;

    await expect(
      repo.attachReceipt(tx.id, oversized, "image/png")
    ).rejects.toBeInstanceOf(ReceiptTooLargeError);

    // exactly at the ceiling is allowed
    const atLimit = new NodeBlob([deterministicBytes(5 * 1024 * 1024)], {
      type: "image/png",
    }) as unknown as Blob;
    await expect(
      repo.attachReceipt(tx.id, atLimit, "image/png")
    ).resolves.toBeTruthy();
  });

  it("rejects disallowed mime types with a typed error", async () => {
    const tx = await seedTx();
    const gif = new NodeBlob([new Uint8Array([7])]) as unknown as Blob;

    await expect(
      repo.attachReceipt(tx.id, gif, "image/gif")
    ).rejects.toBeInstanceOf(UnsupportedReceiptMediaError);

    try {
      const pdf = new NodeBlob([new Uint8Array([1])]) as unknown as Blob;
      await repo.attachReceipt(tx.id, pdf, "application/pdf");
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).toContain("application/pdf");
    }
  });

  it("refuses to attach to unknown or tombstoned transactions", async () => {
    const tiny = new NodeBlob([new Uint8Array([1])]) as unknown as Blob;

    await expect(
      repo.attachReceipt("3f2504e0-4f89-11d3-9a0c-0305e82c3301", tiny, "image/png")
    ).rejects.toBeInstanceOf(RecordNotFoundError);

    const tx = await seedTx();
    await repo.deleteTransaction(tx.id); // soft tombstone
    await expect(
      repo.attachReceipt(tx.id, tiny, "image/png")
    ).rejects.toBeInstanceOf(RecordNotFoundError);
  });

  it("re-attachment REPLACES the previous blob (no orphans)", async () => {
    const tx = await seedTx();
    const first = await repo.attachReceipt(
      tx.id,
      new NodeBlob([new Uint8Array([1, 1, 1])]) as unknown as Blob,
      "image/png"
    );
    const second = await repo.attachReceipt(
      tx.id,
      new NodeBlob([new Uint8Array([2, 2, 2])]) as unknown as Blob,
      "image/webp"
    );

    const db = getDatabase();
    const allBlobs: ReceiptAttachment[] = await db.receiptBlobs.toArray();
    expect(allBlobs.map((r) => r.id)).toEqual([second.id]);

    const linked = await repo.getTransactionById(tx.id);
    expect(linked!.receiptId).toBe(second.id);
    void first;
  });

  it("deleteReceipt removes the row and nulls the owner's receiptId", async () => {
    const tx = await seedTx();
    const receipt = await repo.attachReceipt(
      tx.id,
      new NodeBlob([new Uint8Array([9, 9])]) as unknown as Blob,
      "image/heic"
    );

    await repo.deleteReceipt(receipt.id);

    expect(await repo.getReceipt(receipt.id)).toBeNull();
    const owner = await repo.getTransactionById(tx.id);
    expect(owner!.receiptId).toBeUndefined();
    expect(owner!.version).toBe(3); // +1 attach link, +1 unlink

    // deleting an unknown receipt resolves silently
    await expect(
      repo.deleteReceipt("3f2504e0-4f89-11d3-9a0c-0305e82c9999")
    ).resolves.toBeUndefined();
  });

  it("hard-deleting a transaction purges its orphan blobs; soft delete keeps them", async () => {
    const txA = await seedTx();
    const txB = await seedTx();

    const receiptA = await repo.attachReceipt(
      txA.id,
      new NodeBlob([new Uint8Array([1])]) as unknown as Blob,
      "image/png"
    );
    const receiptB = await repo.attachReceipt(
      txB.id,
      new NodeBlob([new Uint8Array([2])]) as unknown as Blob,
      "image/png"
    );

    await repo.deleteTransaction(txA.id, true); // hard purge
    const db = getDatabase();
    const remaining: ReceiptAttachment[] = await db.receiptBlobs.toArray();
    expect(remaining.map((r) => r.id)).toEqual([receiptB.id]);
    expect(await repo.getReceipt(receiptA.id)).toBeNull();

    await repo.deleteTransaction(txB.id, false); // soft tombstone keeps blob
    expect(await repo.getReceipt(receiptB.id)).not.toBeNull();
  });
});
