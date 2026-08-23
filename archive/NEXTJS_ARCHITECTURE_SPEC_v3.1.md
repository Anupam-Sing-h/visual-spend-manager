# Next.js Technical Stack Specification & Master Architecture Blueprint (v3.1 - Optimized)

**Project Name:** AuraSpend (Calendar-Centric Personal Expense Management App)  
**Target Platform:** Mobile-First Offline PWA / Responsive Web App (iOS/Android Mobile Optimized to Desktop)  
**Architecture:** Phase 1: Static Export Next.js (100% Offline SPA) -> Phase 2: Next.js Hybrid Cloud (Supabase PostgreSQL / Next.js Server Actions)  
**Document Purpose:** Definitive technical specification, architectural decision record (ADR), and strict implementation blueprint for software engineers and AI coding agents.

---

## 1. Executive Architecture Overview

```mermaid
graph TD
    subgraph Client Presentation & Touch Layer ["Client UI & Presentation Layer ('use client')"]
        NextPage[Next.js 15 App Router - Persistent Shell]
        Tailwind[Tailwind CSS v4 + Liquid Glass Tokens]
        Vaul[Vaul - Native Touch Bottom Drawers]
        Framer[Framer Motion - Tree & Calendar Physics]
        Recharts[Recharts - Category Drill-Downs]
        Sonner[Sonner - Stacked Glassmorphic Toasts]
    end

    subgraph Client State & Math Engine ["Client Computation & Domain Logic"]
        Zustand[Zustand - Ephemeral UI & Filter State]
        DateFns[date-fns v4 - Calendar Matrix Engine]
        CurrencyJS[currency.js - Integer Cent Math Engine]
        MathUtil[Hare-Niemeyer Budget Remainder Engine]
        Valibot[Valibot - Schema Validation Engine]
        LeafIndexer[Leaf Shortcut Fast-Path Indexer]
    end

    subgraph Storage Adapter Layer ["Storage Adapter Layer (Repository Pattern)"]
        RepoContract[IExpenseRepository Contract]
        DexieImpl[DexieIndexedDBRepository - Active Local Engine]
        SupabaseImpl[SupabaseCloudRepository - Phase 2 Engine]
    end

    subgraph Local Persistence & PWA Engine ["Local Offline Engine & Service Worker"]
        IDB[(IndexedDB Local Storage via Dexie.js v4)]
        SerwistSW[Serwist Next.js Service Worker - RSC Payload Caching]
        Backups[AES-GCM / JSON Backup Vault]
    end

    subgraph Future Cloud Sync Engine ["Phase 2 Cloud & Server Layer (Supabase)"]
        RouteHandlers[Next.js Route Handlers / Server Actions]
        SupabaseAuth[Supabase SSR Auth Engine]
        CloudDB[(Supabase PostgreSQL Database)]
    end

    NextPage --> Zustand
    NextPage --> Vaul
    NextPage --> Framer
    NextPage --> Recharts
    Zustand --> CurrencyJS
    Zustand --> DateFns
    Zustand --> LeafIndexer
    Zustand --> RepoContract
    RepoContract --> DexieImpl
    DexieImpl --> IDB
    IDB --> Backups
    SerwistSW --> NextPage
    RepoContract -.->|Phase 2 Sync| SupabaseImpl
    SupabaseImpl -.-> RouteHandlers
    RouteHandlers -.-> SupabaseAuth
    SupabaseAuth -.-> CloudDB
```

---

## 2. Complete Technology Stack & Dependencies

### 2.1 Core Framework & PWA Engine
- **Framework:** `Next.js 15` (App Router) + `React 19` + `TypeScript` (Strict Mode, 100% type safety).
- **PWA Service Worker:** `@serwist/next` and `@serwist/sw` (The modern, high-performance Workbox successor built specifically for Next.js App Router and React 19).
- **App Manifest:** Dynamic Next.js metadata manifest (`app/manifest.ts`) supporting maskable icons, standalone display, and theme colors.

### 2.2 Local Persistence, State & Security
- **Local Database:** `dexie` (v4) & `dexie-react-hooks` (High-performance IndexedDB wrapper with reactive queries, compound indexes, and versioned schema migrations).
- **Client State:** `zustand` (Lightweight, boilerplate-free state for active calendar dates, drawer sheets, theme selection, and filter trees).
- **Schema Validation:** `valibot` (Ultra-lightweight 0.8KB validator for transaction inputs, category updates, and JSON backup vault verification).
- **ID Generation:** `uuid` (UUIDv4 for all primary keys to guarantee 100% collision-free future cloud replication).
- **Client Encryption:** Web Crypto API (`AES-GCM` 256-bit) for optional password-encrypted JSON backup vaults.

### 2.3 Financial Math, Hierarchy & Date Utilities
- **Financial Math Engine:** `currency.js` (Guarantees zero floating-point arithmetic drift; all calculations occur strictly in integer cents).
- **Budget Allocation Algorithm:** Custom **Largest Remainder Method (Hare-Niemeyer Algorithm)** to eliminate 1-cent rounding losses across tree splits.
- **Calendar Engine:** `date-fns` v4 (Immutable date arithmetic for 7-column calendar matrix generation and payday cycle alignment).

### 2.4 UI, Liquid Glass & Animations
- **Styling:** `tailwindcss` with CSS custom properties for dynamic multi-theme Liquid Glass tokens (`Aurora Sage`, `Twilight Slate`, `Frost Light`, `OLED Black`).
- **Touch Drawers & Modals:** `vaul` (Native iOS spring-physics gesture sheets for Day Details, Logging, and Category Editing).
- **Animations:** `framer-motion` (Fluid calendar view switching, collapsible linear tree expansion, and haptic-style tap physics).
- **Icons:** `lucide-react` (Crisp 1.5px stroke vector icons matching Apple Human Interface Guidelines).
- **Toasts:** `sonner` (Glassmorphic stacked toast notifications for non-disruptive feedback).
- **Haptic Engine:** Native Web Vibration API (`navigator.vibrate`) with custom tactile feedback rhythms.

### 2.5 Analytics, Visualizations & Data Export
- **Charts:** `recharts` (Responsive SVG category donuts, spending trend line charts, and weekday vs. weekend velocity curves).
- **PDF Report Engine:** `jspdf` + `jspdf-autotable` (100% client-side, offline in-browser financial report generator).
- **CSV Data Engine:** `papaparse` (High-speed in-browser CSV parsing and export).

### 2.6 Phase 2 Cloud Migration Suite (Supabase)
- **Cloud Client:** `@supabase/supabase-js` + `@supabase/ssr` (Next.js App Router cookie-based authentication and secure Server Action database sync).

---

## 3. Strict Engineering Invariants (Mandatory for AI Agents & Engineers)

All code developed for AuraSpend in Next.js **must strictly comply with these 12 non-negotiable architectural rules**:

```
+---------------------------------------------------------------------------------------------------+
|                                 STRICT NEXT.JS ENGINEERING INVARIANTS                             |
+----+-----------------------------------+----------------------------------------------------------+
| 1  | Phase 1: Static Export Mandate    | MUST enforce `output: 'export'` in next.config.ts for    |
|    | (Zero SSR & SPA Compilation)      | Phase 1. Ensures true SPA offline routing & avoids SSR   |
|    |                                   | IndexedDB crashes. Removed only in Phase 2 Cloud Sync.   |
+----+-----------------------------------+----------------------------------------------------------+
| 2  | RSC Payload Caching (Service Wkr) | The Service Worker MUST explicitly cache Next.js .txt &  |
|    | (Flawless Offline Navigation)     | .rsc payloads. If missed, offline page transitions fail. |
+----+-----------------------------------+----------------------------------------------------------+
| 3  | SSR-Safe Client Boundary          | Dexie, window, navigator, and IndexedDB must NEVER run   |
|    | (No Build-Time Hydration Crashes) | during build rendering. Use 'use client' + ClientOnly.   |
+----+-----------------------------------+----------------------------------------------------------+
| 4  | Integer Cents Rule                | NEVER store floats (e.g. 24.50) in DB or state. Store as |
|    | (Zero Floating Points in DB)      | Integer Cents (2450). Convert ONLY at final UI display.  |
+----+-----------------------------------+----------------------------------------------------------+
| 5  | Hydration-Proof Formatters        | Format currency and dates inside dedicated client-side   |
|    | (Zero Timezone/Locale Mismatch)   | components or with suppressHydrationWarning attributes.  |
+----+-----------------------------------+----------------------------------------------------------+
| 6  | UUIDv4 Primary Keys               | Every record MUST generate a client UUIDv4 string.       |
|    | (Collision-Free Sync Keys)        | NEVER use auto-increment numeric database IDs.           |
+----+-----------------------------------+----------------------------------------------------------+
| 7  | Storage Repository Pattern        | UI components MUST NEVER import Dexie or Supabase direct.|
|    | (Decoupled Storage Engine)        | All data access MUST go through IExpenseRepository.      |
+----+-----------------------------------+----------------------------------------------------------+
| 8  | Persistent Tab Shell              | Main navigation tabs (Calendar, Ledger, Reports, etc.)   |
|    | (Zero Route Flickering)           | must switch instantly without unmounting or route lag.   |
+----+-----------------------------------+----------------------------------------------------------+
| 9  | iOS Storage Lock                  | Call navigator.storage.persist() on bootstrap to prevent |
|    | (Eviction Prevention)             | Safari/WebKit from purging IndexedDB after 7 days.       |
+----+-----------------------------------+----------------------------------------------------------+
| 10 | 100% Offline-First Execution      | App MUST boot and function 100% without network access.  |
|    | (Zero Server Dependency)          | No server call can block UI rendering or data logging.   |
+----+-----------------------------------+----------------------------------------------------------+
| 11 | GPU Layer Isolation for Glass     | Apply transform: translateZ(0) and contain: paint on all |
|    | (60fps Liquid Glass Rendering)    | glass layers to prevent heavy mobile composite repaints. |
+----+-----------------------------------+----------------------------------------------------------+
| 12 | 2-Tap Quick Logging Rule          | Dynamic leaf shortcut indexer must expose top 6 leaf     |
|    | (Leaf Shortcut Fast-Path)         | categories as 1-tap chips in the quick-log drawer.       |
+----+-----------------------------------+----------------------------------------------------------+
```

---

## 4. TypeScript Domain Models

```typescript
// src/types/models.ts

export type UUID = string;
export type Cents = number; // $24.50 is stored strictly as 2450

export type SyncStatus = 'local_only' | 'pending_upload' | 'synced' | 'conflict';

/**
 * Base Entity contract ensuring seamless bi-directional cloud sync
 */
export interface BaseEntity {
  id: UUID;
  createdAt: string; // ISO 8601 UTC string
  updatedAt: string; // ISO 8601 UTC string
  isDeleted: boolean; // Soft-delete flag for cloud tombstone replication
  syncStatus: SyncStatus;
  version: number; // Monotonic revision counter for optimistic conflict resolution
}

/**
 * Two-Tier & N-Tier Category Node Model
 */
export interface CategoryNode extends BaseEntity {
  name: string;
  icon: string; // Lucide icon identifier (e.g., 'utensils', 'coffee')
  colorHex: string; // Accent color hex
  parentId: UUID | null; // null represents Root parent category
  orderIndex: number; // Order index within the parent container
  monthlyBudgetCapCents?: Cents; // Optional budget limit allocated to this node
  isArchived?: boolean; // Archived categories remain in historical ledger reports
}

/**
 * In-Memory Hydrated Category Tree Item
 */
export interface CategoryTreeItem extends CategoryNode {
  depth: number;
  path: string; // e.g., "Food & Dining > Cafes & Coffee"
  children: CategoryTreeItem[];
  totalMonthlySpentCents: Cents; // Real-time bottom-up aggregated spend
  totalBudgetCapCents: Cents; // Real-time aggregated budget cap
}

export type TransactionType = 'expense' | 'income' | 'transfer';

export interface Transaction extends BaseEntity {
  amountCents: Cents; // Strictly integer cents
  type: TransactionType;
  date: string; // YYYY-MM-DD (Indexed for O(1) date lookups)
  time?: string; // HH:mm
  categoryId: UUID; // Foreign key referencing CategoryNode
  note?: string;
  tags?: string[];
  isRecurring: boolean;
  recurringFrequency?: 'weekly' | 'monthly' | 'yearly';
  receiptPhotoUri?: string; // Base64 or Blob URI stored locally
}

export interface MonthlyBudgetConfig extends BaseEntity {
  monthYear: string; // YYYY-MM (e.g., '2026-08')
  totalBudgetCapCents: Cents; // Total monthly limit
  dailyBurnCapCents?: Cents; // Calibrated daily limit for calendar heatmap
  paydayStartDay?: number; // 1 to 31 (Default 1)
}

export type ThemeMode = 'aurora-sage' | 'twilight-slate' | 'frost-light' | 'oled-black';
export type AccentColor = 'emerald' | 'violet' | 'cyan' | 'amber';

export interface AppSettings {
  theme: ThemeMode;
  accentColor: AccentColor;
  currencyCode: string; // 'USD', 'EUR', 'GBP', 'INR'
  currencySymbol: string; // '$', '€', '£', '₹'
  autoSnapshotEnabled: boolean;
  lastSnapshotDate?: string;
  reduceTransparency: boolean;
  hapticFeedbackEnabled: boolean;
  privacyShieldEnabled: boolean;
}

export interface BackupSnapshotData {
  version: '3.0';
  exportedAt: string;
  categories: CategoryNode[];
  transactions: Transaction[];
  budgets: MonthlyBudgetConfig[];
  settings: AppSettings;
}
```

---

## 5. Storage Repository Contract (`IExpenseRepository`)

```typescript
// src/services/storage/IExpenseRepository.ts
import {
  Transaction,
  CategoryNode,
  CategoryTreeItem,
  MonthlyBudgetConfig,
  AppSettings,
  BackupSnapshotData,
  UUID,
  Cents
} from '@/types/models';

export interface IExpenseRepository {
  // --- Transactions ---
  getTransactionsByDate(dateStr: string): Promise<Transaction[]>;
  getTransactionsByMonth(yearMonth: string): Promise<Transaction[]>;
  getTransactionById(id: UUID): Promise<Transaction | null>;
  addTransaction(tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'syncStatus' | 'version'>): Promise<Transaction>;
  updateTransaction(id: UUID, updates: Partial<Transaction>): Promise<Transaction>;
  deleteTransaction(id: UUID, hardDelete?: boolean): Promise<void>;

  // --- Category Tree Hierarchy ---
  getAllCategoryNodes(): Promise<CategoryNode[]>;
  getCategoryTree(monthYear?: string): Promise<CategoryTreeItem[]>;
  getLeafCategoryShortcuts(limit?: number): Promise<CategoryNode[]>;
  addCategoryNode(node: Omit<CategoryNode, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'syncStatus' | 'version'>): Promise<CategoryNode>;
  updateCategoryNode(id: UUID, updates: Partial<CategoryNode>): Promise<CategoryNode>;
  reparentCategoryNode(nodeId: UUID, newParentId: UUID | null, newOrderIndex: number): Promise<void>;
  deleteCategoryNode(id: UUID): Promise<void>;

  // --- Budgets & Analytics ---
  getBudgetForMonth(yearMonth: string): Promise<MonthlyBudgetConfig | null>;
  setMonthlyBudget(budget: Omit<MonthlyBudgetConfig, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'syncStatus' | 'version'>): Promise<MonthlyBudgetConfig>;
  getDailySpendSummary(yearMonth: string): Promise<Record<string, Cents>>;

  // --- Settings & Preferences ---
  getSettings(): Promise<AppSettings>;
  updateSettings(settings: Partial<AppSettings>): Promise<AppSettings>;

  // --- Vault & Backup Management ---
  createBackupSnapshot(): Promise<BackupSnapshotData>;
  restoreFromSnapshot(data: BackupSnapshotData): Promise<boolean>;
  clearAllData(): Promise<void>;
}
```

---

## 6. Algorithmic Specifications

### 6.1 Integer Cent Math Engine
* **Rule:** Floating-point numbers are prohibited in arithmetic operations and storage.
* **Conversion Standards:**
  * User Input: `$42.50` $\rightarrow$ `Math.round(42.50 * 100) = 4250` (Cents).
  * Storage: `4250` (Integer).
  * Display: `currency(4250 / 100, { symbol: '$' }).format()`.

### 6.2 The Hare-Niemeyer (Largest Remainder) Budget Allocation Algorithm
* **Problem:** Dividing a `$1,000.00` (`100,000` cents) parent budget among 3 child categories with equal 33.333% splits yields `33333` cents each (Sum: `99,999` cents), causing an arithmetic leak of 1 cent.
* **Solution:**
  1. $\text{Quota}_i = \frac{\text{ParentCents} \times \text{Percentage}_i}{100}$
  2. $\text{Allocated}_i = \lfloor \text{Quota}_i \rfloor$
  3. $\text{Remainder}_i = \text{Quota}_i - \text{Allocated}_i$
  4. $\text{Shortfall} = \text{ParentCents} - \sum \text{Allocated}_i$
  5. Distribute $+1$ cent to the top $N$ child nodes sorted by $\text{Remainder}_i$ in descending order.
  6. $\sum \text{AllocatedFinal} \equiv \text{ParentCents}$ (Zero loss guarantee).

### 6.3 Bottom-Up Tree Rollup Algorithm
* When computing parent category spend and budget status:
  $$\text{Spent}_{\text{Node}} = \text{DirectSpend}_{\text{Node}} + \sum_{c \in \text{Children}} \text{Spent}_{c}$$
* Allows instant drill-down from macro parent categories to micro sub-categories.

---

## 7. Next.js PWA & Offline Architecture (`@serwist/next`)

### 7.1 Next.js Configuration (`next.config.ts`)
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
  // ENFORCED FOR PHASE 1: Compiles Next.js into a pure static SPA
  // Guarantees zero SSR hydration errors with IndexedDB and perfect offline routing.
  // REMOVE THIS in Phase 2 when Server Actions and Route Handlers are needed.
  output: 'export',
  experimental: {
    // Optimizations for React 19 and mobile bundle footprint
    optimizePackageImports: ['lucide-react', 'date-fns', 'recharts', 'framer-motion'],
  },
};

export default withSerwist(nextConfig);
```

### 7.2 Service Worker Controller (`src/app/sw.ts`)
```typescript
import { defaultCache } from '@serwist/next/worker';
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { Serwist } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// OPTIMIZATION: Ensure RSC payloads (Next.js data for client-side navigation)
// are heavily cached so offline transitions between routes don't break.
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: false, // Prompt mode to prevent accidental mid-log reloads
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    ...defaultCache,
    // Add aggressive caching for Next.js page payloads (RSC/.txt files)
    {
      matcher: ({ request, url }) => 
        request.destination === 'empty' && (url.pathname.includes('/_next/data/') || url.pathname.endsWith('.rsc') || url.pathname.endsWith('.txt')),
      handler: 'NetworkFirst',
      options: {
        cacheName: 'next-rsc-payloads',
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 30 * 24 * 60 * 60, // 30 Days
        },
      },
    },
  ],
});

serwist.addEventListeners();
```

### 7.3 PWA Web App Manifest (`src/app/manifest.ts`)
```typescript
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AuraSpend — Calendar Expense Manager',
    short_name: 'AuraSpend',
    description: 'Calendar-Centric Offline Personal Expense Management App',
    start_url: '/',
    display: 'standalone',
    background_color: '#0F1412',
    theme_color: '#007AFF',
    orientation: 'portrait',
    icons: [
      {
        src: '/icons/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}
```

---

## 8. SSR Safety & Hydration Isolation Pattern

Because IndexedDB and Dexie only exist in browser runtime, attempting to read the database during Next.js server-rendering will throw `ReferenceError: indexedDB is not defined`. 

By strictly enforcing `output: 'export'` in Phase 1, we compile the Next.js App Router into a pure Static Single Page Application (SPA). This bypasses Node.js server rendering for data entirely, ensuring 100% true offline availability similar to a Vite architecture.

Even with static export, Next.js performs an initial static render at build time. Therefore, AuraSpend still enforces strict client singleton instantiation to prevent build-time crashes:

```typescript
// src/services/storage/DexieDatabase.ts
import Dexie, { type Table } from 'dexie';
import { Transaction, CategoryNode, MonthlyBudgetConfig, AppSettings } from '@/types/models';

class AuraSpendDatabase extends Dexie {
  transactions!: Table<Transaction, string>;
  categories!: Table<CategoryNode, string>;
  budgets!: Table<MonthlyBudgetConfig, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('AuraSpendDB');
    this.version(1).stores({
      transactions: 'id, date, categoryId, type, [date+categoryId], syncStatus',
      categories: 'id, parentId, orderIndex, syncStatus',
      budgets: 'id, monthYear, syncStatus',
      settings: 'id',
    });
  }
}

// Client-only singleton to prevent SSR errors
let dbInstance: AuraSpendDatabase | null = null;

export function getDatabase(): AuraSpendDatabase {
  if (typeof window === 'undefined') {
    throw new Error('Dexie IndexedDB database can only be accessed on the client.');
  }
  if (!dbInstance) {
    dbInstance = new AuraSpendDatabase();
  }
  return dbInstance;
}
```

---

## 9. Next.js Directory & Codebase Architecture

```text
aura-spend/
├── public/
│   ├── favicon.ico
│   ├── icons/                          # PWA maskable icons
│   └── mockups/                        # Stitch screen visual assets
├── src/
│   ├── app/
│   │   ├── (shell)/                    # Main authenticated app layout
│   │   │   ├── layout.tsx              # Persistent Bottom Nav & Header Shell
│   │   │   ├── page.tsx                # Calendar Home (Screens 2 & 13)
│   │   │   ├── ledger/
│   │   │   │   └── page.tsx            # Transaction Ledger (Screen 6)
│   │   │   ├── categories/
│   │   │   │   ├── page.tsx            # Category Manager (Screen 3)
│   │   │   │   └── tree/
│   │   │   │       └── page.tsx        # Linear Tree Graph (Screen 9)
│   │   │   ├── reports/
│   │   │   │   └── page.tsx            # Monthly Overview & Trends (Screens 5, 8)
│   │   │   └── settings/
│   │   │       ├── page.tsx            # Settings Main (Screen 4)
│   │   │       ├── theme/
│   │   │       │   └── page.tsx        # Theme Picker (Screen 7)
│   │   │       └── backup/
│   │   │           └── page.tsx        # Backup & Restore Vault (Screen 6)
│   │   ├── api/                        # Phase 2 Next.js Route Handlers
│   │   │   └── sync/
│   │   │       └── route.ts            # Supabase Cloud Sync Endpoint
│   │   ├── layout.tsx                  # Root HTML Layout & Font Setup
│   │   ├── manifest.ts                 # Dynamic PWA Manifest
│   │   ├── sw.ts                       # Serwist Service Worker Entry
│   │   └── globals.css                 # Tailwind CSS & Liquid Glass Variables
│   ├── components/
│   │   ├── common/                     # GlassCard, GlassButton, GlassInput, HairlineDivider
│   │   ├── navigation/                 # LiquidGlassTabBar, FloatingActionButton (FAB)
│   │   ├── calendar/                   # CalendarGrid, DayCell, MonthHeader, SpendingHeatmap
│   │   ├── drawers/                    # Vaul Drawers:
│   │   │   ├── QuickLogDrawer.tsx      # Add Expense (Screens 7 & 8)
│   │   │   ├── DayDetailDrawer.tsx     # Day Detail Sheet (Screen 1)
│   │   │   ├── CategoryEditDrawer.tsx  # Add/Edit Category Modal (Screen 9)
│   │   │   └── BillDetailDrawer.tsx    # Recurring Bill Details (Screen 4)
│   │   ├── tree/                       # LinearTreeGraph, TreeNodeRow, BranchLine
│   │   ├── reports/                    # DonutDrilldown, VelocityBar, MetricCard
│   │   └── providers/
│   │       ├── StorageProvider.tsx     # Injects IExpenseRepository into context
│   │       ├── PWAProvider.tsx         # Registers Serwist & prompt update toast
│   │       └── ThemeProvider.tsx       # Manages active Liquid Glass theme
│   ├── hooks/
│   │   ├── useCalendarMatrix.ts        # 7-col calendar matrix generator (date-fns)
│   │   ├── useLiveTransactions.ts      # Dexie reactive live queries
│   │   ├── useCategoryTree.ts          # Computes hydrated CategoryTreeItem hierarchy
│   │   ├── useFinancialMath.ts         # Cents formatting & Hare-Niemeyer allocation
│   │   ├── useLeafShortcuts.ts         # Fast-path frequency indexer for 2-tap logging
│   │   └── useHapticFeedback.ts        # Tactile Web Vibration patterns
│   ├── services/
│   │   ├── storage/
│   │   │   ├── IExpenseRepository.ts   # Core storage contract
│   │   │   ├── DexieDatabase.ts        # IndexedDB schema & migrations
│   │   │   ├── DexieRepository.ts      # Local IndexedDB implementation
│   │   │   └── SupabaseRepository.ts   # Phase 2 Cloud Sync implementation
│   │   ├── export/
│   │   │   ├── pdfGenerator.ts         # jsPDF financial report builder
│   │   │   └── csvExporter.ts          # PapaParse CSV generator
│   │   └── security/
│   │       └── cryptoVault.ts          # AES-GCM backup encryption
│   ├── stores/
│   │   ├── useAppStore.ts              # Active date, open drawer, filter state
│   │   └── useThemeStore.ts            # Active theme, accent, privacy shield
│   ├── types/
│   │   └── models.ts                   # Strict domain types
│   └── utils/
│       ├── currency.ts                 # Cents <-> Display String conversion
│       ├── mathAllocation.ts           # Hare-Niemeyer allocation engine
│       └── validation.ts               # Valibot schemas
├── next.config.ts
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

---

## 10. Multi-Theme Liquid Glass CSS Tokens

```css
/* src/app/globals.css */
@layer base {
  /* ==========================================================================
     Theme 1: Aurora Sage (Zen Biophilic - Default)
     ========================================================================== */
  :root[data-theme="aurora-sage"] {
    --bg-canvas: #0F1412;
    --bg-canvas-mesh-1: rgba(127, 227, 181, 0.08);
    --bg-canvas-mesh-2: rgba(82, 121, 111, 0.12);
    
    --glass-surface: rgba(28, 38, 34, 0.65);
    --glass-surface-nested: rgba(40, 54, 48, 0.75);
    --glass-border: rgba(127, 227, 181, 0.15);
    --glass-specular: linear-gradient(135deg, rgba(255, 255, 255, 0.4) 0%, rgba(127, 227, 181, 0.1) 40%, transparent 100%);
    --glass-blur: 20px;
    --glass-saturation: 160%;
    
    --text-primary: #F0FDF4;
    --text-secondary: #86EFAC;
    --text-muted: #64748B;
    
    --accent-primary: #007AFF; /* Apple System Blue */
    --accent-glow: rgba(0, 122, 255, 0.35);
    --status-mint: #E8F5E9;
    --status-amber: #FFF8E1;
    --status-coral: #FFEBEE;
  }

  /* ==========================================================================
     Theme 2: Twilight Slate (Night Luxury)
     ========================================================================== */
  :root[data-theme="twilight-slate"] {
    --bg-canvas: #0B0F19;
    --bg-canvas-mesh-1: rgba(100, 223, 223, 0.06);
    --bg-canvas-mesh-2: rgba(189, 178, 255, 0.08);
    
    --glass-surface: rgba(18, 24, 38, 0.70);
    --glass-surface-nested: rgba(28, 36, 56, 0.80);
    --glass-border: rgba(100, 223, 223, 0.18);
    --glass-specular: linear-gradient(135deg, rgba(255, 255, 255, 0.45) 0%, rgba(100, 223, 223, 0.12) 45%, transparent 100%);
    --glass-blur: 20px;
    --glass-saturation: 150%;
    
    --text-primary: #F8FAFC;
    --text-secondary: #94A3B8;
    --text-muted: #475569;
    
    --accent-primary: #0A84FF;
    --accent-glow: rgba(10, 132, 255, 0.35);
    --status-mint: #E8F5E9;
    --status-amber: #FFF8E1;
    --status-coral: #FFEBEE;
  }

  /* ==========================================================================
     Theme 3: Frost Light (Daylight Editorial) & Theme 4: OLED Black
     ========================================================================== */
  :root[data-theme="frost-light"] {
    --bg-canvas: #F8FAFC;
    --glass-surface: rgba(255, 255, 255, 0.75);
    --glass-surface-nested: rgba(241, 245, 249, 0.85);
    --glass-border: rgba(0, 0, 0, 0.08);
    --glass-specular: linear-gradient(135deg, rgba(255, 255, 255, 0.9) 0%, transparent 100%);
    --glass-blur: 16px;
    --text-primary: #0F172A;
    --text-secondary: #475569;
    --accent-primary: #007AFF;
  }

  :root[data-theme="oled-black"] {
    --bg-canvas: #000000;
    --glass-surface: rgba(18, 18, 18, 0.85);
    --glass-surface-nested: rgba(28, 28, 28, 0.90);
    --glass-border: rgba(255, 255, 255, 0.12);
    --glass-specular: linear-gradient(135deg, rgba(255, 255, 255, 0.3) 0%, transparent 100%);
    --glass-blur: 12px;
    --text-primary: #FFFFFF;
    --text-secondary: #A1A1AA;
    --accent-primary: #0A84FF;
  }
}
```

---

## 11. Phase 2 Cloud Sync Blueprint (Supabase Migration)

When migrating from pure offline mode to cloud sync:

```mermaid
sequenceDiagram
    participant User as User Action (Logging)
    participant LocalDB as Local IndexedDB (Dexie)
    participant SyncQueue as Outbox Queue (IndexedDB)
    participant SyncWorker as Background Sync Worker
    participant NextAPI as Next.js Route Handler (/api/sync)
    participant CloudDB as Supabase PostgreSQL

    User->>LocalDB: addTransaction(tx)
    LocalDB->>LocalDB: Commit write with syncStatus='pending_upload'
    LocalDB->>SyncQueue: Enqueue mutation payload
    LocalDB-->>User: Immediate 0ms UI optimistic update

    alt Network is Online
        SyncWorker->>SyncQueue: Poll pending items
        SyncWorker->>NextAPI: POST /api/sync { mutations: [...] }
        NextAPI->>CloudDB: Execute idempotent upserts (UUIDv4)
        CloudDB-->>NextAPI: Return new sync revision
        NextAPI-->>SyncWorker: 200 OK { syncedIds: [...] }
        SyncWorker->>LocalDB: Update syncStatus='synced'
    else Network is Offline
        SyncWorker-->>SyncQueue: Keep queued until 'online' event fires
    end
```

### Key Migration Invariants:
1. **Drop Static Export:** In `next.config.ts`, remove `output: 'export'` to reactivate Next.js Node.js features (Server Actions, Route Handlers) required for cloud sync.
2. **Zero Schema Divergence:** Because local models use UUIDv4 strings and integer cents, the Supabase PostgreSQL table schema is an exact 1:1 match.
2. **Offline-First Non-Blocking Write:** Every write operation commits to local IndexedDB first. The user never experiences network latency when logging expenses.
3. **Idempotent Upserts:** All sync operations use PostgreSQL `ON CONFLICT (id) DO UPDATE SET ... WHERE transactions.version < EXCLUDED.version`.

---

## 12. Development & Initialization Commands

```bash
# 1. Initialize Next.js 15 + React 19 + TypeScript app
npx -y create-next-app@latest aura-spend --typescript --tailwind --app --src-dir --eslint --no-import-alias

cd aura-spend

# 2. Install Offline Database, Math, State, and PWA Libraries
npm install dexie dexie-react-hooks zustand valibot currency.js uuid date-fns @serwist/next @serwist/sw

# 3. Install Mobile Drawers, Styling, Animations, and Notifications
npm install clsx tailwind-merge vaul lucide-react framer-motion sonner

# 4. Install Visualizations, Exporters, and Supabase Suite
npm install recharts jspdf jspdf-autotable papaparse @supabase/supabase-js @supabase/ssr

# 5. Install TypeScript Types
npm install -D @types/uuid @types/papaparse serwist

# 6. Run Dev Server
npm run dev
```

---

## 13. Summary Checklist for AI Agents & Engineers

When writing code under this specification:
1. **Never import `Dexie` directly in presentation components** $\rightarrow$ Use `IExpenseRepository`.
2. **Never store floats in `Dexie` or `Zustand`** $\rightarrow$ Always use `Integer Cents`.
3. **Never call `navigator` or `window` in SSR scope** $\rightarrow$ Ensure `'use client'` and client singleton boundaries.
4. **Isolate GPU layers for Liquid Glass** $\rightarrow$ `transform: translateZ(0)` and `contain: paint`.
5. **Always provide 2-tap fast-path logging** $\rightarrow$ Hydrate leaf shortcuts for instant chips.
