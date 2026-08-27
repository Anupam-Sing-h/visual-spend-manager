import * as v from "valibot";
import type { BackupSnapshotData } from "@/types/models";
import { BackupSnapshotSchema, summarizeIssues } from "@/utils/validation";

/**
 * Vault Crypto Specification (TECH_STACK.md §16).
 *
 * Derivation: PBKDF2-HMAC-SHA256, 600,000 iterations, 16-byte random salt -> 256-bit AES-GCM key.
 * Encryption: AES-GCM-256, 96-bit (12-byte) random IV per encryption (never reused), default 128-bit tag.
 * Web Crypto native only (Invariant I12). Zero entropy from Math.random.
 */

export const MINIMUM_PBKDF2_ITERATIONS = 600_000;
export const SALT_BYTE_LENGTH = 16;
export const IV_BYTE_LENGTH = 12; // 96 bits
export const AES_KEY_BITS = 256;
export const MINIMUM_PASSWORD_LENGTH = 8;

export interface VaultKdfConfig {
  name: "PBKDF2";
  hash: "SHA-256";
  iterations: number;
  salt: string; // Base64
}

export interface VaultCipherConfig {
  name: "AES-GCM";
  bits: 256;
  iv: string; // Base64
}

export interface VaultEnvelope {
  format: "auraspend-vault";
  version: "4.0";
  createdAt: string; // ISO 8601 UTC
  kdf: VaultKdfConfig;
  cipher: VaultCipherConfig;
  ciphertext: string; // Base64
}

export const VaultEnvelopeSchema = v.object({
  format: v.literal("auraspend-vault"),
  version: v.literal("4.0"),
  createdAt: v.pipe(v.string(), v.isoTimestamp()),
  kdf: v.object({
    name: v.literal("PBKDF2"),
    hash: v.literal("SHA-256"),
    iterations: v.pipe(
      v.number(),
      v.integer(),
      v.minValue(
        MINIMUM_PBKDF2_ITERATIONS,
        `PBKDF2 iterations must be at least ${MINIMUM_PBKDF2_ITERATIONS}`
      )
    ),
    salt: v.pipe(v.string(), v.minLength(1)),
  }),
  cipher: v.object({
    name: v.literal("AES-GCM"),
    bits: v.literal(256),
    iv: v.pipe(v.string(), v.minLength(1)),
  }),
  ciphertext: v.pipe(v.string(), v.minLength(1)),
});

// --- Typed Error Hierarchy --------------------------------------------------

export class VaultCryptoError extends Error {
  constructor(message: string, public readonly code: string) {
    super(message);
    this.name = "VaultCryptoError";
  }
}

export class InvalidPasswordError extends VaultCryptoError {
  constructor(message = "Incorrect password or corrupted snapshot data.") {
    super(message, "INVALID_PASSWORD");
    this.name = "InvalidPasswordError";
  }
}

export class InvalidEnvelopeError extends VaultCryptoError {
  constructor(message = "Invalid or corrupted vault envelope.") {
    super(message, "INVALID_ENVELOPE");
    this.name = "InvalidEnvelopeError";
  }
}

export class DowngradeAttackError extends VaultCryptoError {
  constructor(
    message = `Security policy violation: iterations must be ≥ ${MINIMUM_PBKDF2_ITERATIONS}.`
  ) {
    super(message, "DOWNGRADE_ATTACK_REJECTED");
    this.name = "DowngradeAttackError";
  }
}

export class WeakPasswordError extends VaultCryptoError {
  constructor(
    message = `Password must be at least ${MINIMUM_PASSWORD_LENGTH} characters.`
  ) {
    super(message, "WEAK_PASSWORD");
    this.name = "WeakPasswordError";
  }
}

// --- Binary / Base64 Helpers (Pure Web API) --------------------------------

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(base64, "base64");
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toBufferSource(arr: Uint8Array): BufferSource {
  if (typeof globalThis !== "undefined" && "Buffer" in globalThis) {
    const NodeBuffer = (globalThis as unknown as { Buffer: typeof Buffer }).Buffer;
    return NodeBuffer.from(Array.from(arr)) as unknown as BufferSource;
  }
  return arr as unknown as BufferSource;
}

// --- Web Crypto Primitives -------------------------------------------------

function getSubtleCrypto(): SubtleCrypto {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    return crypto.subtle;
  }
  throw new VaultCryptoError(
    "Web Crypto API (crypto.subtle) is not available in this environment.",
    "CRYPTO_UNAVAILABLE"
  );
}

async function deriveAesGcmKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const passwordBytes = encoder.encode(password);

  const baseKey = await subtle.importKey(
    "raw",
    toBufferSource(passwordBytes),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  return await subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: toBufferSource(salt),
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    {
      name: "AES-GCM",
      length: AES_KEY_BITS,
    },
    false,
    usage
  );
}

// --- Public Crypto Methods -------------------------------------------------

/**
 * Encrypt a validated `BackupSnapshotData` payload with a user password.
 * - Validates plaintext with Valibot schema before encryption.
 * - Generates 16-byte cryptographically secure random salt.
 * - Generates 96-bit (12-byte) cryptographically secure random IV.
 * - Derives 256-bit AES-GCM key via PBKDF2 (600,000 iterations, SHA-256).
 * - Encrypts payload and returns a standardized JSON `VaultEnvelope`.
 */
export async function encryptSnapshot(
  data: BackupSnapshotData,
  password: string
): Promise<VaultEnvelope> {
  if (typeof password !== "string" || password.length < MINIMUM_PASSWORD_LENGTH) {
    throw new WeakPasswordError();
  }

  // Pre-validate plaintext payload
  const valid = v.safeParse(BackupSnapshotSchema, data);
  if (!valid.success) {
    const issues = summarizeIssues(valid.issues)
      .map((i) => `${i.path}: ${i.message}`)
      .join("; ");
    throw new VaultCryptoError(
      `Snapshot validation failed before encryption: ${issues}`,
      "INVALID_SNAPSHOT_DATA"
    );
  }

  const subtle = getSubtleCrypto();
  const salt = new Uint8Array(SALT_BYTE_LENGTH);
  crypto.getRandomValues(salt);

  const iv = new Uint8Array(IV_BYTE_LENGTH);
  crypto.getRandomValues(iv);

  const key = await deriveAesGcmKey(
    password,
    salt,
    MINIMUM_PBKDF2_ITERATIONS,
    ["encrypt"]
  );

  const encoder = new TextEncoder();
  const plaintextBytes = encoder.encode(JSON.stringify(valid.output));

  const ciphertextBuffer = await subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toBufferSource(iv),
    },
    key,
    toBufferSource(plaintextBytes)
  );

  const ciphertextBytes = new Uint8Array(ciphertextBuffer);

  const envelope: VaultEnvelope = {
    format: "auraspend-vault",
    version: "4.0",
    createdAt: new Date().toISOString(),
    kdf: {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: MINIMUM_PBKDF2_ITERATIONS,
      salt: bytesToBase64(salt),
    },
    cipher: {
      name: "AES-GCM",
      bits: AES_KEY_BITS,
      iv: bytesToBase64(iv),
    },
    ciphertext: bytesToBase64(ciphertextBytes),
  };

  return envelope;
}

/**
 * Decrypt a `VaultEnvelope` with a user password and return the validated `BackupSnapshotData`.
 * - Validates envelope structure and types.
 * - Downgrade protection: rejects if iterations < 600,000.
 * - Derives AES-GCM key and decrypts ciphertext.
 * - Catches authentication failures (wrong password / tampered ciphertext) and throws typed `InvalidPasswordError`.
 * - Validates decrypted JSON against `BackupSnapshotSchema`.
 */
export async function decryptSnapshot(
  envelopeRaw: unknown,
  password: string
): Promise<BackupSnapshotData> {
  if (typeof password !== "string" || password.length === 0) {
    throw new InvalidPasswordError("Password must not be empty.");
  }

  // Enforce envelope schema
  const envParsed = v.safeParse(VaultEnvelopeSchema, envelopeRaw);
  if (!envParsed.success) {
    // Check specifically for iteration downgrade to provide clear error
    if (
      typeof envelopeRaw === "object" &&
      envelopeRaw !== null &&
      "kdf" in envelopeRaw &&
      typeof (envelopeRaw as Record<string, unknown>).kdf === "object" &&
      (envelopeRaw as { kdf: { iterations?: number } }).kdf?.iterations !==
        undefined &&
      (envelopeRaw as { kdf: { iterations: number } }).kdf.iterations <
        MINIMUM_PBKDF2_ITERATIONS
    ) {
      throw new DowngradeAttackError();
    }

    const issues = summarizeIssues(envParsed.issues)
      .map((i) => `${i.path}: ${i.message}`)
      .join("; ");
    throw new InvalidEnvelopeError(`Envelope validation failed: ${issues}`);
  }

  const envelope = envParsed.output;

  let salt: Uint8Array;
  let iv: Uint8Array;
  let ciphertext: Uint8Array;

  try {
    salt = base64ToBytes(envelope.kdf.salt);
    iv = base64ToBytes(envelope.cipher.iv);
    ciphertext = base64ToBytes(envelope.ciphertext);
  } catch {
    throw new InvalidEnvelopeError("Base64 decoding failed for salt, iv, or ciphertext.");
  }

  if (salt.byteLength !== SALT_BYTE_LENGTH) {
    throw new InvalidEnvelopeError(`Salt must be exactly ${SALT_BYTE_LENGTH} bytes.`);
  }
  if (iv.byteLength !== IV_BYTE_LENGTH) {
    throw new InvalidEnvelopeError(`IV must be exactly ${IV_BYTE_LENGTH} bytes.`);
  }

  const key = await deriveAesGcmKey(
    password,
    salt,
    envelope.kdf.iterations,
    ["decrypt"]
  );

  const subtle = getSubtleCrypto();
  let decryptedBuffer: ArrayBuffer;

  try {
    decryptedBuffer = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv: toBufferSource(iv),
      },
      key,
      toBufferSource(ciphertext)
    );
  } catch {
    // Web Crypto raises OperationError upon AES-GCM tag mismatch
    throw new InvalidPasswordError();
  }

  const decoder = new TextDecoder();
  let jsonString: string;
  try {
    jsonString = decoder.decode(decryptedBuffer);
  } catch {
    throw new InvalidPasswordError("Decrypted bytes could not be decoded as UTF-8.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonString);
  } catch {
    throw new InvalidPasswordError("Decrypted text is not valid JSON.");
  }

  const snapParsed = v.safeParse(BackupSnapshotSchema, parsedJson);
  if (!snapParsed.success) {
    const issues = summarizeIssues(snapParsed.issues)
      .map((i) => `${i.path}: ${i.message}`)
      .join("; ");
    throw new VaultCryptoError(
      `Decrypted snapshot payload schema invalid: ${issues}`,
      "INVALID_PAYLOAD_SCHEMA"
    );
  }

  return snapParsed.output;
}
