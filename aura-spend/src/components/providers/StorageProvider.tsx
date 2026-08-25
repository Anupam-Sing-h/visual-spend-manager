"use client";

import { createContext, useContext, useRef } from "react";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import { DexieRepository } from "@/services/storage/DexieRepository";

/**
 * Lazily-constructed repository handle. Construction MUST NOT happen during
 * the prerender pass (I06): `DexieRepository` opens IndexedDB, which exists
 * only in the browser. Consumers below are ClientOnly-guarded, so the first
 * `get()` always executes post-mount in a live window.
 */
export type RepositoryHandle = () => IExpenseRepository;

const StorageContext = createContext<RepositoryHandle | null>(null);

/**
 * Single seam for the storage engine (I10). The Sprint-01 StubRepository was
 * retired here in S03-T01: the app boots on real IndexedDB (Dexie) from this
 * line onward. Tests inject interface-typed doubles via the `repository` prop.
 */
export function createStorageAdapter(): IExpenseRepository {
  return new DexieRepository();
}

interface StorageProviderProps {
  children: React.ReactNode;
  /** Interface-typed injection — tests and future engines plug in here. */
  repository?: IExpenseRepository;
}

export function StorageProvider({ children, repository }: StorageProviderProps) {
  const repoRef = useRef<IExpenseRepository | null>(null);

  function getRepository(): IExpenseRepository {
    if (!repoRef.current) {
      repoRef.current = repository ?? createStorageAdapter();
    }
    return repoRef.current;
  }

  return <StorageContext value={getRepository}>{children}</StorageContext>;
}

/** Resolves the active engine on first call (never during prerender — I06). */
export function useRepository(): IExpenseRepository {
  const getRepository = useContext(StorageContext);
  if (!getRepository) {
    throw new Error("useRepository must be used within <StorageProvider>");
  }
  return getRepository();
}
