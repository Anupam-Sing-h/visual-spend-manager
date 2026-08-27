import { describe, it, expect, vi } from "vitest";
import {
  encryptSnapshot,
  decryptSnapshot,
  bytesToBase64,
  base64ToBytes,
  VaultEnvelopeSchema,
  InvalidPasswordError,
  InvalidEnvelopeError,
  DowngradeAttackError,
  WeakPasswordError,
  MINIMUM_PBKDF2_ITERATIONS,
  SALT_BYTE_LENGTH,
  IV_BYTE_LENGTH,
} from "./cryptoVault";
import type { BackupSnapshotData } from "@/types/models";

const SAMPLE_SNAPSHOT: BackupSnapshotData = {
  format: "auraspend-vault",
  version: "4.0",
  exportedAt: "2026-08-27T10:00:00.000Z",
  categories: [
    {
      id: "a0000000-0000-0000-0000-000000000001",
      name: "Food & Dining",
      icon: "utensils",
      colorHex: "#10b981",
      parentId: null,
      orderIndex: 0,
      monthlyBudgetCapCents: 50000,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    },
  ],
  transactions: [
    {
      id: "b0000000-0000-0000-0000-000000000001",
      amountCents: 1540,
      type: "expense",
      date: "2026-08-15",
      time: "12:30",
      categoryId: "a0000000-0000-0000-0000-000000000001",
      note: "Lunch at cafe with team",
      tags: ["lunch", "team"],
      isRecurring: false,
      receiptId: "c0000000-0000-0000-0000-000000000001",
      createdAt: "2026-08-15T12:30:00.000Z",
      updatedAt: "2026-08-15T12:30:00.000Z",
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    },
  ],
  budgets: [
    {
      id: "d0000000-0000-0000-0000-000000000001",
      monthYear: "2026-08",
      totalBudgetCapCents: 200000,
      dailyBurnCapCents: 6500,
      paydayStartDay: 1,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    },
  ],
  settings: {
    theme: "aurora-sage",
    accentColor: "emerald",
    currencyCode: "INR",
    autoSnapshotEnabled: true,
    lastSnapshotAt: "2026-08-20T10:00:00.000Z",
    reduceTransparency: false,
    hapticFeedbackEnabled: true,
    privacyShieldEnabled: false,
  },
  receipts: [
    {
      receiptId: "c0000000-0000-0000-0000-000000000001",
      transactionId: "b0000000-0000-0000-0000-000000000001",
      mimeType: "image/png",
      base64Data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    },
  ],
};

describe("CryptoVault (TECH §16 Specification)", () => {
  const PASSWORD = "SuperSecurePassword123!";

  it("completes round-trip encryption and decryption byte-exact", async () => {
    const envelope = await encryptSnapshot(SAMPLE_SNAPSHOT, PASSWORD);

    expect(envelope.format).toBe("auraspend-vault");
    expect(envelope.version).toBe("4.0");
    expect(envelope.kdf.name).toBe("PBKDF2");
    expect(envelope.kdf.hash).toBe("SHA-256");
    expect(envelope.kdf.iterations).toBe(MINIMUM_PBKDF2_ITERATIONS);
    expect(envelope.cipher.name).toBe("AES-GCM");
    expect(envelope.cipher.bits).toBe(256);

    const decrypted = await decryptSnapshot(envelope, PASSWORD);
    expect(decrypted).toEqual(SAMPLE_SNAPSHOT);
  });

  it("blocks passwords under 8 characters with WeakPasswordError", async () => {
    await expect(encryptSnapshot(SAMPLE_SNAPSHOT, "short")).rejects.toThrow(
      WeakPasswordError
    );
    await expect(encryptSnapshot(SAMPLE_SNAPSHOT, "1234567")).rejects.toThrow(
      WeakPasswordError
    );
  });

  it("fails decryption with wrong password and raises InvalidPasswordError", async () => {
    const envelope = await encryptSnapshot(SAMPLE_SNAPSHOT, PASSWORD);
    await expect(
      decryptSnapshot(envelope, "WrongPasswordTotally!")
    ).rejects.toThrow(InvalidPasswordError);
  });

  it("fails decryption on tampered ciphertext (AES-GCM authentication tag mismatch)", async () => {
    const envelope = await encryptSnapshot(SAMPLE_SNAPSHOT, PASSWORD);

    // Tamper with one byte in the ciphertext
    const rawBytes = base64ToBytes(envelope.ciphertext);
    rawBytes[0] ^= 0xff; // flip bits in first byte
    const tamperedEnvelope = {
      ...envelope,
      ciphertext: bytesToBase64(rawBytes),
    };

    await expect(decryptSnapshot(tamperedEnvelope, PASSWORD)).rejects.toThrow(
      InvalidPasswordError
    );
  });

  it("fails decryption on tampered IV", async () => {
    const envelope = await encryptSnapshot(SAMPLE_SNAPSHOT, PASSWORD);

    const rawIv = base64ToBytes(envelope.cipher.iv);
    rawIv[0] ^= 0xff;
    const tamperedEnvelope = {
      ...envelope,
      cipher: {
        ...envelope.cipher,
        iv: bytesToBase64(rawIv),
      },
    };

    await expect(decryptSnapshot(tamperedEnvelope, PASSWORD)).rejects.toThrow(
      InvalidPasswordError
    );
  });

  it("rejects iteration downgrade attacks (iterations < 600,000)", async () => {
    const envelope = await encryptSnapshot(SAMPLE_SNAPSHOT, PASSWORD);

    const downgradedEnvelope = {
      ...envelope,
      kdf: {
        ...envelope.kdf,
        iterations: 1000, // Dangerous downgrade attempt
      },
    };

    await expect(
      decryptSnapshot(downgradedEnvelope, PASSWORD)
    ).rejects.toThrow(DowngradeAttackError);
  });

  it("rejects invalid envelope structures with InvalidEnvelopeError", async () => {
    await expect(decryptSnapshot(null, PASSWORD)).rejects.toThrow(
      InvalidEnvelopeError
    );
    await expect(
      decryptSnapshot({ randomField: 123 }, PASSWORD)
    ).rejects.toThrow(InvalidEnvelopeError);
    await expect(
      decryptSnapshot(
        {
          format: "other-format",
          version: "4.0",
          createdAt: new Date().toISOString(),
          kdf: { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt: "abc" },
          cipher: { name: "AES-GCM", bits: 256, iv: "abc" },
          ciphertext: "abc",
        },
        PASSWORD
      )
    ).rejects.toThrow(InvalidEnvelopeError);
  });

  it("generates unique salt and IV across multiple encryptions (never reused)", async () => {
    const salts = new Set<string>();
    const ivs = new Set<string>();
    const count = 10; // Multiple full PBKDF2 encryptions

    for (let i = 0; i < count; i++) {
      const envelope = await encryptSnapshot(SAMPLE_SNAPSHOT, PASSWORD);
      expect(salts.has(envelope.kdf.salt)).toBe(false);
      expect(ivs.has(envelope.cipher.iv)).toBe(false);

      const saltBytes = base64ToBytes(envelope.kdf.salt);
      const ivBytes = base64ToBytes(envelope.cipher.iv);

      expect(saltBytes.byteLength).toBe(SALT_BYTE_LENGTH);
      expect(ivBytes.byteLength).toBe(IV_BYTE_LENGTH);

      salts.add(envelope.kdf.salt);
      ivs.add(envelope.cipher.iv);
    }

    expect(salts.size).toBe(count);
    expect(ivs.size).toBe(count);
  });

  it("verifies statistical entropy across 1,000 salt and IV generations", () => {
    const salts = new Set<string>();
    const ivs = new Set<string>();

    for (let i = 0; i < 1000; i++) {
      const salt = new Uint8Array(SALT_BYTE_LENGTH);
      crypto.getRandomValues(salt);
      const saltB64 = bytesToBase64(salt);
      expect(salts.has(saltB64)).toBe(false);
      salts.add(saltB64);

      const iv = new Uint8Array(IV_BYTE_LENGTH);
      crypto.getRandomValues(iv);
      const ivB64 = bytesToBase64(iv);
      expect(ivs.has(ivB64)).toBe(false);
      ivs.add(ivB64);
    }

    expect(salts.size).toBe(1000);
    expect(ivs.size).toBe(1000);
  });

  it("uses crypto.getRandomValues exclusively (zero Math.random entropy)", async () => {
    const mathRandomSpy = vi.spyOn(Math, "random");
    await encryptSnapshot(SAMPLE_SNAPSHOT, PASSWORD);
    expect(mathRandomSpy).not.toHaveBeenCalled();
    mathRandomSpy.mockRestore();
  });
});
