"use client";

import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { useRepository, type RepositoryHandle } from "@/components/providers/StorageProvider";
import type { AppSettingsRecord } from "@/types/models";
import type { CurrencyWriteContext, IExpenseRepository } from "@/services/storage/IExpenseRepository";

/** Bind a money draft to its opening denomination, including already-queued saves. */
export function useCurrencyDraftRepository(
  open: boolean,
  settings: AppSettingsRecord | undefined,
  resetDraft: () => void,
  requireCurrencyConfirmation = false
): RepositoryHandle {
  const getBinding = useCurrencyDraftBinding(open, settings, resetDraft, requireCurrencyConfirmation);
  return async () => (await getBinding()).repository;
}

export function useCurrencyDraftBinding(
  open: boolean,
  settings: AppSettingsRecord | undefined,
  resetDraft: () => void,
  requireCurrencyConfirmation = false
): () => Promise<{ repository: IExpenseRepository; currency: CurrencyWriteContext }> {
  const getRepository = useRepository();
  const [context, setContext] = useState<CurrencyWriteContext | null>(null);
  const currencyCode = settings?.currencyCode;
  const currencyRevision = settings?.currencyRevision;
  const confirmationPending = requireCurrencyConfirmation && !settings?.currencyConfirmedAt;

  useEffect(() => {
    if (!open || confirmationPending) {
      setContext(null);
      return;
    }
    if (!currencyCode) return;
    if (!context) {
      setContext({ currencyCode, currencyRevision });
    } else if (
      context.currencyCode !== currencyCode ||
      context.currencyRevision !== currencyRevision
    ) {
      resetDraft();
      setContext(null);
      toast.error("The vault currency changed. Start a new amount entry.", {
        id: "currency-draft-changed",
      });
    }
  }, [open, currencyCode, currencyRevision, context, resetDraft, confirmationPending]);

  return async () => {
    const repository = await getRepository();
    // A fast save can beat the live-settings subscription. The repository
    // row is authoritative, and no currency was shown to the user yet, so
    // bind the draft there instead of rejecting the save.
    const current = requireCurrencyConfirmation
      ? await repository.getSettings()
      : settings ?? (await repository.getSettings());
    if (requireCurrencyConfirmation && !current.currencyConfirmedAt) {
      throw new Error("Confirm your currency before entering an amount.");
    }
    const opening = context ?? {
      currencyCode: current.currencyCode,
      currencyRevision: current.currencyRevision,
    };
    if (
      opening.currencyCode !== current.currencyCode ||
      opening.currencyRevision !== current.currencyRevision
    ) {
      throw new Error("The vault currency changed. Reopen this form before saving.");
    }
    return { repository: repository.withCurrencyGuard(opening), currency: opening };
  };
}
