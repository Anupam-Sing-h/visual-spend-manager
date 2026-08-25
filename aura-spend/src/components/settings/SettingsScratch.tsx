"use client";

import { useEffect, useState } from "react";
import { useRepository } from "@/components/providers/StorageProvider";

/**
 * S01-T06 scratch consumer (kept as the living seam fixture): reads settings
 * exclusively through the repository context — zero storage imports, proving
 * components depend on the interface, not an implementation.
 */
export function SettingsScratch() {
  const getRepository = useRepository();
  const [currency, setCurrency] = useState<string | null>(null);
  const [theme, setTheme] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getRepository().then((repo) =>
      repo.getSettings().then((settings) => {
        if (!cancelled) {
          setCurrency(settings.currencyCode);
          setTheme(settings.theme);
        }
      })
    );
    return () => {
      cancelled = true;
    };
  }, [getRepository]);

  return (
    <div className="mt-stack-gap w-full max-w-sm rounded-card border border-hairline bg-card p-card-padding">
      <h2 className="text-label uppercase text-text-secondary">
        Storage seam probe
      </h2>
      <p className="mt-stack-gap text-body text-text-primary" data-testid="seam-currency">
        Currency: <span className="tabular">{currency ?? "…"}</span>
      </p>
      <p className="text-body text-text-primary" data-testid="seam-theme">
        Theme: {theme ?? "…"}
      </p>
      <p className="text-body text-text-secondary">
        Read via IExpenseRepository — engine swaps in Sprint 02 with no
        component changes.
      </p>
    </div>
  );
}
