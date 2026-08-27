/**
 * Storage Persistence & Quota Bootstrap (S06-T08 · TECH §9.4 · Invariant I09).
 * Idempotent requests for navigator.storage.persist() with quota observability.
 */

export interface StorageEstimateResult {
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
  formattedUsage: string;
  formattedQuota: string;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export async function requestStoragePersistence(): Promise<{
  persisted: boolean;
  supported: boolean;
}> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.persist !== "function"
  ) {
    return { persisted: false, supported: false };
  }

  try {
    const isPersisted = await navigator.storage.persisted();
    if (isPersisted) {
      return { persisted: true, supported: true };
    }
    const granted = await navigator.storage.persist();
    return { persisted: granted, supported: true };
  } catch {
    return { persisted: false, supported: true };
  }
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
