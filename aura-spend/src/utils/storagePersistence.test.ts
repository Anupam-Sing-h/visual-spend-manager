import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bootstrapStoragePersistence,
  formatBytes,
  getStorageEstimate,
  requestStoragePersistence,
  STORAGE_PERSIST_KEY,
} from "./storagePersistence";

describe("Storage Persistence & Diagnostics (S07-T04 · Audit #10 · I09)", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("formatBytes", () => {
    it("formats 0 bytes correctly", () => {
      expect(formatBytes(0)).toBe("0 B");
    });

    it("formats kilobytes, megabytes, and gigabytes", () => {
      expect(formatBytes(1024)).toBe("1 KB");
      expect(formatBytes(1024 * 1024 * 5.5)).toBe("5.5 MB");
      expect(formatBytes(1024 * 1024 * 1024 * 2)).toBe("2 GB");
    });
  });

  describe("bootstrapStoragePersistence", () => {
    it("handles unsupported navigator.storage gracefully", async () => {
      const origStorage = navigator.storage;
      Object.defineProperty(navigator, "storage", {
        value: undefined,
        configurable: true,
      });

      const result = await bootstrapStoragePersistence();
      expect(result.supported).toBe(false);
      expect(result.persisted).toBe(false);
      expect(result.newlyRequested).toBe(false);

      Object.defineProperty(navigator, "storage", {
        value: origStorage,
        configurable: true,
      });
    });

    it("returns persisted=true if already durable without calling persist()", async () => {
      const persistedSpy = vi.fn().mockResolvedValue(true);
      const persistSpy = vi.fn().mockResolvedValue(true);

      Object.defineProperty(navigator, "storage", {
        value: {
          persisted: persistedSpy,
          persist: persistSpy,
        },
        configurable: true,
      });

      const result = await bootstrapStoragePersistence();
      expect(result.persisted).toBe(true);
      expect(result.supported).toBe(true);
      expect(result.newlyRequested).toBe(false);
      expect(persistedSpy).toHaveBeenCalledTimes(1);
      expect(persistSpy).not.toHaveBeenCalled();
    });

    it("requests persist() exactly once on first origin lifetime boot", async () => {
      const persistedSpy = vi.fn().mockResolvedValue(false);
      const persistSpy = vi.fn().mockResolvedValue(true);

      Object.defineProperty(navigator, "storage", {
        value: {
          persisted: persistedSpy,
          persist: persistSpy,
        },
        configurable: true,
      });

      expect(localStorage.getItem(STORAGE_PERSIST_KEY)).toBeNull();

      const result1 = await bootstrapStoragePersistence();
      expect(result1.persisted).toBe(true);
      expect(result1.newlyRequested).toBe(true);
      expect(persistSpy).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(STORAGE_PERSIST_KEY)).not.toBeNull();

      // Subsequent call in same origin lifetime (e.g. reload or remount)
      const result2 = await bootstrapStoragePersistence();
      expect(result2.newlyRequested).toBe(false);
      // persistSpy must NOT have been called a second time
      expect(persistSpy).toHaveBeenCalledTimes(1);
    });

    it("handles denied persistence and returns persisted=false", async () => {
      const persistedSpy = vi.fn().mockResolvedValue(false);
      const persistSpy = vi.fn().mockResolvedValue(false);

      Object.defineProperty(navigator, "storage", {
        value: {
          persisted: persistedSpy,
          persist: persistSpy,
        },
        configurable: true,
      });

      const result = await bootstrapStoragePersistence();
      expect(result.persisted).toBe(false);
      expect(result.supported).toBe(true);
      expect(result.newlyRequested).toBe(true);
    });

    it("wrapper requestStoragePersistence returns simple status object", async () => {
      const persistedSpy = vi.fn().mockResolvedValue(true);
      Object.defineProperty(navigator, "storage", {
        value: { persisted: persistedSpy },
        configurable: true,
      });

      const res = await requestStoragePersistence();
      expect(res).toEqual({ persisted: true, supported: true });
    });
  });

  describe("getStorageEstimate", () => {
    it("returns formatted storage estimate when supported", async () => {
      const estimateSpy = vi.fn().mockResolvedValue({
        usage: 1024 * 1024 * 10, // 10 MB
        quota: 1024 * 1024 * 100, // 100 MB
      });

      Object.defineProperty(navigator, "storage", {
        value: { estimate: estimateSpy },
        configurable: true,
      });

      const est = await getStorageEstimate();
      expect(est).not.toBeNull();
      expect(est?.usageBytes).toBe(1024 * 1024 * 10);
      expect(est?.quotaBytes).toBe(1024 * 1024 * 100);
      expect(est?.percentUsed).toBe(10);
      expect(est?.formattedUsage).toBe("10 MB");
      expect(est?.formattedQuota).toBe("100 MB");
    });

    it("returns null if estimate throws or unsupported", async () => {
      Object.defineProperty(navigator, "storage", {
        value: {
          estimate: vi.fn().mockRejectedValue(new Error("Storage error")),
        },
        configurable: true,
      });

      const est = await getStorageEstimate();
      expect(est).toBeNull();
    });
  });
});
