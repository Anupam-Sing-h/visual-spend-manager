/**
 * Storage Persistence & Quota Bootstrap (S06-T08 / S07-T04 · TECH §9.4 · Invariant I09 · PRD Audit #10).
 * Idempotent requests for navigator.storage.persist() with quota observability and diagnostics.
 */

export interface StorageEstimateResult {
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
  formattedUsage: string;
  formattedQuota: string;
}

export interface StoragePersistenceStatus {
  persisted: boolean;
  supported: boolean;
  newlyRequested: boolean;
}

export const STORAGE_PERSIST_KEY = "auraspend_storage_persist_requested";

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/**
 * Bootstrap storage persistence at root mount (I09).
 * - Fires navigator.storage.persist() exactly ONCE per origin lifetime.
 * - Idempotently checks navigator.storage.persisted() on subsequent loads.
 * - Logs diagnostic line for support without network telemetry.
 */
export async function bootstrapStoragePersistence(): Promise<StoragePersistenceStatus> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.persisted !== "function"
  ) {
    console.info("[AuraSpend Storage] Persistence mode: Unsupported");
    return { persisted: false, supported: false, newlyRequested: false };
  }

  try {
    const isAlreadyPersisted = await navigator.storage.persisted();
    if (isAlreadyPersisted) {
      console.info("[AuraSpend Storage] Persistence mode: Durable (Granted)");
      return { persisted: true, supported: true, newlyRequested: false };
    }

    const hasRequested =
      typeof window !== "undefined" &&
      !!window.localStorage.getItem(STORAGE_PERSIST_KEY);

    if (!hasRequested && typeof navigator.storage.persist === "function") {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_PERSIST_KEY, new Date().toISOString());
      }
      const granted = await navigator.storage.persist();
      const statusStr = granted ? "Durable (Granted)" : "Best-Effort (Denied)";
      console.info(`[AuraSpend Storage] Persistence mode: ${statusStr}`);
      return { persisted: granted, supported: true, newlyRequested: true };
    }

    console.info("[AuraSpend Storage] Persistence mode: Best-Effort (Denied)");
    return { persisted: false, supported: true, newlyRequested: false };
  } catch (err) {
    console.warn("[AuraSpend Storage] Persistence check error:", err);
    return { persisted: false, supported: true, newlyRequested: false };
  }
}

export async function requestStoragePersistence(): Promise<{
  persisted: boolean;
  supported: boolean;
}> {
  const result = await bootstrapStoragePersistence();
  return { persisted: result.persisted, supported: result.supported };
}

export async function getStorageEstimate(): Promise<StorageEstimateResult | null> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== "function"
  ) {
    return null;
  }

  try {
    const estimate = await navigator.storage.estimate();
    const usage = estimate.usage ?? 0;
    const quota = estimate.quota ?? 0;
    const percentUsed = quota > 0 ? Math.round((usage / quota) * 100) : 0;

    return {
      usageBytes: usage,
      quotaBytes: quota,
      percentUsed,
      formattedUsage: formatBytes(usage),
      formattedQuota: formatBytes(quota),
    };
  } catch {
    return null;
  }
}
