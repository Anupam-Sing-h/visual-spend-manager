"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useRepository, type RepositoryHandle } from "@/components/providers/StorageProvider";
import type { AppSettingsRecord } from "@/types/models";
import type { CurrencyWriteContext } from "@/services/storage/IExpenseRepository";

/** Bind a money draft to its opening denomination, including already-queued saves. */
export function useCurrencyDraftRepository(
  open: boolean,
  settings: AppSettingsRecord | undefined,
  resetDraft: () => void
): RepositoryHandle {
  const getRepository = useRepository();
  const [context, setContext] = useState<CurrencyWriteContext | null>(null);
  const currencyCode = settings?.currencyCode;
  const currencyRevision = settings?.currencyRevision;

  useEffect(() => {
    if (!open) {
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
  }, [open, currencyCode, currencyRevision, context, resetDraft]);

  return async () => {
    if (!context) throw new Error("Currency settings are loading. Please retry.");
    if (context.currencyCode !== currencyCode || context.currencyRevision !== currencyRevision) {
      throw new Error("The vault currency changed. Reopen this form before saving.");
    }
    const repository = await getRepository();
    return repository.withCurrencyGuard(context);
  };
}
