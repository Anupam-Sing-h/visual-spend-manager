"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { AlertCircle, Clock, X } from "lucide-react";
import { useLiveSettings } from "@/services/storage/live";
import { requestStoragePersistence } from "@/utils/storagePersistence";
import { cn } from "@/lib/cn";
import { isV2Theme } from "@/lib/theme-config";
import { useThemeStore } from "@/stores/useThemeStore";

const DISMISS_PERSISTENCE_KEY = "auraspend-persistence-dismissed";
const SNOOZE_REMINDER_KEY = "auraspend-snapshot-reminder-snooze";
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function PersistenceBanner() {
  const liveSettings = useLiveSettings();
  const [showPersistenceBanner, setShowPersistenceBanner] = useState(false);
  const [showReminderBanner, setShowReminderBanner] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  // #42 a11y sweep: the amber/accent alpha washes drop v2 secondary/accent
  // text below AA on the light palettes. v2 renders flat hairline cards
  // (I18) whose text pairs are AA-verified on card, and the action link
  // carries the readable accent-ink role (P1-04 §5.1). Legacy stays frozen.
  const v2 = isV2Theme(useThemeStore((s) => s.theme));

  useEffect(() => {
    let isMounted = true;

    async function checkState() {
      // 1. Persistence Check
      const status = await requestStoragePersistence();
      if (!isMounted) return;

      setIsSupported(status.supported);

      const isDismissed =
        typeof window !== "undefined" &&
        window.localStorage.getItem(DISMISS_PERSISTENCE_KEY) === "true";

      if (!status.persisted && !isDismissed) {
        setShowPersistenceBanner(true);
      }

      // 2. 14-Day Snapshot Reminder Check
      const autoSnapshot = liveSettings?.autoSnapshotEnabled ?? true;
      if (autoSnapshot) {
        const lastSnapshotAt = liveSettings?.lastSnapshotAt;
        const now = Date.now();

        const lastSnapshotTime = lastSnapshotAt
          ? new Date(lastSnapshotAt).getTime()
          : 0;

        const isDue = now - lastSnapshotTime >= FOURTEEN_DAYS_MS;

        const snoozeTimeStr =
          typeof window !== "undefined"
            ? window.localStorage.getItem(SNOOZE_REMINDER_KEY)
            : null;
        const snoozeTime = snoozeTimeStr ? parseInt(snoozeTimeStr, 10) : 0;
        const isSnoozed = now - snoozeTime < SEVEN_DAYS_MS;

        if (isDue && !isSnoozed) {
          setShowReminderBanner(true);
        }
      }
    }

    checkState();

    return () => {
      isMounted = false;
    };
  }, [liveSettings?.autoSnapshotEnabled, liveSettings?.lastSnapshotAt]);

  const handleDismissPersistence = () => {
    setShowPersistenceBanner(false);
    try {
      window.localStorage.setItem(DISMISS_PERSISTENCE_KEY, "true");
    } catch {
      // Silent in private mode
    }
  };

  const handleSnoozeReminder = () => {
    setShowReminderBanner(false);
    try {
      window.localStorage.setItem(SNOOZE_REMINDER_KEY, Date.now().toString());
    } catch {
      // Silent in private mode
    }
  };

  if (!showPersistenceBanner && !showReminderBanner) return null;

  return (
    <div className="space-y-2 mb-4">
      {/* 1. Persistence Denial Warning Banner */}
      {showPersistenceBanner ? (
        <div
          data-testid="persistence-denial-banner"
          className={cn(
            "rounded-card border p-3.5 flex items-start justify-between gap-3 text-sm text-text-primary",
            v2 ? "border-hairline bg-card" : "border-amber/30 bg-amber/10",
          )}
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle size={18} className="text-amber shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block text-text-primary">
                {isSupported
                  ? "Persistent Storage Not Granted"
                  : "Storage Persistence Unsupported"}
              </span>
              <p className="text-text-secondary text-xs mt-0.5">
                {isSupported
                  ? "Your browser may purge offline data if disk space is low. Download regular backups."
                  : "This browser does not support durable storage API. Download regular snapshots to protect your data."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismissPersistence}
            aria-label="Dismiss persistence warning"
            data-testid="dismiss-persistence-banner"
            className="flex h-11 w-11 shrink-0 items-center justify-center text-text-secondary hover:text-text-primary"
          >
            <X size={16} />
          </button>
        </div>
      ) : null}

      {/* 2. 14-Day Backup Reminder Banner */}
      {showReminderBanner ? (
        <div
          data-testid="snapshot-reminder-banner"
          className={cn(
            "rounded-card border p-3.5 flex items-start justify-between gap-3 text-sm text-text-primary",
            v2 ? "border-hairline bg-card" : "border-accent/30 bg-accent/10",
          )}
        >
          <div className="flex items-start gap-2.5">
            <Clock size={18} className="text-accent shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block text-text-primary">
                14-Day Backup Reminder
              </span>
              <p className="text-text-secondary text-xs mt-0.5 mb-2">
                It has been over 14 days since your last encrypted snapshot. Keep your offline data safe.
              </p>
              <div className="flex items-center gap-3">
                <Link
                  href="/settings/backup"
                  prefetch={false}
                  data-testid="reminder-backup-link"
                  className={cn(
                    "inline-flex min-h-11 items-center text-xs font-semibold hover:underline",
                    v2 ? "text-accent-ink" : "text-accent",
                  )}
                >
                  Create Backup Now →
                </Link>
                <button
                  type="button"
                  onClick={handleSnoozeReminder}
                  data-testid="reminder-snooze-button"
                  className="inline-flex min-h-11 items-center text-xs text-text-secondary hover:text-text-primary underline"
                >
                  Snooze 7 days
                </button>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSnoozeReminder}
            aria-label="Dismiss reminder"
            className="flex h-11 w-11 shrink-0 items-center justify-center text-text-secondary hover:text-text-primary"
          >
            <X size={16} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
