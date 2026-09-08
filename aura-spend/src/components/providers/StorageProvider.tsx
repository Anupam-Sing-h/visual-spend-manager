"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";

/**
 * Lazily-resolved repository handle (I10 + I21 · S03 budget recovery).
 *
 * Construction MUST NOT happen during prerender (I06): DexieRepository opens
 * IndexedDB, which exists only in the browser. Beyond the I06 guard, the
 * engine MODULE itself is dynamically imported on first use so `dexie`,
 * `valibot` and the repository implementation never enter any route's
 * INITIAL JavaScript graph — the calendar route's §18 budget depends on it
 * (evidence: S03 bundle-analyzer snapshot in the sprint report). Every
 * consumer resolves the handle inside async flows; nothing blocks paint.
 */
export type RepositoryHandle = () => Promise<IExpenseRepository>;

const StorageContext = createContext<RepositoryHandle | null>(null);

/**
 * Single seam for the storage engine (I10). The Sprint-01 StubRepository was
 * retired here in S03-T01: the app boots on real IndexedDB (Dexie) from this
 * line onward. Tests inject interface-typed doubles via the `repository` prop.
 */
export function createStorageAdapter(): Promise<IExpenseRepository> {
  return import("@/services/storage/DexieRepository").then(
    (module) => new module.DexieRepository()
  );
}

interface StorageProviderProps {
  children: React.ReactNode;
  /** Interface-typed injection — tests and future engines plug in here. */
  repository?: IExpenseRepository;
}

export function StorageProvider({ children, repository }: StorageProviderProps) {
  const repoPromiseRef = useRef<Promise<IExpenseRepository> | null>(null);

  function getRepository(): Promise<IExpenseRepository> {
    if (!repoPromiseRef.current) {
      repoPromiseRef.current =
        repository !== undefined
          ? Promise.resolve(repository)
          : createStorageAdapter();
    }
    return repoPromiseRef.current;
  }

  // RC6-02 boot seed: first engine touch creates the settings singleton on
  // fresh installs, so `useLiveSettings()` resolves app-wide instead of
  // leaving every `?? fallback` on screen (fresh installs previously showed
  // USD everywhere until the user changed a setting). Existing rows read
  // back untouched — pure read, no-op (ADR-15). Post-paint dynamic import:
  // the engine still never enters any route's INITIAL graph (I21); the
  // write path is idempotent under StrictMode double-effects (second
  // seed sees the row and returns it).
  useEffect(() => {
    getRepository()
      .then((repo) => repo.getSettings())
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <StorageContext value={getRepository}>{children}</StorageContext>;
}

/**
 * Returns the lazily-resolved repository HANDLE. Call sites invoke it inside
 * async flows (`await getRepository()`) — nothing may touch IndexedDB during
 * render anyway (I06/I20: writes never block UI).
 */
export function useRepository(): RepositoryHandle {
  const getRepository = useContext(StorageContext);
  if (!getRepository) {
    throw new Error("useRepository must be used within <StorageProvider>");
  }
  return getRepository;
}
