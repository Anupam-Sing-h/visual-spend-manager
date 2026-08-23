"use client";

import { createContext, useContext, useRef } from "react";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import { StubRepository } from "@/services/storage/StubRepository";

const StorageContext = createContext<IExpenseRepository | null>(null);

/**
 * Single swap point for the storage engine (I10). Sprint 02 replaces the
 * stub with `DexieRepository` here; no component changes required.
 */
export function createStorageAdapter(): IExpenseRepository {
  return new StubRepository();
}

interface StorageProviderProps {
  children: React.ReactNode;
  /** Interface-typed injection — tests and future engines plug in here. */
  repository?: IExpenseRepository;
}

export function StorageProvider({ children, repository }: StorageProviderProps) {
  const repoRef = useRef<IExpenseRepository | null>(null);
  if (!repoRef.current) {
    repoRef.current = repository ?? createStorageAdapter();
  }

  return <StorageContext value={repoRef.current}>{children}</StorageContext>;
}

export function useRepository(): IExpenseRepository {
  const repo = useContext(StorageContext);
  if (!repo) {
    throw new Error("useRepository must be used within <StorageProvider>");
  }
  return repo;
}
