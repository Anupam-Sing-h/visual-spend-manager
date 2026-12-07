# AuraSpend v4.0-alpha — Technology Stack & Master Architecture Blueprint

**Project Name:** AuraSpend  
**Product Title:** Calendar-Centric Personal Expense Management & Tactile Financial Health PWA  
**Document Version:** 4.0-alpha (Canonical engineering blueprint)  
**Supersedes:** [`archive/NEXTJS_ARCHITECTURE_SPEC_v3.1.md`](../archive/NEXTJS_ARCHITECTURE_SPEC_v3.1.md) — kept verbatim as frozen history  
**Explicitly Retired:** [`archive/TECH_STACK_SPEC_Vite_v2.1_RETIRED.md`](../archive/TECH_STACK_SPEC_Vite_v2.1_RETIRED.md) — **excluded from consideration** by product decision  
**Companion Document:** [`alpha/PRD.md`](./PRD.md) — canonical product requirements  
**Architecture:** **Phase 1:** Static-export Next.js (100% offline SPA) → **Phase 2:** Hybrid cloud sync (Supabase PostgreSQL). **Next.js is retained deliberately** so Phase 2 can activate Route Handlers, Server Actions, and SSR cookie authentication without any framework migration.  
**Design Paradigm:** Native iOS 18/26 Two-Material Architecture (Flat Content Layer + Liquid Glass Control Layer)

---

## 0. Document Authority & Scope

| Rule | Detail |
| :--- | :--- |
| Canonical source | This document is the single source of truth for every technology decision in AuraSpend. |
| Legacy layout | Historical documents frozen in `../archive/` (see its README); ACTIVE design references in `../design/`; `stitch/` remains at root, untouched. |
| Retired document | `archive/TECH_STACK_SPEC_Vite_v2.1_RETIRED.md` is void. Its React/Dexie/domain concepts survive here; its Vite build tooling does not. |
| Framework rationale | Next.js App Router is mandatory because the committed roadmap includes a Supabase cloud phase requiring Route Handlers (`/api/sync`), Server Actions, and SSR cookie auth — all first-class Next.js features. |
| Amendment policy | Changes are additive and logged in §23. No silent behavior changes. |

### 0.1 Amendment Summary vs v3.1

| # | Change | Reason |
| :-- | :--- | :--- |
| A1 | Haptics reclassified as Android-enhancement with mandatory iOS fallback ladder | `navigator.vibrate` is unsupported on iOS Safari/WKWebView — the primary target platform |
| A2 | Settings stored as singleton row (`id = 'app-settings'`) | Fixes schema/type mismatch (`AppSettings` had no `id` field vs Dexie `'id'` keyPath) |
| A3 | Receipt photos stored as `Blob` rows, never Base64 strings at rest | ~33% storage savings; IndexedDB stores Blobs natively; smaller future sync payloads |
| A4 | Dropped `uuid` package → native `crypto.randomUUID()` | Zero-dependency, guaranteed available in the secure context a PWA requires |
| A5 | Dropped `currency.js` → integer arithmetic + `Intl.NumberFormat` display adapter | Money lives as integer cents; display formatting is a platform-native concern |
| A6 | PDF export defaults to print-pipeline (`window.print()` + print stylesheet) | jsPDF default fonts lack the ₹ glyph; print pipeline is Unicode-safe and adds 0 KB |
| A7 | Charts default to custom SVG kit (~3 KB); Recharts demoted to gated fallback | Recharts ≈90–100 KB gzipped for 4 chart types; calendar route stays lean |
| A8 | `framer-motion` replaced by `motion` (`motion/react`) | Same lineage/API, actively maintained distribution |
| A9 | Tailwind CSS v4 configured CSS-first (`@theme`), no `tailwind.config.ts` | v4 convention; single source of tokens in `globals.css` |
| A10 | Added test toolchain (Vitest, RTL, fake-indexeddb, Playwright, axe-core) | Financial math correctness is non-negotiable; offline E2E required by PRD QA matrix |
| A11 | Formal performance budgets + CI enforcement | The 60fps/offline invariants were unenforceable without numeric gates |
| A12 | PBKDF2 key-derivation parameters specified for vault snapshots | v3.1 said "AES-GCM" but omitted KDF, salt, and IV handling entirely |
| A13 | Live-query seam defined (`services/storage/live.ts`) | Resolves tension between repository pattern and direct `dexie-react-hooks` usage in components |
| A14 | Scaffolding command fixed to `--import-alias "@/*"` | v3.1 used `@/` imports everywhere while scaffolding with `--no-import-alias` (contradiction) |
| ~~A15~~ | **CORRECTED 2026-08-24:** `optimizePackageImports` was claimed stable top-level in Next 15 — runtime proof (next@15.5.23 rejects top-level key) reverted this; it remains under `experimental:` through 15.x. See §9.1 snippet + §23 changelog. | v3.1 had it right; my correction was wrong |
| A16 | GATE G1 verdict (2026-08-27, S05-T08): custom SVG chart kit **sufficient** — reports incremental 11.37 KB ≤40 KB (TECH §18), kit ~3.4 KB gzip combined, Recharts **not adopted** (gate report `alpha/roadmap/reports/SPRINT_05_GATE_G1.md`) | Preserves ADR-09/16 **Keep**; ~26× smaller than Recharts (~90–100 KB); 28.6 KB headroom remains |

---

## 1. Executive Architecture Overview

```mermaid
graph TD
    subgraph Presentation ["Client UI & Presentation ('use client')"]
        Shell["Next.js 15 App Router — Persistent Tab Shell"]
        TW["Tailwind CSS v4 — Liquid Glass @theme Tokens"]
        Vaul["Vaul — Touch Bottom Sheets"]
        Motion["motion — Calendar & Tree Physics"]
        SvgKit["SVG Chart Kit — Donut · Gauge · Bars · Line"]
        Sonner["Sonner — Glass Toasts"]
    end

    subgraph Domain ["Client Computation & Domain Logic"]
        Zustand["Zustand — Ephemeral UI State"]
        DateFns["date-fns v4 — Calendar Matrix Engine"]
        Money["money.ts — Integer Cents + Intl.NumberFormat"]
        HN["Hare-Niemeyer Allocation Engine"]
        Valibot["Valibot — Schema Validation"]
        LeafIdx["Leaf Shortcut Fast-Path Indexer"]
    end

    subgraph Storage ["Storage Adapter Layer (Repository Pattern)"]
        Repo["IExpenseRepository Contract"]
        DexieImpl["DexieRepository — Active Local Engine"]
        LiveSeam["live.ts — Reactive Query Hooks (useLiveQuery seam)"]
        SupaImpl["SupabaseCloudRepository — Phase 2"]
    end

    subgraph Persistence ["Local Offline Engine & PWA"]
        IDB[("IndexedDB — Entities + Receipt Blobs")]
        SW["Serwist Service Worker — Precache + RSC Payload Cache"]
        Vault["cryptoVault.ts — AES-GCM-256 + PBKDF2 Snapshots"]
        Print["printReport — Print-to-PDF Pipeline"]
        CSV["csvExporter — PapaParse"]
    end

    subgraph Cloud ["Phase 2 — Supabase Cloud Layer (dormant in Phase 1)"]
        Handlers["Route Handlers /api/sync"]
        ServerActions["Server Actions + SSR Cookie Auth"]
        PGDB[("Supabase PostgreSQL — UUID PKs, RLS")]
    end

    Shell --> Zustand
    Shell --> Vaul
    Shell --> Motion
    Shell --> SvgKit
    Zustand --> Repo
    Repo --> DexieImpl
    LiveSeam --> DexieImpl
    DexieImpl --> IDB
    IDB --> Vault
    Repo -.->|"Phase 2 only"| SupaImpl
    SupaImpl -.-> Handlers
    Handlers -.-> ServerActions
    ServerActions -.-> PGDB
```

### Layer Responsibilities

| Layer | Owns | Must never do |
| :--- | :--- | :--- |
| Presentation | Rendering, gestures, animation, theme application | Direct DB access, float math, business logic |
| Domain | Cents math, allocation, date matrices, validation, shortcuts | DOM/window access outside `'use client'`, DB access |
| Storage adapter | CRUD contracts, live queries, transactions/migrations | UI concerns, currency formatting |
| Persistence/PWA | Caching, updates, vault encryption, exports | Business logic beyond serialization |
| Cloud (Phase 2) | Sync endpoint, auth, conflict resolution | Becoming a dependency of any Phase 1 boot path |

---

## 2. Dependency Decision Record

All decisions below are final unless reopened via the Sprint gates noted in §14–§15.

| ADR | Decision | Status | Rationale |
| :-- | :--- | :--- | :--- |
| ADR-01 | Next.js 15 App Router, `output: 'export'` in Phase 1 | Keep | True SPA offline routing; zero SSR/IndexedDB crashes; unlocks Node features later without migration |
| ADR-02 | Serwist (`@serwist/next` + `serwist`) | Keep | Modern Workbox successor built for App Router + React 19 |
| ADR-03 | Dexie v4 + `dexie-react-hooks` | Keep | Reactive compound-index queries; cross-tab propagation; versioned migrations |
| ADR-04 | Zustand v5 | Keep | Right-sized ephemeral state; fine-grained selectors prevent 31-cell re-render storms |
| ADR-05 | Valibot | Keep | Tree-shakeable validation for forms + backup restore verification |
| ADR-06 | **Drop** `uuid` package → `crypto.randomUUID()` | Replace | Native, collision-safe, 0 KB; secure context is guaranteed for any installed PWA |
| ADR-07 | **Drop** `currency.js` → `utils/money.ts` + `Intl.NumberFormat` | Replace | Integer cents need no library; display formatting is locale-native (₹ € £ free) |
| ADR-08 | `motion` replaces `framer-motion` | Replace | Same API family, maintained package; used sparingly (tree physics, sheet transitions) |
| ADR-09 | Custom SVG Chart Kit; Recharts only if Sprint 05 gate fails | Gate | 4 chart types don't justify ~100 KB; tree graph already requires bespoke SVG |
| ADR-10 | Print-pipeline PDF; jsPDF only if Sprint 06 gate fails | Gate | Unicode-safe (₹), zero bundle cost; jsPDF would require embedded font subsets (+hundreds of KB) |
| ADR-11 | PapaParse for CSV | Keep | Battle-tested quoting/escaping; ~6 KB; BOM emitted for Excel Unicode safety |
| ADR-12 | Tailwind CSS v4, CSS-first `@theme` config | Adopt | v4 convention; no JS config file; tokens colocated with Liquid Glass variables |
| ADR-13 | Add Vitest + Testing Library + fake-indexeddb + Playwright + axe-core | Adopt | Math/repo correctness gates + PRD-mandated offline E2E + accessibility audits |
| ADR-14 | Receipt media as IndexedDB Blob rows (`receiptBlobs` table) | Fix | Base64-at-rest inflates storage/sync ~33%; IDB handles Blobs natively |
| ADR-15 | Settings as singleton row `app-settings` | Fix | Eliminates v3.1 schema/type mismatch |
| ADR-16 | Defer `@supabase/*`, Recharts, jsPDF installs until their sprint/gate | Defer | Zero dead weight in Phase 1 bundle |
| ADR-17 | Use `@size-limit/file` instead of `@size-limit/preset-app` for byte gates | Adopt, owner 2026-10-30 | Keep the four route gzip limits and staged script graphs. Remove the time plugin, its download-time reporting and the Puppeteer/Zod 3 chain. Remove the unused `running` option; validate identical bytes and over-limit failure behavior. |

---

## 3. Technology Stack by Layer

### 3.1 Core Framework & PWA Engine
| Concern | Choice | Notes |
| :--- | :--- | :--- |
| Framework | `next` 15.x (App Router) | Static export Phase 1; server capabilities Phase 2 |
| Runtime | `react` / `react-dom` 19.x | Strict mode on |
| Language | TypeScript 5.x strict, zero `any` | Path alias `@/*` mandatory |
| Service worker | `@serwist/next` + `serwist` | Prompt-mode updates; RSC payload caching (§9) |
| Manifest | `src/app/manifest.ts` (`MetadataRoute.Manifest`) | Standalone, portrait, maskable icons |

### 3.2 Local Persistence, State & Security
| Concern | Choice | Notes |
| :--- | :--- | :--- |
| Database | `dexie` v4 + `dexie-react-hooks` | Compound indexes `[date+categoryId]`; forward-only versions |
| Ephemeral state | `zustand` v5 | Fine-grained selectors only; never store entity lists |
| Validation | `valibot` | Form schemas + `BackupSnapshotSchema` on restore |
| IDs | `crypto.randomUUID()` | Native UUIDv4; no package |
| Encryption | Web Crypto AES-GCM-256 + PBKDF2-SHA256 (≥600k iterations) | Envelope format in §16 |

### 3.3 Financial Math & Dates
| Concern | Choice | Notes |
| :--- | :--- | :--- |
| Money storage | Integer cents everywhere | `type Cents = number` (integers only) |
| Money parsing/formatting | `utils/money.ts` (string-safe parse; `Intl.NumberFormat` render) | §8.1 |
| Budget allocation | `utils/mathAllocation.ts` — Hare-Niemeyer largest remainder | §8.2 |
| Dates | `date-fns` v4 | Immutable, tree-shaken imports |

### 3.4 UI, Liquid Glass & Animation
| Concern | Choice | Notes |
| :--- | :--- | :--- |
| Styling | Tailwind CSS v4 (`@tailwindcss/postcss`) | CSS-first `@theme`; four curated palettes (§12) |
| Sheets/drawers | `vaul` | Day detail, quick-log, category edit, bill detail, node inspector |
| Animation | `motion` (`motion/react`) | Month swipe, tree expand/collapse, press springs |
| Icons | `lucide-react` | 1.5px stroke set matching Apple HIG |
| Toasts | `sonner` | Update-available toast, undo-delete, sync errors |
| Class utility | `clsx` + `tailwind-merge` (`lib/cn.ts`) | Standard merge helper |

### 3.5 Visualization & Export
| Concern | Choice | Notes |
| :--- | :--- | :--- |
| Charts | Custom SVG kit (`components/charts/*`) | ≤3 KB total; a11y-labeled; §15 |
| PDF | Print pipeline: `/print/report?month=YYYY-MM` route + `@media print` stylesheet + `window.print()` | §14.2 |
| CSV | `papaparse` | UTF-8 BOM; RFC-4180 quoting |

### 3.6 Engineering Infrastructure (new in v4.0)
| Concern | Choice |
| :--- | :--- |
| Unit/integration tests | Vitest (+jsdom) with `fake-indexeddb` for repository tests |
| Component tests | `@testing-library/react` + `@testing-library/user-event` |
| E2E | Playwright (offline-mode journeys, install checks) |
| Accessibility | axe-core scans per route |
| Bundle enforcement | `size-limit` CI thresholds + `@next/bundle-analyzer` report artifact |
| Coverage gates | 100% branches on money/allocation/leaf-scorer utils (§17) |

### 3.7 Deferred Dependencies (do NOT install until gate passes)
| Package | Gate |
| :--- | :--- |
| `recharts` | Only if Sprint 05 proves the SVG kit insufficient |
| `jspdf` + `jspdf-autotable` | Only if Sprint 06 requires programmatic file generation (must embed Unicode font subset incl. ₹) |
| `@supabase/supabase-js` + `@supabase/ssr` | Sprint 08 only |

---

## 4. Strict Engineering Invariants (Mandatory)

Every ticket, in every sprint, must comply. Violations fail review regardless of feature completeness.

```
+----------------------------------------------------------------------------------------------------+
|                              STRICT ENGINEERING INVARIANTS (v4.0)                                  |
+-----+-------------------------------------+--------------------------------------------------------+
| I01 | Integer Cents Rule                  | NEVER store floats in DB/state. $24.50 -> 2450.        |
|     |                                     | Convert ONLY via utils/money.ts (display, or the explicit owner-confirmed one-shot re-denomination of #28).            |
| I02 | Native UUIDv4 Keys                  | Every record id = crypto.randomUUID(). NEVER           |
|     |                                     | auto-increment; never a third-party uuid lib.          |
| I03 | Hare-Niemeyer Allocation            | Parent budget splits MUST sum exactly to the parent.   |
| I04 | Forward-Only Schema Evolution       | Dexie changes only via new this.version(n) upgrades.   |
|     |                                     | Never mutate an already-shipped store definition.      |
| I05 | Static Export Mandate (Phase 1)     | output:'export' enforced. Removed ONLY at Sprint 08.   |
| I06 | SSR-Safe Client Boundary            | Dexie/window/navigator/indexedDB never execute during  |
|     |                                     | prerender. 'use client' + ClientOnly guards required.  |
| I07 | Hydration-Proof Formatters          | Locale/timezone-dependent output rendered client-side  |
|     |                                     | or wrapped with suppressHydrationWarning.              |
| I08 | RSC Payload Caching                 | SW MUST cache .txt/.rsc payloads or offline tab        |
|     |                                     | navigation fails (see sw spec, section 9).             |
| I09 | Storage Eviction Lock               | navigator.storage.persist() on bootstrap; persisted()  |
|     |                                     | checked; DENIED state triggers backup-nudge UX.        |
| I10 | Storage Repository Pattern          | UI components NEVER import dexie/db directly. Data     |
|     |                                     | flows through IExpenseRepository + live.ts hooks only. |
| I11 | Live-Query Seam                     | dexie-react-hooks usage confined to                    |
|     |                                     | services/storage/live.ts. Components consume hooks.    |
| I12 | Native-First Dependencies           | Platform APIs win over packages (randomUUID, Intl,     |
|     |                                     | Web Crypto, Clipboard). New dep needs an ADR entry.    |
| I13 | Binary-Safe Attachments             | Receipts stored as Blob rows. NO base64 at rest in     |
|     |                                     | IndexedDB (transient encode inside encrypted snapshot  |
|     |                                     | JSON export is the sole exception).                    |
| I14 | Persistent Tab Shell                | Tab switches never unmount shell nor flicker; target   |
|     |                                     | < 100 ms perceived switch.                             |
| I15 | 2-Tap Quick Logging Rule            | Top-6 leaf shortcut chips exposed 1-tap in log drawer; |
|     |                                     | depth must never add taps.                             |
| I16 | Tabular Numerals Rule               | font-variant-numeric: tabular-nums on EVERY currency   |
|     |                                     | and metric value.                                      |
| I17 | Graceful Capability Degradation     | Every platform-specific capability (haptics, install   |
|     |                                     | prompt, persist quota) MUST feature-detect and degrade |
|     |                                     | via the defined ladders (section 13).                  |
| I18 | Two-Material Separation             | Blur/glass restricted to Tab Bar, FAB, sheets, sticky  |
|     |                                     | headers. Flat content surfaces: zero transparency.     |
| I19 | GPU Layer Isolation                 | translateZ(0)/contain:paint on glass layers; <=2       |
|     |                                     | stacked backdrop-filters anywhere.                     |
| I20 | 100% Offline-First Execution        | Boot and full operation with zero network. No network  |
|     |                                     | call may block render or logging.                      |
| I21 | Heavy Module Lazy-Loading           | charts/print/export modules dynamic-imported inside    |
|     |                                     | their owning routes; never in the critical path.       |
| I22 | Performance Budget Gates            | Section 18 budgets are CI-enforced; breach fails build.|
| I23 | Financial Math Test Mandate         | 100% branch coverage on money.ts, mathAllocation.ts,   |
|     |                                     | leafShortcuts scoring; repo integration >= 90%.        |
| I24 | Prompt-Mode Updates                 | skipWaiting:false. Reload only via explicit user tap   |
|     |                                     | on update toast; guard against reload loops.           |
+-----+-------------------------------------+--------------------------------------------------------+
```

---

## 5. TypeScript Domain Models

```typescript
// src/types/models.ts

export type UUID = string;
export type Cents = number; // $24.50 is stored strictly as 2450 — integers only

export type SyncStatus = 'local_only' | 'pending_upload' | 'synced' | 'conflict';

/** Base contract guaranteeing 1:1 Supabase replication in Phase 2 */
export interface BaseEntity {
  id: UUID;                 // crypto.randomUUID()
  createdAt: string;        // ISO 8601 UTC
  updatedAt: string;        // ISO 8601 UTC
  isDeleted: boolean;       // soft-delete tombstone for sync
  syncStatus: SyncStatus;
  version: number;          // monotonic revision counter (conflict resolution)
}

/** Category hierarchy node. UI enforces max depth 2 (Parent -> Sub). Schema permits deeper for future. */
export interface CategoryNode extends BaseEntity {
  name: string;
  icon: string;             // lucide icon identifier, e.g. 'utensils'
  colorHex: string;
  parentId: UUID | null;    // null = root
  orderIndex: number;
  monthlyBudgetCapCents?: Cents; // 0/missing = uncapped; own cap is subtree envelope (ADR-001)
  isArchived?: boolean;
}

/** In-memory hydrated tree item (computed, never persisted) */
export interface CategoryTreeItem extends CategoryNode {
  depth: number;
  path: string;             // "Food & Dining > Cafes & Coffee"
  children: CategoryTreeItem[];
  totalMonthlySpentCents: Cents; // bottom-up aggregated
  totalBudgetCapCents: Cents; // ADR-001 envelope rollup
}

export type TransactionType = 'expense' | 'income' | 'transfer';

export interface Transaction extends BaseEntity {
  amountCents: Cents;
  type: TransactionType;
  date: string;             // YYYY-MM-DD — indexed for O(1) range queries
  time?: string;            // HH:mm
  categoryId: UUID;
  note?: string;            // <= 500 chars, validated by valibot
  tags?: string[];          // <= 5
  isRecurring: boolean;
  recurringFrequency?: 'weekly' | 'monthly' | 'yearly';
  receiptId?: UUID;         // FK -> receiptBlobs (Blob row). NEVER inline base64.
  billId?: UUID;            // FK -> bills (S03) — set when a transaction is materialized from a recurring definition (FR-BILL-02)
}

/** Binary attachment stored natively in IndexedDB (Invariant I13) */
export interface ReceiptAttachment {
  id: UUID;
  transactionId: UUID;
  mimeType: string;         // image/jpeg | image/png | image/webp
  byteSize: number;         // reject > 5 MB at intake
  createdAt: string;
  blob: Blob;
}

export interface MonthlyBudgetConfig extends BaseEntity {
  monthYear: string;        // YYYY-MM
  totalBudgetCapCents: Cents;  // 0/missing = no month budget (ADR-001)
  dailyBurnCapCents?: Cents;   // heatmap calibration only; fallback = monthTotal / daysInMonth
  paydayStartDay?: number;     // 1..31, default 1; no production consumer (dormant)
}

export type ThemeMode = 'aurora-sage' | 'twilight-slate' | 'frost-light' | 'oled-black';
export type AccentColor = 'emerald' | 'violet' | 'cyan' | 'amber';

export interface AppSettings {
  theme: ThemeMode;
  accentColor: AccentColor;
  currencyCode: 'USD' | 'EUR' | 'GBP' | 'INR';
  autoSnapshotEnabled: boolean;
  lastSnapshotAt?: string;
  reduceTransparency: boolean;
  hapticFeedbackEnabled: boolean;
  privacyShieldEnabled: boolean;
}

/** Singleton row persisted under fixed id — fixes v3.1 schema/type mismatch (ADR-15) */
export interface AppSettingsRecord extends AppSettings {
  id: 'app-settings';
}

/** Encrypted snapshot plaintext payload (validated by valibot before encrypt AND after decrypt) */
export interface BackupSnapshotData {
  format: 'auraspend-vault';
  version: '4.0';
  exportedAt: string;
  categories: CategoryNode[];
  transactions: Transaction[];
  budgets: MonthlyBudgetConfig[];
  settings: AppSettings;
  /** Receipt blobs serialized to base64 transiently for portability — allowed only here (I13 exception) */
  receipts: Array<{ receiptId: UUID; transactionId: UUID; mimeType: string; base64Data: string }>;
}
```

> **Restore compatibility:** `restoreFromSnapshot` accepts legacy `version: '3.0'` snapshots (no `format`, `receiptPhotoUri` base64 on transactions, settings without singleton wrapper) and migrates them into v4.0 records during import. Legacy `'2.1'` Vite-era snapshots are out of scope.

---

## 6. Dexie Database Schema (v1)

```typescript
// src/services/storage/DexieDatabase.ts
import Dexie, { type Table } from 'dexie';
import {
  Transaction, CategoryNode, MonthlyBudgetConfig,
  AppSettingsRecord, ReceiptAttachment,
} from '@/types/models';

export class AuraSpendDatabase extends Dexie {
  transactions!: Table<Transaction, string>;
  categories!: Table<CategoryNode, string>;
  budgets!: Table<MonthlyBudgetConfig, string>;
  appSettings!: Table<AppSettingsRecord, string>;
  receiptBlobs!: Table<ReceiptAttachment, string>;

  constructor() {
    super('AuraSpendDB');
    this.version(1).stores({
      // compound index [date+categoryId] powers day+category grouping in O(log n)
      transactions: 'id, date, categoryId, type, isRecurring, [date+categoryId], syncStatus',
      categories:  'id, parentId, orderIndex, syncStatus',
      budgets:     'id, monthYear, syncStatus',
      appSettings: 'id',                                   // singleton row 'app-settings'
      receiptBlobs:'id, transactionId',                    // Blob objects stored natively
      // Phase 2 will add via version(2): outbox: '++seq, entityRef, createdAt'
    });
  }
}

let dbInstance: AuraSpendDatabase | null = null;

export function getDatabase(): AuraSpendDatabase {
  if (typeof window === 'undefined') {
    throw new Error('AuraSpendDatabase is client-only (Invariant I06).');
  }
  if (!dbInstance) dbInstance = new AuraSpendDatabase();
  return dbInstance;
}
```

**Operational notes**
- **Multi-tab safety:** Dexie live queries propagate cross-tab via IndexedDB events; writes bump `version` and `updatedAt`. Last-write-wins locally; true conflict resolution belongs to Phase 2.
- **Schema evolution:** additive `this.version(n)` blocks only (I04). Never edit a shipped store definition.
- **Quota:** blob-heavy databases must surface `navigator.storage.estimate()` in the Backup screen.

---

## 7. Storage Repository Contract & Live-Query Seam

```typescript
// src/services/storage/IExpenseRepository.ts
import type {
  Transaction, CategoryNode, CategoryTreeItem, MonthlyBudgetConfig,
  AppSettingsRecord, BackupSnapshotData, ReceiptAttachment, UUID, Cents,
} from '@/types/models';

type EntityBase = 'id' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'syncStatus' | 'version';

export interface IExpenseRepository {
  // --- Transactions ---
  getTransactionsByDate(dateStr: string): Promise<Transaction[]>;
  getTransactionsByMonth(yearMonth: string): Promise<Transaction[]>;
  getTransactionById(id: UUID): Promise<Transaction | null>;
  addTransaction(tx: Omit<Transaction, EntityBase>): Promise<Transaction>;
  updateTransaction(id: UUID, updates: Partial<Transaction>): Promise<Transaction>;
  deleteTransaction(id: UUID, hardDelete?: boolean): Promise<void>; // soft tombstone default

  // --- Category tree ---
  getAllCategoryNodes(): Promise<CategoryNode[]>;
  getCategoryTree(monthYear?: string): Promise<CategoryTreeItem[]>;
  getLeafCategoryShortcuts(limit?: number): Promise<CategoryNode[]>;
  addCategoryNode(node: Omit<CategoryNode, EntityBase>): Promise<CategoryNode>;
  updateCategoryNode(id: UUID, updates: Partial<CategoryNode>): Promise<CategoryNode>;
  reparentCategoryNode(nodeId: UUID, newParentId: UUID | null, newOrderIndex: number): Promise<void>;
  deleteCategoryNode(id: UUID): Promise<void>; // blocked while transactions OR active children reference node
  countCategoryTransactions(id: UUID): Promise<number>;        // guard-parity count for the delete sheet (S04/A12)
  reassignCategoryTransactions(from: UUID, to: UUID): Promise<void>; // atomic bulk reassignment (S04/A12)

  // --- Budgets & analytics ---
  getBudgetForMonth(yearMonth: string): Promise<MonthlyBudgetConfig | null>;
  setMonthlyBudget(budget: Omit<MonthlyBudgetConfig, EntityBase>): Promise<MonthlyBudgetConfig>;
  getDailySpendSummary(yearMonth: string): Promise<Record<string, Cents>>;

  // --- Receipt attachments ---
  attachReceipt(transactionId: UUID, file: Blob, mimeType: string): Promise<ReceiptAttachment>;
  getReceipt(receiptId: UUID): Promise<ReceiptAttachment | null>;
  deleteReceipt(receiptId: UUID): Promise<void>;

  // --- Settings ---
  getSettings(): Promise<AppSettingsRecord>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettingsRecord>;

  // --- Vault ---
  createBackupSnapshot(): Promise<BackupSnapshotData>;
  restoreFromSnapshot(data: BackupSnapshotData): Promise<boolean>;
  clearAllData(): Promise<void>;
}
```

**Live-query seam (Invariants I10/I11):** reactive reads are implemented exclusively in `services/storage/live.ts` using Dexie's `useLiveQuery` over `getDatabase()`:

```typescript
// src/services/storage/live.ts  (shape reference — components import THESE, never dexie)
export function useLiveTransactionsByDate(dateStr: string): Transaction[] | undefined;
export function useLiveTransactionsByMonth(yearMonth: string): Transaction[] | undefined;
export function useLiveCategoryTree(monthYear?: string): CategoryTreeItem[] | undefined;
export function useLiveLeafShortcuts(limit?: number): CategoryNode[] | undefined;
export function useLiveDailySpend(yearMonth: string): Record<string, Cents> | undefined;
export function useLiveSettings(): AppSettingsRecord | undefined;
```

This keeps the repository contract promise-based and implementation-agnostic while preserving reactive UX — and lets the Phase 2 `SupabaseCloudRepository` swap in behind identical seams.

---

## 8. Algorithmic Specifications

### 8.1 Integer Cents Parse & Format (`utils/money.ts`)
- **Parse (input → cents):** accept keypad strings matching `^\d{1,9}([.,]\d{0,2})?$`. Normalize `,`→`.`, split on `.`, pad/truncate fraction to 2 digits, concatenate digits as an integer. **Never** apply `parseFloat`/float multiplication to user input.
  - `"42.5"` → `4250`; `"42"` → `4200`; `"0.05"` → `5`.
- **Format (cents → display):** `Intl.NumberFormat(clientLocale, { style: 'currency', currency })`. Symbol and placement derive from `currencyCode` — no manual symbol maps. Called only inside client components (I07).
- **CSS pairing:** every formatted value renders inside an element carrying the `tabular` utility class (I16).
- **Re-denominate (one-shot only, issue #28 model a):** `parseCurrencyRate` folds the owner-entered rate digits into a BigInt pair (`scaled` / `scale`, up to 6 fraction digits) and `convertCents` applies half-up rounding per stored amount; both stay inside this doorway and neither uses float parsing. `DexieRepository.convertVaultCurrency` rewrites transactions (tombstones included), category caps, monthly budgets and bills in one atomic IndexedDB transaction and writes the audit to `AppSettings.lastCurrencyConversion`. No live FX exists anywhere.
- Conversion requires an exact preview snapshot match inside the write transaction. Empty-vault switches check and write atomically. Optional `currencyRevision` fields identify denomination changes without new stores or indexes. Money forms use `withCurrencyGuard` to reject writes from older drafts, and restores assign a fresh revision. Full-row Undo snapshots cannot restore old-denomination amounts.
- `prepareCurrencyConverter` prepares the rate arithmetic once per batch. The conversion plan reuses each computed amount for totals and persisted rows. Empty-vault checks use cursor scans that stop at the first nonzero monetary value, including tombstones and daily-only budget caps.
- **One-time month-budget suggestion (issue #18):** `utils/budgetSuggestion.ts` owns all date, eligibility and calculation math. Calendar days are `YYYY-MM-DD` strings shifted with UTC arithmetic, so DST and leap years cannot change the sample. `suggested = ceil(max(S × D, M × 14) ÷ (14 × Q)) × Q` with `Q = 100` minor units and BigInt operands; unsafe or uneditable results return null instead of clamping. `AppSettings.budgetSuggestion` is an additive optional discriminated marker (`observing` / `offered` / `resolved`) — no new store, index or Dexie version. `claimBudgetSuggestion` atomically re-reads settings and evidence, writes `offered` once, and returns the only presentation payload. `saveSuggestedMonthlyBudget` rechecks offer identity, current target month, currency guard, competing positive budgets and an expense-evidence token before writing the month row and resolving the offer in one transaction. Amounts and drafts stay in memory.

### 8.2 Hare-Niemeyer Largest Remainder (`utils/mathAllocation.ts`)
Given parent cents `P` and child weights `w[i]` (derived from user percentages):

1. `quota[i] = P * w[i] / Σw`
2. `alloc[i] = floor(quota[i])`
3. `remainder[i] = quota[i] − alloc[i]`
4. `shortfall = P − Σ alloc`
5. Sort by `remainder` desc (tie-break: `orderIndex` asc), distribute `+1` cent to the first `shortfall` nodes.
6. **Guarantee:** `Σ alloc ≡ P` — zero-penny drift. Property tests assert this invariant across randomized inputs (I23).

### 8.3 Bottom-Up Tree Rollup
Post-order traversal: `Spent[node] = directSpend[node] + Σ Spent[child]`. Budget caps use ADR-001 envelope semantics: a node's own positive cap is its subtree cap; child caps are slices inside that cap; without an own cap, the parent total is the sum of child caps; over-allocation is flagged, never silently added. Powers Category Manager bars, Tree Graph rollup badges, and Report drill-downs from one shared computation in `useCategoryTree`.

### 8.4 Leaf Shortcut Indexer (`utils/leafShortcuts.ts`)
Score each leaf category from the trailing 50 logs:
```
score = 0.7 × normalizedFrequency(30d) + 0.3 × exp(−hoursSinceLastUse / 24)
```
Top 6 become quick-log chips (I15). Ties break by `orderIndex`. Recomputed reactively after each transaction write.

---

## 9. PWA & Offline Architecture

### 9.1 Build Configuration (`next.config.ts`)
```typescript
import type { NextConfig } from 'next';
import withSerwistInit from '@serwist/next';

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV === 'development',
  reloadOnOnline: true,
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'export',                    // I05 — removed only at Sprint 08
  experimental: {
    // CORRECTED (see §23 changelog, 2026-08-24): the top-level key is REJECTED by
    // next@15.5 ("Unrecognized key") — optimizePackageImports stays under
    // `experimental:` throughout 15.x. Source: Sprint-01 report deviation #2.
    optimizePackageImports: ['lucide-react', 'date-fns', 'motion'],
  },
};

export default withSerwist(nextConfig);
```

### 9.2 Service Worker Behavior (`src/app/sw.ts`)
- Pre-caches the full `__SW_MANIFEST` build output (app shell + chunks).
- `skipWaiting: false` + `clientsClaim: true` + `navigationPreload: true`.
- **RSC payload cache (I08):** requests with `request.destination === 'empty'` targeting `/_next/data/`, `*.rsc`, or `*.txt` use a `NetworkFirst` handler against cache `next-rsc-payloads` (max 120 entries, 30-day expiry). Without this, offline tab transitions white-screen.
- **Update flow (I24):** new worker waits → `PWAProvider` shows Sonner toast *"New version available"* → explicit tap posts `SKIP_WAITING` → `controllerchange` triggers a single guarded `location.reload()` (session-flag loop protection).

### 9.3 Manifest (`src/app/manifest.ts`)
`standalone`, `portrait`, `start_url: '/'`, background `#0F1412`, theme `#007AFF`, icons 192+512 (`maskable` + `any`). iOS additionally receives `apple-touch-icon` link metadata.

### 9.4 Storage Persistence Bootstrap (I09)
On first client mount: request `navigator.storage.persist()` once, then read `persisted()`.
- **Granted** → silent.
- **Denied / unsupported (common on iOS)** → one-time dismissible banner explaining data-eviction risk + enablement guidance; if `autoSnapshotEnabled`, a snapshot reminder fires every 14 days. Backup screen always displays `storage.estimate()` usage/quota.

### 9.5 Secure Context Requirement
Web Crypto, `crypto.randomUUID`, service workers, and installability all require HTTPS (or localhost). Any deployment not serving HTTPS is invalid by definition.

---

## 10. SSR Safety & Hydration Patterns

Even under static export, Next prerenders pages at build time. Therefore:

1. All database-touching components are `'use client'` and mount-guarded through a `ClientOnly` wrapper (render `null`/skeleton pre-mount) — prevents `indexedDB is not defined` during prerender (I06).
2. Currency/date rendering happens post-mount or with `suppressHydrationWarning` (I07). Locale is captured once client-side (`navigator.language`) into a module-scoped formatter factory.
3. Theme application: `data-theme` attribute set pre-paint by an inline head script reading localStorage to avoid flash-of-default-theme; React hydration reconciles afterward.
4. No module-scope `window`/`navigator` access anywhere outside files explicitly marked `*.client.ts`.

---

## 11. Directory & Codebase Architecture

```text
aura-spend/
├── public/
│   ├── favicon.ico
│   └── icons/                          # maskable 192/512 + apple-touch-icon
│                                       # (no mockups — stitch/ never ships; DEVOPS §1)
├── e2e/                                # Playwright specs (offline journeys, install, update flow)
├── src/
│   ├── app/
│   │   ├── (shell)/                    # persistent tab layout
│   │   │   ├── layout.tsx              # LiquidGlassTabBar + FAB host
│   │   │   ├── page.tsx                # Calendar Home (month ⇄ week toggle)
│   │   │   ├── ledger/page.tsx         # Transaction Ledger
│   │   │   ├── categories/page.tsx     # Category Manager
│   │   │   ├── categories/tree/page.tsx# Spatial Tree Graph
│   │   │   ├── reports/page.tsx        # Overview / Categories / Trends sub-tabs
│   │   │   └── settings/
│   │   │       ├── page.tsx            # Settings Main
│   │   │       ├── theme/page.tsx      # Theme & Accent Picker
│   │   │       └── backup/page.tsx     # Backup & Restore Vault
│   │   ├── print/report/[month]/page.tsx  # Print-to-PDF view (@media print)
│   │   ├── api/sync/route.ts           # Phase 2 only (inactive under export)
│   │   ├── layout.tsx                  # fonts, providers, theme bootstrap script
│   │   ├── manifest.ts
│   │   ├── sw.ts                       # Serwist worker
│   │   └── globals.css                 # Tailwind v4 @theme + Liquid Glass tokens
│   ├── components/
│   │   ├── common/                     # GlassCard, GlassButton, HairlineDivider, ClientOnly
│   │   ├── navigation/                 # LiquidGlassTabBar, FloatingActionButton
│   │   ├── calendar/                   # CalendarGrid, DayCell, SpendingHeatmap, WeekStrip
│   │   ├── drawers/                    # QuickLogDrawer, DayDetailDrawer, CategoryEditDrawer,
│   │   │                               #   BillDetailDrawer, NumpadKeypad, SmartLeafChips
│   │   ├── tree/                       # LinearTreeGraph, TreeNodeRow, BranchConnector
│   │   ├── charts/                     # DonutChart, GaugeArc, VelocityBars, CumulativeLine
│   │   ├── reports/                    # MetricCard, RankedCategoryList, LedgerRow
│   │   └── providers/                  # StorageProvider, PWAProvider, ThemeProvider
│   ├── hooks/
│   │   ├── useCalendarMatrix.ts
│   │   ├── useCategoryTree.ts
│   │   ├── useFinancialMath.ts
│   │   ├── useHapticFeedback.ts        # capability-detected ladder (§13)
│   │   └── usePrivacyShield.ts         # blur amounts + visibilitychange overlay
│   ├── services/
│   │   ├── storage/
│   │   │   ├── IExpenseRepository.ts
│   │   │   ├── DexieDatabase.ts
│   │   │   ├── DexieRepository.ts
│   │   │   ├── live.ts                 # reactive hook seam (I11)
│   │   │   └── SupabaseRepository.ts   # Phase 2 stub
│   │   ├── export/csvExporter.ts       # PapaParse + BOM
│   │   ├── export/printReport.ts       # opens print route, triggers window.print()
│   │   └── security/cryptoVault.ts     # PBKDF2 + AES-GCM envelope (§16)
│   ├── stores/
│   │   ├── useAppStore.ts              # activeDate, activeDrawer, subtreeFilter
│   │   └── useThemeStore.ts            # theme, accent, privacyShield
│   ├── lib/
│   │   └── cn.ts                       # clsx+tailwind-merge helper (as built — S01-T03)
│   ├── types/models.ts
│   └── utils/
│       ├── money.ts                    # parseAmountToCents / formatCents
│       ├── mathAllocation.ts           # Hare-Niemeyer
│       ├── leafShortcuts.ts            # scorer (§8.4)
│       └── validation.ts               # valibot schemas
├── next.config.ts                      # NOTE: no tailwind.config.ts (Tailwind v4 CSS-first)
├── tsconfig.json
├── vitest.config.ts
├── playwright.config.ts
└── package.json
```

---

## 12. Styling System — Tailwind CSS v4, CSS-First

No `tailwind.config.ts`. Design tokens live in `globals.css` using the v4 `@theme` directive, mapped onto the Liquid Glass custom properties so utilities like `bg-glass`, `text-primary`, `border-hairline` are generated automatically:

```css
/* src/app/globals.css */
@import "tailwindcss";

@theme inline {
  --color-canvas: var(--bg-canvas);
  --color-glass: var(--glass-surface);
  --color-glass-nested: var(--glass-surface-nested);
  --color-hairline: var(--hairline);
  --color-text-primary: var(--text-primary);
  --color-text-secondary: var(--text-secondary);
  --color-accent: var(--accent-primary);
  --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
}

:root[data-theme="aurora-sage"] {        /* Zen Biophilic */
  --bg-canvas: #0F1412;
  --glass-surface: rgba(28, 38, 34, 0.65);
  --glass-surface-nested: rgba(40, 54, 48, 0.75);
  --glass-border: rgba(127, 227, 181, 0.15);
  --glass-specular: linear-gradient(135deg, rgba(255,255,255,.4) 0%, rgba(127,227,181,.1) 40%, transparent 100%);
  --glass-blur: 20px;
  --glass-saturation: 160%;
  --hairline: rgba(255,255,255,0.08);
  --text-primary: #F0FDF4;
  --text-secondary: #86EFAC;
  --accent-primary: #007AFF;
  /* twilight-slate / frost-light (FIRST-BOOT DEFAULT per PRD FR-SET-07) / oled-black follow the same token shape — values per ../design/UI_DESIGN_SPEC */
}

.tabular { font-variant-numeric: tabular-nums; }        /* I16 */

.safe-bottom { padding-bottom: env(safe-area-inset-bottom); }

@media (prefers-reduced-transparency: reduce) {
  :root { --glass-blur: 0px; --glass-surface: var(--solid-equivalent); }
}
[data-reduce-transparency="true"] {                      /* manual setting wins too */
  --glass-blur: 0px;
}
```

**Rules recap:** glass classes exist only in `components/navigation`, `components/common/GlassCard` (sheet containers), and sticky headers (I18). Flat content uses solid fills + 1px hairlines only.

---

## 13. Haptics & Interaction Feedback Strategy

`navigator.vibrate` **does not exist on iOS Safari/WKWebView**. Feedback is therefore tiered and capability-detected at runtime (I17):

| Tier | Mechanism | Platforms | Trigger points |
| :--- | :--- | :--- | :--- |
| 1 | `navigator.vibrate(pattern)` — 8ms tick, 16ms commit, [10,30] error | Android Chromium only (feature-detect `typeof navigator.vibrate === 'function'`) | keypad keys, FAB tap, Quick-Log chip/leaf/explicit saves, toggles & intake/save errors, Ledger swipe reveal / edit save, TransactionEditSheet tap controls & delete confirm (all origins), bill paid/delete, overspend chip/cap/monthly-budget save, budget suggestion accept, vault wipe confirm |
| 2 | Spring press states via `motion`: scale 0.97 / opacity 0.9 on pointerdown, spring release | All platforms | every interactive element (honors `prefers-reduced-motion`) |
| 3 | Optional audio tick (WebAudio, ≤30ms, default OFF — plays even in silent mode: WebAudio cannot read the iOS silent switch; one-time Calendar idle prompt at 10 live expenses in `AudioTickPromptCard` via `#23`) | All | same as Tier 1 when enabled |

Master switch: `hapticFeedbackEnabled` (default ON) gates Tier 1 and Tier 3 simultaneously (`useHapticFeedback.ts`); Tier-2 visual press springs follow `prefers-reduced-motion` independently. Tier 1 silently no-ops where unsupported — code paths must never assume it fired.

---

## 14. Export Engines

### 14.1 CSV (`services/export/csvExporter.ts`)
- `Papa.unparse` over the current filtered ledger view; prepended UTF-8 BOM (`\uFEFF`) so Excel renders `₹/€/£` correctly.
- Filename: `aura-spend-export-YYYYMMDD-HHmm.csv`. Columns mirror the ledger (date, time, type, category path, note, tags, amount in major units with 2 decimals, vault `Currency` code at export time).

### 14.2 PDF — Print Pipeline (default)
1. Route `/print/report` (with query `?month=YYYY-MM`, defaulting to current month) renders a dedicated A4/Letter stylesheet view: header, KPI table, category breakdown, day-by-day ledger — all flat-material, tabular figures.
2. `printReport.ts` opens `/print/report?month=${monthIso}` (hidden iframe or new tab), awaits load, calls `window.print()`; user saves as PDF via the native dialog.
3. **Zero dependencies, perfect Unicode (₹ € £), matches on-screen typography, zero 404s under static export.**

### 14.3 Programmatic PDF (gated)
If Sprint 06 acceptance requires generating a `.pdf` Blob programmatically (e.g., for share-sheet integration), reopen ADR-10: adopt `jspdf` + `jspdf-autotable` **only with an embedded Unicode font subset** (NotoSans regular+bold, subset to used glyphs) and lazy-load it inside the backup route. Budget impact must be re-approved against §18.

---

## 15. SVG Chart Kit (`components/charts/*`)

Pure-function SVG components driven by plain-data props; total budget **≤3 KB gzipped** combined.

| Component | Visual | Interaction |
| :--- | :--- | :--- |
| `DonutChart` | stroke-dasharray segments around center-total label | active segment pullout (transform translate along bisector) synced with legend hover/tap |
| `GaugeArc` | 270° arc for burn-rate projection | threshold tick marks (75% amber, 100% coral) |
| `VelocityBars` | weekday vs weekend average pairs | tap bar → highlight peak-days list entry |
| `CumulativeLine` | MTD cumulative spend polyline vs dashed budget ceiling | touch scrubber showing date + running total |

Accessibility: every chart exposes `role="img"` + `aria-label` summary (e.g., *"August 2026: Food & Dining 42% of expenses"*) plus a visually-hidden data table fallback.

---

## 16. Vault Crypto Specification (`services/security/cryptoVault.ts`)

**Derivation:** PBKDF2-HMAC-SHA256, **600,000 iterations**, 16-byte random salt → 256-bit AES-GCM key.  
**Encryption:** AES-GCM, 96-bit random IV per encryption (never reused), default 128-bit tag.

Envelope written to disk (JSON):
```json
{
  "format": "auraspend-vault",
  "version": "4.0",
  "createdAt": "2026-08-22T10:00:00Z",
  "kdf": { "name": "PBKDF2", "hash": "SHA-256", "iterations": 600000, "salt": "<b64>" },
  "cipher": { "name": "AES-GCM", "bits": 256, "iv": "<b64>" },
  "ciphertext": "<b64>"
}
```

Flow: serialize `BackupSnapshotData` → valibot-validate → encrypt → download `.aura.json`. Restore: read file → decrypt (wrong password ⇒ `OperationError` ⇒ friendly message) → valibot-validate plaintext → confirm replace-all dialog → transactional write. Passwords are never stored, logged, or derivable from artifacts. Minimum password length 8 with strength meter.

---

## 17. Testing Strategy & Quality Gates

| Level | Tooling | Required coverage |
| :--- | :--- | :--- |
| Unit | Vitest | `money.ts` parse/format edge cases; `mathAllocation.ts` property tests (random weights × random budgets ⇒ exact-sum, deterministic); `leafShortcuts` scorer; calendar matrix generator (month boundaries, leap years) |
| Integration | Vitest + `fake-indexeddb` | `DexieRepository` CRUD, soft-delete tombstones, reparent integrity, daily-summary aggregation, snapshot create→wipe→restore round-trip incl. receipts |
| Component | RTL + user-event | quick-log 2-tap flow, keypad input constraints, heatmap band mapping, privacy shield blur |
| E2E | Playwright | cold boot offline (`context.setOffline(true)`): navigate all tabs, log expense, hard-reload ⇒ data persists; manifest/installability assertions; SW update-toast flow |
| Accessibility | axe-core | zero critical violations on all routes; focus traps verified on drawers |

**CI pipeline (every push):** typecheck → eslint → unit+integration → build with `size-limit` budgets (§18) → Playwright smoke (PR only) → axe scan artifact. Coverage gates per I23 fail the run.

---

## 18. Performance Budgets (CI-enforced, I21/I22)

| Metric | Budget |
| :--- | :--- |
| Initial JS, calendar route (gzip, incl. framework) | ≤ 215 KB (raised from 180 KB on 2026-10-09 — see §23) |
| Incremental JS, reports route (SVG chart kit) | ≤ 40 KB |
| Incremental JS, ledger route (virtualized groups, search/filter) | ≤ 55 KB |
| Incremental JS, export/print modules | ≤ 20 KB |
| LCP, mid-tier Android profile | < 2.5 s |
| Cold interactive | < 3.0 s mobile / < 1.5 s desktop |
| Perceived tab switch | < 100 ms, zero flicker (persistent shell) |
| INP | < 200 ms |
| Month-grid heatmap paint | within frame budget (31 cells, batched) |
| Scroll/gesture | 60 fps; no long tasks > 50 ms during scroll |

Enforcement: `size-limit` fails CI on breach; `@next/bundle-analyzer` report uploaded as artifact for triage.

---

## 19. Hosting & Deployment Matrix

| Phase | Target | Requirements |
| :--- | :--- | :--- |
| 1 | Any static CDN: Vercel, Cloudflare Pages, Netlify, GitHub Pages | HTTPS mandatory. `Cache-Control: immutable` on `/_next/static/*`; `no-cache` on `/sw.js` and HTML. GitHub Pages subpath needs `assetPrefix` + `basePath` configuration decided at scaffold time. |
| 2 | Node-capable host (Vercel recommended) | Remove `output: 'export'`; enables `/api/sync` Route Handlers, Server Actions, `@supabase/ssr` middleware cookie auth. Environment secrets (`SUPABASE_URL`, anon key) injected server-side where appropriate. |

RLS policies on Supabase remain the real security boundary in either topology; server code never becomes trusted with more than the client could do — it exists for cookie-based auth ergonomics and sync batching.

---

## 20. Phase 2 Cloud Sync Blueprint

```mermaid
sequenceDiagram
    participant U as User Action
    participant L as Local IndexedDB (Dexie)
    participant Q as Outbox Queue (IndexedDB)
    participant W as Sync Worker
    participant API as POST /api/sync
    participant DB as Supabase PostgreSQL

    U->>L: addTransaction(tx)  [syncStatus='pending_upload']
    L->>Q: enqueue mutation payload
    L-->>U: optimistic 0ms UI update

    alt online (or 'online' event fires)
        W->>Q: poll batch (<=50 mutations)
        W->>API: POST mutations + lastSyncCursor
        API->>DB: idempotent upserts
        Note over DB: ON CONFLICT (id) DO UPDATE<br/>WHERE excluded.version > table.version
        API-->>W: 200 { syncedIds, conflicts[], serverChanges[] }
        W->>L: mark synced / flag conflicts / apply serverChanges
    else offline
        W->>Q: retain until connectivity returns
    end
```

Key properties:
1. **Offline-first non-blocking writes** — local commit always precedes queueing (I20 survives into Phase 2).
2. **Idempotent, version-guarded upserts** — replays are safe; stale writes lose deterministically.
3. **Conflicts** surface as `syncStatus='conflict'` + a resolution sheet (keep mine / take theirs / keep both as duplicate).
4. **Schema parity** — UUIDv4 text PKs, integer-cent bigint columns, ISO timestamps map 1:1 from Dexie models (§5).
5. **Auth** — Supabase SSR cookie sessions via middleware; login is additive and never gates offline functionality.

---

## 21. Initialization Commands

```bash
# 1. Scaffold (explicit import alias — the codebase uses @/ paths everywhere)
#    PINNED @15: `@latest` now resolves Next 16, violating §3.1's 15.x mandate.
#    (Sprint-01 report deviation #1 — verified against next@15.5.23.)
npx create-next-app@15 aura-spend \
  --typescript --tailwind --app --src-dir --eslint --import-alias "@/*"

cd aura-spend

# 2. Runtime dependencies (Phase 1 complete set — no dead weight)
npm i dexie dexie-react-hooks zustand valibot date-fns \
      @serwist/next serwist clsx tailwind-merge vaul motion \
      lucide-react sonner papaparse

# 3. Engineering infrastructure
npm i -D vitest @vitest/coverage-v8 jsdom \
      @testing-library/react @testing-library/user-event @testing-library/jest-dom \
      fake-indexeddb @playwright/test axe-core \
      @types/papaparse @next/bundle-analyzer size-limit @size-limit/file

# 4. Gated / deferred installs — run ONLY at their sprint gate
#    Sprint 05 (if SVG kit insufficient): npm i recharts
#    Sprint 06 (if programmatic PDF required): npm i jspdf jspdf-autotable
#    Sprint 08: npm i @supabase/supabase-js @supabase/ssr

npm run dev
```

---

## 22. Summary Checklist for AI Agents & Engineers

1. Never import Dexie (or `getDatabase`) in presentation components → use `IExpenseRepository` / `services/storage/live.ts` hooks (I10/I11).
2. Never store floats → integer cents only; parse via `parseAmountToCents`, display via `formatCents` + `tabular` class (I01/I16).
3. Never touch `window`/`navigator`/indexedDB outside client boundaries → `'use client'` + `ClientOnly` (I06/I07).
4. Generate ids with `crypto.randomUUID()` only (I02).
5. Split budgets exclusively through the Hare-Niemeyer util (I03).
6. Store receipt media as Blob rows; base64 only inside exported snapshot JSON (I13).
7. Feature-detect haptics/persist/install and follow the degradation ladders (I09/I17).
8. Keep glass off flat content; isolate compositor layers (I18/I19).
9. Lazy-load charts/export modules inside their routes (I21).
10. Preserve the 2-tap fast path whenever logging UX evolves (I15).
11. Respect prompt-mode SW updates; no surprise reloads mid-log (I24).
12. Ship tests with the ticket — math utils demand 100% branch coverage (I23).

---

## 23. Cross-References & Changelog

| Document | Role |
| :--- | :--- |
| [`alpha/PRD.md`](./PRD.md) | Product scope, functional/non-functional requirements, QA matrix |
| [`alpha/adr/ADR-001-budget-model.md`](./adr/ADR-001-budget-model.md) | Unified budget model decision (issue #19) |
| [`../design/UI_DESIGN_SPEC.md`](../design/UI_DESIGN_SPEC.md) | Screen layouts, component anatomy, material physics (visual truth — ACTIVE) |
| [`../design/UI_VERIFICATION_CHECKLIST.md`](../design/UI_VERIFICATION_CHECKLIST.md) | QA audit methodology (ACTIVE) |
| [`alpha/roadmap/00_MASTER_ROADMAP.md`](./roadmap/00_MASTER_ROADMAP.md) + sprint files | Delivery sequencing (Sprints 01–08) |
| [`../stitch/manifest.json`](../stitch/manifest.json), `../stitch/design_system/*` | Prototype screens and design tokens |
| [`alpha/DEVOPS.md`](./DEVOPS.md) | Version control, CI/CD, container stance, security checklist |
| [`../archive/NEXTJS_ARCHITECTURE_SPEC_v3.1.md`](../archive/NEXTJS_ARCHITECTURE_SPEC_v3.1.md) | Superseded predecessor (frozen history) |
| [`../archive/TECH_STACK_SPEC_Vite_v2.1_RETIRED.md`](../archive/TECH_STACK_SPEC_Vite_v2.1_RETIRED.md) | **Retired — Vite-based; excluded by product decision** |

**v4.0-alpha changelog:** see §0.1 amendment table (A1–A15) and ADR register (§2). Subsequent changes append here with date + rationale.

- **2026-08-23:** §11 removed `public/mockups/` — prototype assets live only in `../stitch/` and must never enter build output (policy: [`DEVOPS.md`](./DEVOPS.md) §1). Registered [`DEVOPS.md`](./DEVOPS.md) as the process authority.
- **2026-08-23 (repo restructure):** legacy documents relocated to `../archive/` with version-suffixed filenames; active design references moved to `../design/`; `stitch/` untouched; all registry paths above updated accordingly.
- **2026-08-24 (post–Sprint-01 corrections, from `roadmap/reports/SPRINT_01_REPORT.md`):**
  1. **A15 reverted** — §9.1 snippet moved `optimizePackageImports` back under `experimental:`; top-level key is rejected by next@15.5.23 (report deviation #2).
  2. **§21 scaffold command pinned to `create-next-app@15`** — `@latest` resolves Next 16, violating §3.1 (deviation #1).
  3. **§11 tree aligned to built reality** — `cn.ts` lives at `src/lib/cn.ts`, not `utils/` (deviation #3).
  4. **ThemeMode/AccentColor canonical home** documented as `src/types/theme.ts`, with consolidation guidance added to Sprint-02 T01 (deviation #4).
- **2026-09-06 (review/post-s07-integration):** merged `feature/expert-strategy-roadmap` (KPI burn allowance, week milestones, anchor UI reverted per F1) and `fix/ui-polish-pwa-flow` (reworked: save-button/state duplication dropped, `cart`/`bag` aliases restored as documented `ALIASES`, icon list kept with drift-guard test). Interface unchanged; no new dependencies.
- **2026-09-06 (review integration):** icon registry kept at 33 curated keys + legacy `cart`/`bag` aliases with drift-guard test (`categoryIcons.test.ts`); ledger toolbar exports via the print/PDF pipeline anchored to the active date filter (static `openPrintReport` import — papaparse never enters the route); Day Detail sheet links to `/ledger` (FR-DAY-04/FR-LDG-05). Contextual FABs (categories create, reports ledger shortcut) reuse the shared `FloatingActionButton` chrome via props; no new dependencies; no schema changes.
- **2026-09-06 (ledger/categories/calendar polish):** print route accepts `q/type/cat/from/to` and renders the filtered view grouped by day with subtotals (`filterLedgerTransactions` + `groupTransactionsByDay` reused); ledger Export passes the live filter set; categories month stepper shares the `activeMonth` store coordinate (FR-CAT-07); calendar month nav restyled to the shared pill chrome. No new dependencies; no schema changes.
- **2026-08-26 (S04 interface extension):** §7 `IExpenseRepository` gained `countCategoryTransactions(id)` and `reassignCategoryTransactions(from, to)` — the guard-parity delete flow completing PRD FR-CAT-04/A12. Implemented in Dexie and the (since-retired) S01 stub so no consumer could compile against a partial engine. No dependency change — no ADR required per DEVOPS §8.1. Also: the curated icon registry (`lib/categoryIcons.ts`) is the documented UNION of the S03 badge vocabulary (15 keys, `categoryIcon()`) and S04 editor-grid vocabulary (12 keys, `resolveCategoryIcon()`/`CATEGORY_ICON_IDS`) — both APIs exported from one tree-shaken source.
- **2026-08-25 (schema evolution v2 — S03-T12):** §6 Dexie schema gained an additive `this.version(2)` block introducing the `bills` store (`id, nextDueDate, isActive, syncStatus`) backing the new `BillDefinition` model (§5) for recurring definitions (PRD FR-BILL-01..03). The shipped v1 block is byte-identical to the Sprint-02 release; existing installs upgrade in place and fresh installs open at v2 directly (upgrade-path tests in `DexieBills.test.ts`). Rationale: bill projections and Mark-Paid materialization require a durable definition source; a Phase-2 outbox remains reserved for a future version per I04's forward-only protocol. Also adds the additive optional `Transaction.billId?: UUID` (§5) linking materialized occurrences back to their definition — old snapshots validate unchanged (absence tolerated by the strict schema).
- **2026-08-27 (GATE G1 — S05-T08):** **PASS** — custom SVG chart kit sufficient (reports incremental 11.37 KB ≤40 KB, kit ~3.4 KB gzip combined, 26× smaller than Recharts). No dependency added; ADR-09/16 **Keep**; §18 budgets hold. Gate report: `alpha/roadmap/reports/SPRINT_05_GATE_G1.md`. Amendment A16 in §0.1.
- **2026-08-27 (GATE G2 — S06-T11):** **PASS** — `@media print` A4 pipeline (`/print/report?month=YYYY-MM`) sufficient for multi-currency statements with 100% native Unicode fidelity (₹, €, £, $). No external PDF generator (`jspdf`/`pdfmake`) required; bundle budget preserved intact (0 KB JS added vs ~85 KB gzip for jsPDF). Gate report: `alpha/roadmap/reports/SPRINT_06_GATE_G2_G5.md`.
- **2026-08-27 (GATE G5 — S06-T11):** **PASS** — Raw binary Blob storage in `receiptBlobs` store retained with native browser image decoding and clean fallback badges. Client-side WASM transcoding (`libheif-js` ~1.2 MB) rejected to preserve memory, instant capture performance, and mobile battery life. Gate report: `alpha/roadmap/reports/SPRINT_06_GATE_G2_G5.md`.
- **2026-08-28 (S06 print route static export architecture):** §14.2 print pipeline route standardized on single static page `/print/report` reading `?month=YYYY-MM` via `useSearchParams()` instead of dynamic path segment `[month]`. Rationale: under Phase 1 `output: 'export'` (I05), path segments require static parameter pre-generation which 404s on non-enumerated months; the query parameter pattern enables 100% universal arbitrary-month rendering (1970–2099+) on any static host with exactly 1 pre-rendered static page.
- **2026-09-07 (RC6-02 first-boot defaults, PRD FR-SET-07):** fresh-install defaults are Frost Light theme + emerald accent + fixed INR currency (`DEFAULT_APP_SETTINGS`, `DEFAULT_THEME`, legacy-migration fill). Stored user preferences are never migrated; transient pre-hydration `?? "USD"` fallbacks unchanged. PRD §11.3 palette table updated (Frost Light default, emerald accent default). `StorageProvider` boot-seeds the singleton on first engine touch — previously nothing seeded until the user changed a setting, so fresh installs showed fallback currency app-wide; post-paint dynamic import keeps the I21 initial-graph budget intact.
- **2026-10-06 (Premium-UX P0 trust & consistency, branch `feat/premium-ux-p0`, uncommitted):** 4 additive v2 themes (porcelain/sandstone/evergreen/midnight, §5.1 accent roles, AA fills, heat-ramp v2 + over ring; legacy themes frozen); contrast test parses real `globals.css` (8 themes × 4 accents); Quick-Log opens on today + save toast with Undo (`lib/saveWithUndo.ts`); KPI always as-of-today; calm over-budget copy (`₹X over/left`); accurate vault privacy copy + lucide-for-emoji swap with `copy-guards.test.ts`; truthful theme previews; per-theme `theme-color` + manifest background `#F2F2F7`; shared `--content-clearance` bottom inset on all 7 route containers; tier-1 haptics on bill-paid/destructive-confirms/FAB with vibrate-spy tests; `hydration.spec.ts` (zero first-boot errors) + `visual-baseline.spec.ts` (`@visual`, fixed 2026-08 × 8 themes = 40 artifacts). No new dependencies; no schema changes.
- **2026-09-08 (RC6-03–RC6-08 header/design-consistency batch, branch `feat/rc6-header-unification`):** shared `PageHeader` (Title → full-width stepper → tabs) conforms Calendar/Categories/Reports with DOM-order tests; shared `SegmentedTabs` (compact metrics) unifies Month/Week, List/Tree and Overview/Categories/Trends with a cross-route equal-height E2E; steppers gain `p-1 shadow-sm` depth, Search/Export trail as twin pills, Categories search collapses behind a header icon; KPI card boots collapsed (persisted toggle), caption left + 44pt collapse bottom-right; Reports Overview gains a pace-verdict projection card; donut selection shows amount + share in the hole with the full name in an HTML caption (fixes ring overlap); week DayTimeline mirrors the drawer ledger link. Compact chevron/tab metrics per product direction. No schema changes; no new dependencies; no blurred surfaces (Two-Material audit green).
- **2026-10-08 (Premium-UX P1 signature moments, tickets P1-01–P1-10, branch `feat/premium-ux-p1-v2`, unpushed; decisions D2/D4/D5/D7 resolved, D3 deferred — PRD A18):** `lib/motion.ts` + `--dur-*/--ease-*` tokens (guard test bans spring literals elsewhere); `<Money>` display component (`formatToParts` split, `auto` hides `.00`, `exact` in ledger/drawers, U+2212, exact-amount sr-only + `srCents` override so screen readers get final values during rolls); data-viz palette (`--viz-1…8` at equal OKLCH lightness in v2 themes only, donut rank-mapping + dimming, velocity fills) with `@media (color-gamut: p3)` oklch boost block; `--accent-ink` roles per theme × accent (contrast-tested ≥4.5:1); segmented control (neutral track + raised card thumb in v2, frozen pill in legacy), today disc + selected-day ring (v2); `useRollingNumber` (rAF integer-cent 320 ms ease-out, mount-exact) driving KPI figures; log→land receive pulse (`lastLoggedAt` store stamp, `data-just-logged`, transform-only bloom); `usePeriodNav` one-swipe model (View Transitions with CSS slide-in fallback, sync commit, month-only chevrons); heatmap bloom (`(row+col)×12 ms` mount-only stagger); 3-step onboarding (budget keypad → theme live preview → category choice) with `onboardingCompletedAt` flag, seed-once starter taxonomy (`taxonomySeededAt` marker, never reseeds deletions) and Quick-Log `prefillCategoryId`; calm `EmptyState` family (ledger true-empty, trends <3 lock with never-locked pace navigator, categories zero-spend banner, no-budget ghost card reopening onboarding, timeline icon); drawer host moved from calendar-only to the shell layout as `AppDrawers` (fixes dead "Log expense" CTAs on every route); Quick-Log polish (sentence-case two-line chips, medium keys, 120 ms digit enter/exit, invalid shake). No new dependencies. No Dexie version bump: `onboardingCompletedAt`/`taxonomySeededAt` are additive optional record fields (old rows validate untouched); `IExpenseRepository` gained `countTransactions`/`countBudgets` (Supabase seam intact). Size gate: reports ~49.5/40KB (Dexie chunk attribution, pre-existing on `main`) deferred as issue #5 with an honest CI gate (`fix(ci)` PR #6: pipefail, hermetic builds, fail-closed manifest validation); currency picker deferred to a later owner plan.
- **2026-10-09 (P1-11 close-out + calendar budget A19, branch `feat/premium-ux-p1-v2`, unpushed):** §18 calendar initial-JS budget raised 180 KB → **215 KB** (measured 209.8 KB; PRD §8.1 + `.size-limit.mjs` + roadmap §9 updated together). Interim headroom per owner sign-off — **issue #5 stays OPEN** for the structural product fix (share Dexie into the shell baseline, option (a) in `alpha/ISSUE_05_SIZE_GATE.md`); the gate still fails loudly past the new cap. P1-11 also landed: `scripts/generate-splash.mjs` (8 iOS splashes + 2 manifest screenshots), transient `OfflinePill` (X + 10 s auto-hide), SW lie-fi guard (`networkTimeoutSeconds` 8 s navigate / 5 s static), neutral static launch chrome (`#F2F2F7`, runtime retint unchanged). D3 resolved system-only → P1-12 closed with no work. No new dependencies; no schema changes.
- **2026-10-20 (issue #28 currency re-denomination, model a):** approved by the owner after a four-model decision memo. `AppSettings.currencyCode` remains the single vault denomination; a switch to a different code now requires an explicit owner-supplied rate, shows exact before/after counts and totals, and rewrites every amount-bearing row (transactions incl. tombstones, category caps, monthly budgets, bills) in one atomic IndexedDB transaction, recording `AppSettings.lastCurrencyConversion`. New money-doorway helpers `parseCurrencyRate`/`convertCents` use BigInt pairs and half-up rounding, never float parsing. Zero-amount vaults switch without a rate. No Dexie version bump (additive-optional audit field, I04); no new dependencies. PRD FR-SET-03 amended in place; UI in `CurrencySelectSheet`; CSV exports now carry a `Currency` column.
- **2026-10-20 (issue #19, ADR-001 budget model):** owner accepted the month-primary ceiling model. The month budget is the only "over budget" truth; category caps are optional soft sub-envelopes, roll up as envelopes (own cap wins; child caps are slices), and zero/missing means uncapped. Over-allocation is a warning, not a block. No schema change or Dexie version bump. Docs-only here; #14 implements the semantic migration and copy/tests; #10/#12/#13/#18 are rescoped against the model.
- **2026-10-21 (issue #14, local implementation):** category rollups now use envelopes; month and category states distinguish at-limit from actual over, and forecasts say projected over. Month management shares the lazy budget sheet. Allocation warnings use effective child/root targets without changing saved values. The optional `budgetModelNoticeDismissedAt` settings timestamp records notice dismissal and survives snapshots without an indexed-store change. Tests and gates remain unrun pending owner authorization.

- **2026-10-21 (issue #13, owner-approved):** Replace the three-step first-run sheet with a calendar invitation and reuse normal QuickLog. `AppSettings.currencyConfirmedAt` is an optional validated timestamp, separate from `onboardingCompletedAt`; no store or Dexie version change. Shared currency entry gating uses the repository summary, including tombstones and all financial entity families, and the existing atomic currency picker. The first expense stamps welcome completion in its transaction. Uncapped heat bands stay neutral; the KPI opens the visible month budget editor.
- **2026-10-21 (issue #18, local implementation; verification update 2026-10-22):** One optional month-budget suggestion per vault lifetime, offered from 14 complete local days of actual expense. `AppSettings.budgetSuggestion` is an additive optional validated marker; no store or Dexie version change. Claim, conditional save, resolution and manual-budget suppression are atomic repository operations, and restores preserve a consumed marker from either settings row (a resolved outcome from either side wins over a stale `offered` marker). A positive manual budget writes the suppression marker even before observation starts, so clearing it later cannot unlock the offer. Exact BigInt rounding in `utils/budgetSuggestion.ts`; the card is dynamically imported inside Month view, keeps amounts/drafts in memory, and confirms a successful save with haptic commit plus the standard toast. Month-view hydration restores the viewed month with day clamping; Week view keeps its selected date authoritative. The owner reports tests, build and e2e PASS after a clean rebuild; size is calendar 173.13/215 PASS, reports 51.83/40 FAIL, ledger 57.55/55 FAIL, print 5.10/20 PASS gzip kB. Independent final source review found no blockers; existing app-build-manifest has 14 entries and Playwright metadata says passed. No gates were rerun for closeout; exact run counts and committed-head runtime proof remain unavailable. Size failures are tracked in issue #5; no push or main merge.
- **2026-12-02 (issue #56, starter taxonomy install):** `ensureSeedTaxonomy` keeps the existing fresh and adopt paths. The fresh path calls `IExpenseRepository.seedStarterTaxonomy` to commit six parents, four children, and `taxonomySeededAt` in one IndexedDB transaction. The transaction re-reads the marker to prevent duplicate installs when tabs start together. If the transaction aborts, none of its writes persist. The marker prevents reseeding after deletion. The fix leaves the category sets in already-partial vaults unchanged. The marker write shares the settings merge and validation with `updateSettings`. The schema and Dexie version stay the same. Merged as `8c248f1` through PR #58.
- **2026-12-02 (issue #57, Dependabot #59/#60, and Issue #56 soak):** PR #60 at `b69a10a` closed issue #57 by adding `aura-spend/scripts/select-e2e-shard-artifacts.mjs`, which selects the latest shard artifact per shard up to the current run attempt and requires it to be non-expired. PR #61 at `a017284` for alert #59 updated `cross-spawn` from `7.0.6` to `7.1.2`. PR #62 at `effbb6d` for alert #60 updated `ws` from `7.5.13` to hoisted `7.5.14`. Both dependency fixes changed only `aura-spend/package-lock.json`, left `package.json`, overrides, runtime dependencies, and ADR entries unchanged, and cleared all open Dependabot alerts. On `effbb6d`, `npm run analyze` built a 14-entry static export passing all four size budgets, and `e2e/list-polish.spec.ts --repeat-each=3` passed 21 of 21 with zero retries against that export.
- **2026-12-03 (issue #26 alignment):** Updated §13 trigger inventory to reflect actual `useHapticFeedback` callers on `origin/main`, and clarified that `hapticFeedbackEnabled` gates Tier 1 and Tier 3 while Tier-2 press springs honor `prefers-reduced-motion`.
- **2026-12-04 (issues #17, #26, #27, and #5/#11/#18/#21 closeout):** PR #64 (`6e17075`, `#17`) added cached UTC-safe `Intl.DateTimeFormat` helpers (`chartDate.ts`) and consistent `"No spend"` tooltips across Trends charts while keeping `VelocityBars`, `DonutChart`, and `ChartA11y` unchanged. PR #65 (`7427f0d`, `#26`) standardized `alpha/DEVICE_GATE_TEMPLATE.md` and aligned `useHapticFeedback` documentation. PR #66 (`d6d199d`, `#27`) replaced the `CategoryEditDrawer` icon grid with a 2-row horizontal radiogroup, added the visible `selected-icon-label` badge, compacted mobile layout so `drawer-cap` stays visible at `390x844` with `44x44` targets preserved, and deferred New-mode `#cat-name` focus until `slideFromBottom` settles. All three PRs passed green CI, the owner reported that the device check passed, and the owner authorized closing issues `#17`, `#26`, `#27`, `#5`, `#11`, `#18`, and `#21` after an audit of `main@d6d199d`.
- **2026-12-04 (issue #23 one-time audio tick prompt):** Added additive optional `AppSettings.audioTickPrompt` (`enabled` / `never` / `settings` + `decidedAt`, no Dexie version bump per I04) with `restoreFromSnapshot` preservation, bounded `hasLiveExpenseCountAtLeast(10)` probe (`IExpenseRepository` + `live.ts`), direct gesture `previewAudioTick()` unlock in `useHapticFeedback`, Settings toggle sync, and dynamically imported `AudioTickPromptCard` in `CalendarHome` (strictly idle, never in Quick-Log or onboarding, yields to offered `BudgetSuggestionCard`, session-only `Not now` snooze, silent-mode honesty copy).
- **2026-12-07 (issue #20 threshold-gated large-amount Quick-Log confirmation):** Added additive optional `AppSettings.largeAmountConfirmThresholdCents` (`0..99_999_999_999`, absent = currency-aware default `₹10,000` INR / `200` major units USD/EUR/GBP, `0` = disabled; no Dexie version bump per I04) and isolated pure helpers in `src/utils/largeAmountConfirm.ts` (keeping `money.ts` unchanged and Calendar initial JS untouched). Below-threshold Quick-Log saves stay identical (I15); amounts `>=` the active threshold prompt inline inside `QuickLogDrawer` (`SheetShell` single-dialog/I19 with `onEscapeKeyDown` and `Back to edit` focus restore). `DexieRepository.switchEmptyVaultCurrency` resets custom non-zero thresholds to unset while keeping `0`; `convertVaultCurrency` converts positive custom thresholds atomically via `prepareCurrencyConverter` (clamping tiny positives to `1` minor unit and aborting on overflow); `restoreFromSnapshot` adopts the backup's threshold; `/settings` Preferences adds an inline threshold editor (`Save`, `Never ask (0)`, `Reset to default`).
- **2026-12-07 (issue #22 remove per-row action columns on Month/Week day lists):** Removed `DayTransactionDeleteAction` (along with unused `buildTransactionCopyText`) from Month `DayDetailDrawer` and Week `DayTimeline` so rows act solely as full-width (`min-h-11`) tap-through targets to `TransactionEditSheet`, where two-step delete and the 5-second Undo toast remain. Week keeps its single header copy button (`timeline-copy-day`); Month keeps header copy (`copy-day-summary`) and conditional `day-snap-toggle` when `snappable` (P2-03 AT parity). No schema or Dexie version change.
