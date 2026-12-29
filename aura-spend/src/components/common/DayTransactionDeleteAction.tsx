"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useRepository } from "@/components/providers/StorageProvider";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { deleteWithUndo } from "@/lib/deleteWithUndo";
import type { Transaction } from "@/types/models";

interface Props {
  transaction: Transaction;
  label: string;
  testId: string;
  confirming: boolean;
  onConfirmChange: (confirming: boolean) => void;
  onDeleted: () => void;
  /** Modal hosts also expose the same Undo inside their focus boundary. */
  onUndoReady?: (undo: () => void) => void;
}

/** Day rows use two explicit taps, preserving the calendar's period swipe. */
export function DayTransactionDeleteAction({
  transaction, label, testId, confirming, onConfirmChange, onDeleted, onUndoReady,
}: Props) {
  const getRepository = useRepository();
  const haptics = useHapticFeedback();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const generation = useRef(0);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    submitting.current = false;
    setBusy(false);
    if (confirming) cancelRef.current?.focus();
    return () => { generation.current += 1; };
  }, [confirming]);

  const cancel = () => {
    generation.current += 1;
    onConfirmChange(false);
    setFailed(false);
    triggerRef.current?.focus();
  };

  const confirm = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setFailed(false);
    const request = generation.current;
    try {
      // Resolve the Undo surface BEFORE mutating, including offline loads.
      const { toast } = await import("@/lib/toast");
      const repository = await getRepository();
      if (request !== generation.current) return;
      haptics.error();
      deleteWithUndo(repository, transaction, {
        toast: (message, options) => {
          if (options?.action && onUndoReady !== undefined) {
            // Modal hosts render their own inline Undo inside the focus
            // boundary; avoid a duplicate in-flow notice for the same delete.
            onUndoReady(options.action.onClick);
            return;
          }
          toast(message, options);
        },
      });
      onDeleted();
      onConfirmChange(false);
    } catch {
      if (request === generation.current) setFailed(true);
    } finally {
      if (request === generation.current) {
        submitting.current = false;
        setBusy(false);
      }
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        aria-label={`Delete ${label}`}
        aria-expanded={confirming}
        title="Delete transaction"
        onClick={() => {
          if (confirming) cancel();
          else { setFailed(false); onConfirmChange(true); }
        }}
        className="mr-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-hairline"
      >
        <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
      </button>
      {confirming && (
        <div
          role="group"
          aria-label={`Delete ${label}?`}
          className="flex basis-full flex-wrap items-center justify-end gap-2 border-t border-hairline px-3 py-2"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              cancel();
            }
          }}
        >
          <span className="mr-auto text-body text-text-secondary">Delete this transaction?</span>
          <button ref={cancelRef} type="button" onClick={cancel}
            className="min-h-11 rounded-lg px-3 text-body text-text-primary">
            Keep it
          </button>
          <button type="button" disabled={busy} onClick={() => void confirm()}
            className="min-h-11 rounded-lg px-3 text-body text-coral disabled:opacity-50">
            {busy ? "Deleting…" : "Confirm delete"}
          </button>
          {failed && <p role="alert" className="basis-full text-body text-coral">Could not prepare deletion. Try again.</p>}
        </div>
      )}
    </>
  );
}
