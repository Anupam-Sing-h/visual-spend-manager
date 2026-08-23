# Technical Stack Specification & Master Architecture Blueprint (v2.1)

**Project Name:** AuraSpend (Calendar-Centric Personal Expense Management App)  
**Target Platform:** Mobile-First Offline PWA / Responsive Web App  
**Architecture:** Offline-First (Local IndexedDB via Dexie.js) with Future Cloud Migration Blueprint (Supabase/PostgreSQL)  
**Document Version:** 2.1 (Enriched with Structured Linear Tree Graph & Expert Architecture Invariants)  
**Document Purpose:** Definitive technical documentation and strict implementation blueprint for AI coding agents and software engineers.

---

## 1. Executive Architecture Overview

```mermaid
graph TD
    subgraph UI & Presentation Layer
        React[React 19 + TypeScript]
        Tailwind[Tailwind CSS + Liquid Glass Tokens]
        Vaul[Vaul - Native Touch Bottom Drawer]
        Framer[Framer Motion - Tree & Calendar Animations]
        Recharts[Recharts - Category Drill-Down Charts]
        Sonner[Sonner - Non-Disruptive Toast Notifications]
    end

    subgraph Business Logic, Math & State
        Zustand[Zustand - Client Transient UI State]
        DateFns[date-fns v4 - Calendar & Date Matrix]
        CurrencyJS[currency.js - Integer Cent Math Engine]
        MathUtil[Hare-Niemeyer Budget Remainder Engine]
        Valibot[Valibot - Schema Validation Engine]
        LeafIndexer[Leaf Shortcut Fast-Path Indexer]
    end

    subgraph Storage Adapter Layer (Repository Pattern)
        RepoContract[IExpenseRepository Interface]
        DexieImpl[DexieIndexedDBRepository (Active Local Engine)]
        SupabaseImpl[SupabaseCloudRepository (Future Migration)]
    end

    subgraph Persistence & Offline Engine
        IDB[(IndexedDB Local Storage via Dexie.js)]
        Workbox[Vite PWA Service Worker - Prompt Mode]
        Backups[AES-GCM / JSON Backup Vault]
        CloudDB[(Future Supabase PostgreSQL)]
    end

    React --> Zustand
    React --> Vaul
    React --> Framer
    React --> Recharts
    Zustand --> CurrencyJS
    Zustand --> DateFns
    Zustand --> LeafIndexer
    Zustand --> RepoContract
    RepoContract --> DexieImpl
    DexieImpl --> IDB
    IDB --> Backups
    Workbox --> IDB
    RepoContract -.->|Future Cloud Sync| SupabaseImpl
    SupabaseImpl -.-> CloudDB
```

---

## 2. Complete Technology Stack & Dependencies

### 2.1 Core Framework & Build Tooling
- **Framework:** `React 19` with strict `TypeScript` (Strict mode, zero `any` types).
- **Build Engine:** `Vite` (Ultra-fast HMR, optimized client-side SPA production bundle).
- **PWA & Offline Worker:** `vite-plugin-pwa` with `Workbox` configured in `prompt` mode for non-disruptive background asset caching.

### 2.2 Data Persistence, Validation & Security
- **Local Database Engine:** `dexie` (v4) & `dexie-react-hooks` (High-performance IndexedDB wrapper with reactive queries, composite indexing, and schema version migrations).
- **State Management:** `zustand` (Boilerplate-free transient state for active dates, theme, drawer status, and filter context).
- **Schema Validation:** `valibot` (0.8KB modular, tree-shakeable validator for form inputs, JSON backup verification, and data integrity).
- **ID Generation:** `uuid` (UUIDv4 for all primary keys to guarantee zero ID collisions during future cloud replication).
- **Client-Side Encryption:** Web Crypto API (`AES-GCM`) for optional encrypted JSON backup snapshots.

### 2.3 Financial Precision, Hierarchy & Date Math
- **Financial Math Engine:** `currency.js` (Guarantees zero floating-point rounding errors; all values stored strictly as integer cents).
- **Budget Allocation Algorithm:** Custom implementation of the **Largest Remainder Method (Hare-Niemeyer Algorithm)** to eliminate penny-drift when dividing budgets across category tree nodes.
- **Calendar & Date Engine:** `date-fns` v4 (Tree-shakeable, immutable date manipulation for fast 7-column calendar matrix generation).

### 2.4 UI, Liquid Glass & Animations
- **Styling Engine:** `tailwindcss` with CSS custom properties for dynamic multi-theme Liquid Glass tokens (`Aurora Sage`, `Twilight Slate`, `Frost Light`, `OLED Black`).
- **Mobile Touch Drawers:** `vaul` (Native iOS/Android spring-physics slide-up bottom sheets with gesture dismissal).
- **Micro-Animations & Physics:** `framer-motion` (Fluid calendar month swipes, collapsible tree branch expanding, and haptic-style tap responses).
- **Icons:** `lucide-react` (Crisp, modern SVG vector icons for categories and controls).
- **Toast Notifications:** `sonner` (Glassmorphic stacked toast notifications for non-blocking alerts).
- **Haptic Engine:** Native Web Vibration API (`navigator.vibrate`) with custom micro-patterns for tactile feedback.

### 2.5 Analytics & Exporting Suite
- **Charts & Graphs:** `recharts` (Responsive SVG donut breakdowns, drill-down progress bars, and weekday vs. weekend velocity curves).
- **PDF Generation:** `jspdf` + `jspdf-autotable` (100% client-side, in-browser financial report generator).
- **CSV Data Engine:** `papaparse` (In-browser CSV parsing and streaming export).

---

## 3. Strict Engineering Invariants (Mandatory for AI Agents)

All AI agents and developers working on this codebase **must strictly abide by these 8 non-negotiable rules**:

```
+---------------------------------------------------------------------------------------------------+
|                                  STRICT ENGINEERING INVARIANTS                                     |
+---+-----------------------------------+-----------------------------------------------------------+
| 1 | Integer Cents Rule                | NEVER store floats (e.g., 24.50) in IndexedDB.            |
|   | (Zero Floating Points in DB)      | Store as Integer Cents (2450). Convert ONLY at UI layer. |
+---+-----------------------------------+-----------------------------------------------------------+
| 2 | UUIDv4 Primary Keys               | Every transaction, category, and budget record MUST use   |
|   | (Cloud-Ready Keys)                | a UUIDv4 string. NEVER use auto-increment integers.       |
+---+-----------------------------------+-----------------------------------------------------------+
| 3 | Storage Repository Pattern        | UI components MUST NEVER call Dexie directly.             |
|   | (Decoupled Data Layer)            | All data operations MUST go through IExpenseRepository.   |
+---+-----------------------------------+-----------------------------------------------------------+
| 4 | iOS Storage Lock                  | Execute `navigator.storage.persist()` on app startup to   |
|   | (Eviction Prevention)             | prevent Safari from evicting IndexedDB under pressure.   |
+---+-----------------------------------+-----------------------------------------------------------+
| 5 | 100% Offline-First                | App MUST function completely with ZERO network access.    |
|   | (No Mandatory External APIs)      | All calculations, charts, PDFs, and exports run locally.  |
+---+-----------------------------------+-----------------------------------------------------------+
| 6 | Mobile Touch Target Standards     | Every clickable element (dates, chips, buttons, keys)     |
|   | (48px Ergonomic Target)           | MUST have a minimum tap bounding box of 48px × 48px.      |
+---+-----------------------------------+-----------------------------------------------------------+
| 7 | GPU Layer Isolation for Glass     | Apply `transform: translateZ(0)` and `contain: paint` to  |
|   | (60fps Mobile Performance)        | avoid full-viewport backdrop-filter repaints on mobile.   |
+---+-----------------------------------+-----------------------------------------------------------+
| 8 | 2-Tap Quick-Log Rule              | Deep category nesting must NEVER increase logging taps.   |
|   | (Leaf Shortcut Indexing)          | Flatten top 6 leaf categories as 1-tap smart chips.       |
+---+-----------------------------------+-----------------------------------------------------------+
```

---

## 4. TypeScript Core Data Models (Structured Linear Tree Support)

```typescript
// src/types/models.ts

export type UUID = string;
export type Cents = number; // e.g., $24.50 is stored strictly as 2450

export type SyncStatus = 'local_only' | 'pending_upload' | 'synced';

/**
 * Base Entity contract ensuring zero-friction migration to Cloud DB (Supabase)
 */
export interface BaseEntity {
  id: UUID;
  createdAt: string; // ISO 8601 UTC
  updatedAt: string; // ISO 8601 UTC
  isDeleted: boolean; // Soft delete flag for reliable cloud sync deletion
  syncStatus: SyncStatus;
}

/**
 * Structured Linear Tree Node Model
 * Supports N-tier hierarchy (Root -> Parent -> Child -> Sub-Child)
 * with bottom-up budget and spend aggregation.
 */
export interface CategoryNode extends BaseEntity {
  name: string;
  icon: string; // Lucide icon identifier
  colorHex: string; // Primary brand/aura color
  parentId: UUID | null; // null indicates top-level root category
  orderIndex: number; // For custom drag-and-drop ordering within parent
  monthlyBudgetCapCents?: Cents; // Optional budget cap for this specific node
  isArchived?: boolean; // Hides category without breaking historical reports
}

/**
 * Computed Category Tree Item for UI rendering (Hydrated in memory)
 */
export interface CategoryTreeItem extends CategoryNode {
  depth: number; // 0 for root, 1 for child, 2 for sub-child
  path: string; // e.g., "Food & Dining > Restaurants > Fine Dining"
  children: CategoryTreeItem[]; // Nested children for linear tree view
  totalMonthlySpentCents: Cents; // Aggregated real-time spend (self + children)
  totalBudgetCapCents: Cents; // Aggregated budget cap (self + children)
}

export type TransactionType = 'expense' | 'income' | 'transfer';

export interface Transaction extends BaseEntity {
  amountCents: Cents; // Strictly Integer Cents
  type: TransactionType;
  date: string; // YYYY-MM-DD (ISO date format for precise indexing)
  time?: string; // HH:mm (24-hour format)
  categoryId: UUID; // Links to the specific CategoryNode (usually a leaf node)
  note?: string;
  tags?: string[];
  isRecurring: boolean;
  recurringFrequency?: 'weekly' | 'monthly' | 'yearly';
  receiptPhotoUri?: string; // Base64 or IndexedDB Blob URI
}

export interface MonthlyBudgetConfig extends BaseEntity {
  monthYear: string; // e.g., '2026-08'
  totalBudgetCapCents: Cents; // Overall monthly burn limit
  dailyBurnCapCents?: Cents; // Base daily spending cap for heatmap calibration
  paydayStartDay?: number; // 1 to 31 (Anchors month start; defaults to 1)
}

export type ThemeMode = 'aurora-sage' | 'twilight-slate' | 'frost-light' | 'oled-black';
export type AccentColor = 'emerald' | 'violet' | 'cyan' | 'amber';

export interface AppSettings {
  theme: ThemeMode;
  accentColor: AccentColor;
  currencyCode: string; // e.g., 'USD', 'EUR', 'INR', 'GBP'
  currencySymbol: string; // e.g., '$', '€', '₹', '£'
  autoSnapshotEnabled: boolean;
  lastSnapshotDate?: string;
  reduceTransparency: boolean; // Accessibility fallback for low-spec devices
  hapticFeedbackEnabled: boolean;
  privacyShieldEnabled: boolean; // Blurs amounts on UI ($***.**)
}

export interface BackupSnapshotData {
  version: '2.1';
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
  addTransaction(tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'syncStatus'>): Promise<Transaction>;
  updateTransaction(id: UUID, updates: Partial<Transaction>): Promise<Transaction>;
  deleteTransaction(id: UUID, hardDelete?: boolean): Promise<void>;

  // --- Category Tree Nodes (Linear Hierarchy) ---
  getAllCategoryNodes(): Promise<CategoryNode[]>;
  getCategoryTree(monthYear?: string): Promise<CategoryTreeItem[]>;
  getLeafCategoryShortcuts(limit?: number): Promise<CategoryNode[]>;
  addCategoryNode(node: Omit<CategoryNode, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'syncStatus'>): Promise<CategoryNode>;
  updateCategoryNode(id: UUID, updates: Partial<CategoryNode>): Promise<CategoryNode>;
  reparentCategoryNode(nodeId: UUID, newParentId: UUID | null, newOrderIndex: number): Promise<void>;
  deleteCategoryNode(id: UUID): Promise<void>;

  // --- Budgets & Analytics ---
  getBudgetForMonth(yearMonth: string): Promise<MonthlyBudgetConfig | null>;
  setMonthlyBudget(budget: Omit<MonthlyBudgetConfig, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'syncStatus'>): Promise<MonthlyBudgetConfig>;
  getDailySpendSummary(yearMonth: string): Promise<Record<string, Cents>>; // { "2026-08-14": 4250 }

  // --- Settings & User Preferences ---
  getSettings(): Promise<AppSettings>;
  updateSettings(settings: Partial<AppSettings>): Promise<AppSettings>;

  // --- Backup, Snapshot & Vault Management ---
  createBackupSnapshot(): Promise<BackupSnapshotData>;
  restoreFromSnapshot(data: BackupSnapshotData): Promise<boolean>;
  clearAllData(): Promise<void>;
}
```

---

## 6. Algorithmic & Mathematical Specifications

### 6.1 Integer Cent Math Engine
* **Intent:** Prevent IEEE 754 floating-point errors (e.g. `0.1 + 0.2 = 0.30000000000000004`).
* **Implementation Standard:**
  * All input amounts from UI numpads are multiplied by 100 and rounded to an integer: `Math.round(amount * 100)`.
  * All database operations (summation, burn rate calculation, budget remaining) operate solely on integers.
  * Formatting back to strings uses `currency(cents / 100).format()`.

### 6.2 The Hare-Niemeyer (Largest Remainder) Budget Allocation Algorithm
* **Intent:** When a user sets a parent budget (e.g. `$1,000.00` = `100000` cents) and defines percentage splits among child nodes (e.g. 3 nodes at `33.333%`), naive division causes 1-cent losses (`$333.33 * 3 = $999.99`).
* **Algorithmic Logic for Agents:**
  1. Calculate the exact fractional allocation: `quota = (totalCents * percentage) / 100`.
  2. Assign the integer floor: `allocated = Math.floor(quota)`.
  3. Compute fractional remainder: `remainder = quota - allocated`.
  4. Compute the shortfall: `shortfall = totalCents - sum(allocated)`.
  5. Sort child nodes by remainder in descending order and distribute `+1 cent` to the top `shortfall` nodes.
  6. **Guarantee:** `sum(childAllocatedCents) === parentTotalCents` with zero rounding loss.

```mermaid
flowchart TD
    Total[Parent Budget: 100,000 Cents] --> Split[Split into 3 equal nodes: 33.333%]
    Split --> Floor[Floor allocations: 33,333 | 33,333 | 33,333 -> Sum: 99,999]
    Floor --> Shortfall[Shortfall Detected: 1 Cent]
    Shortfall --> Distribute[Distribute 1 Cent to node with highest remainder]
    Distribute --> Result[Final Nodes: 33,334 + 33,333 + 33,333 = 100,000 Cents Exact]
```

### 6.3 Bottom-Up Tree Rollup Algorithm
* When rendering the Structured Linear Tree, a post-order recursive tree traversal calculates the spent amount for every node:
  $$\text{Spent}_{\text{Node}} = \text{DirectSpend}_{\text{Node}} + \sum_{c \in \text{Children}} \text{Spent}_{c}$$
* This allows parent nodes (e.g., `Food & Dining`) to reflect the exact sum of all nested leaves (Groceries + Cafes + Restaurants) in real time.

---

## 7. Performance & GPU Layer Optimization Guide (Mobile 60fps Liquid Glass)

To render real-time backdrop blur without dropping below 60fps on mobile browsers, AI agents must adhere to the following CSS/Compositing rules:

```
+--------------------------------------------------------------------------------------+
|                           GPU ACCELERATION & GLASS RULES                             |
+--------------------------------------------------------------------------------------+
| 1. Isolate Compositor Layers:                                                        |
|    Apply `transform: translate3d(0, 0, 0)` and `contain: paint` to all glass cards.  |
|                                                                                      |
| 2. Limit Backdrop Filter Stacking:                                                   |
|    Never nest more than 2 elements with `backdrop-filter: blur()` inside each other. |
|    Use solid translucent rgba backgrounds for nested child elements.                 |
|                                                                                      |
| 3. Gesture Drag Blur Freezing:                                                       |
|    During active `Vaul` bottom-sheet dragging, set CSS `will-change: transform` and   |
|    temporarily disable backdrop repainting until spring animation settles.          |
|                                                                                      |
| 4. Ambient Mesh Optimization:                                                        |
|    Render dynamic ambient mesh gradients via CSS transforms rather than JS canvas    |
|    loops to leverage mobile GPU hardware shaders at near-zero CPU cost.              |
+--------------------------------------------------------------------------------------+
```

---

## 8. Leaf Shortcut Indexing & 2-Tap Quick Logging Strategy

```mermaid
flowchart LR
    subgraph TreeArchitecture [Deep Hierarchy]
        Food[Food] --> Groceries[Groceries]
        Food --> Dine[Dining]
        Dine --> Fine[Fine Dining]
        Dine --> Coffee[Coffee]
    end

    subgraph FastPathEngine [Leaf Shortcut Engine]
        History[(Recent 50 Tx Logs)] --> FrequencyCounter[Frequency & Recency Indexer]
        FrequencyCounter --> TopLeaves["Top 6 Leaf Chips: [Coffee] [Groceries] [Fine Dining]"]
    end

    subgraph QuickLogUI [Mobile Drawer - 2 Taps]
        Amount[1. Enter Amount: $4.50] --> TapChip[2. Tap [Coffee] Chip]
        TapChip --> Saved[(Transaction Saved)]
    end
```

### Architectural Intent for Agents:
1. **The Problem:** Deep category trees (Parent $\rightarrow$ Child $\rightarrow$ Grandchild) cause high cognitive friction if the user must drill down 3 levels every time they log an expense.
2. **The Solution:**
   - The app maintains a dynamic query index of the user's top 6 most frequently and recently used leaf categories.
   - In the `Vaul` Quick-Log Drawer, these top 6 leaf categories are rendered as immediate **Smart Chips** directly below the amount input.
   - **Result:** 90% of routine daily expenses (coffee, groceries, lunch) are logged in exactly **2 taps** (Amount $\rightarrow$ Leaf Chip $\rightarrow$ Save), while maintaining full deep-tree categorization in reports.

---

## 9. Reactive State & Query Architecture (Dexie + Zustand)

To prevent UI lag and unnecessary re-renders of the 31-day calendar matrix:

```
+-------------------------------------------------------------------------------------+
|                         STATE & QUERY DECOUPLING PATTERN                            |
+-------------------------------------------------------------------------------------+
|                                                                                     |
|   [ Dexie useLiveQuery ]                  [ Zustand Store ]                         |
|   (Persistent Data Layer)                 (Transient UI State Layer)                |
|   - Tightly indexed queries:              - activeDate: "2026-08-14"                |
|     `where('date').equals(activeDate)`    - isDrawerOpen: boolean                   |
|     `where('monthYear').equals(current)`  - activeTheme: 'aurora-sage'              |
|   - Re-renders ONLY components            - filterSubtreeId: UUID | null            |
|     subscribing to modified rows.         - Selected with fine-grained selectors:   |
|                                             `useAppStore(s => s.activeDate)`        |
+-------------------------------------------------------------------------------------+
```

* **Agent Instruction:** Never store full lists of transactions in Zustand state. Let Dexie's `useLiveQuery` stream persistent data directly to the components that need it, keeping Zustand purely for ephemeral UI state.

---

## 10. Offline-First PWA Lifecycle & Non-Disruptive Worker Updates

* **The Problem:** Automatic background service worker reloads can discard in-progress user entries during logging.
* **The Solution:**
  1. Configure `vite-plugin-pwa` in `prompt` mode with `registerType: 'prompt'`.
  2. When a new service worker update is cached, dispatch a custom event caught by the `useServiceWorkerUpdate` hook.
  3. Render a non-intrusive `Sonner` glassmorphic toast:
     > **"New version available — Update now or continue your session."**
  4. The user can complete their active logging task and tap "Update" when ready to trigger `updateServiceWorker(true)`.

---

## 11. Directory & Codebase Architecture

```text
aura-spend/
├── public/
│   ├── favicon.ico
│   ├── manifest.webmanifest          # PWA App Manifest (Standalone, Display Minimal)
│   └── icons/                        # PWA Maskable & High-Res App Icons
├── src/
│   ├── components/
│   │   ├── common/                   # GlassCard, GlassButton, GlassInput, SpecularBadge
│   │   ├── calendar/                 # CalendarGrid, DayCell, MonthHeader, SpendingHeatmap
│   │   ├── tree/                     # StructuredTreeGraph, TreeNodeCard, TreeBranchConnector
│   │   ├── drawer/                   # QuickLogDrawer (Vaul), SmartLeafChips, NumpadKeypad
│   │   ├── reports/                  # MonthlyOverview, DonutDrilldown, WeekdayVelocityBar
│   │   └── settings/                 # ThemeSelector, BackupVaultCard, CurrencyPicker
│   ├── hooks/
│   │   ├── useCalendarMatrix.ts      # 7-col calendar matrix generator via date-fns
│   │   ├── useTransactions.ts        # Dexie reactive live queries for active date/month
│   │   ├── useCategoryTree.ts        # Computes hydrated CategoryTreeItem hierarchy
│   │   ├── useFinancialMath.ts       # Cents formatting & Hare-Niemeyer allocation engine
│   │   ├── useLeafShortcuts.ts       # Fast-path frequency indexer for 2-tap logging
│   │   └── useHapticFeedback.ts      # Tactile Web Vibration patterns
│   ├── services/
│   │   ├── storage/
│   │   │   ├── IExpenseRepository.ts # Master storage abstraction contract
│   │   │   ├── DexieDatabase.ts      # IndexedDB schema, composite indexes & migrations
│   │   │   ├── DexieRepository.ts    # Concrete local storage implementation
│   │   │   └── StorageContext.tsx    # Dependency injection provider for React tree
│   │   ├── export/
│   │   │   ├── pdfReportGenerator.ts # jsPDF financial report builder
│   │   │   └── csvExporter.ts        # PapaParse CSV generator
│   │   └── security/
│   │       └── cryptoBackup.ts       # AES-GCM encryption for backup snapshots
│   ├── stores/
│   │   ├── useAppStore.ts            # Selected date, active drawer, subtree filter
│   │   └── useThemeStore.ts          # Active theme, accent tokens, and privacy shield
│   ├── types/
│   │   └── models.ts                 # Strict TypeScript domain interfaces
│   ├── utils/
│   │   ├── currency.ts               # Integer Cents <-> Display String conversion
│   │   ├── mathAllocation.ts         # Hare-Niemeyer Largest Remainder implementation
│   │   └── validation.ts             # Valibot schemas for forms and backup verification
│   ├── styles/
│   │   └── index.css                 # Tailwind CSS & Liquid Glass theme variables
│   ├── App.tsx                       # Main Application Shell & View Navigation
│   ├── main.tsx                      # App Bootstrap, iOS Storage Lock & Service Worker
│   └── registerServiceWorker.ts      # PWA prompt-mode lifecycle controller
├── package.json
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

---

## 12. Design Tokens & Liquid Glass CSS Variables

```css
/* src/styles/index.css */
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
    
    --accent-primary: #7FE3B5;
    --accent-glow: rgba(127, 227, 181, 0.35);
    --status-caution: #FBBF24;
    --status-alert: #F87171;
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
    
    --accent-primary: #64DFDF;
    --accent-glow: rgba(100, 223, 223, 0.35);
    --status-caution: #FBBF24;
    --status-alert: #FB7185;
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
    --accent-primary: #0D9488;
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
    --accent-primary: #00F5D4;
  }
}
```

---

## 13. Development & Scaffolding Commands

When approved to initialize the codebase:

```bash
# 1. Initialize Vite + React 19 + TypeScript template
npx -y create-vite@latest aura-spend --template react-ts
cd aura-spend

# 2. Install Offline-First Database, Math, State & Validation Libraries
npm install dexie dexie-react-hooks zustand valibot currency.js uuid date-fns

# 3. Install Mobile Drawers, Styling, Animations & Notifications
npm install tailwindcss @tailwindcss/vite clsx tailwind-merge vaul lucide-react framer-motion sonner

# 4. Install Visualizations, In-Browser Exporters & PWA Engine
npm install recharts jspdf jspdf-autotable papaparse vite-plugin-pwa

# 5. Install TypeScript Types
npm install -D @types/uuid @types/papaparse

# 6. Start Dev Server
npm run dev
```

---

## 14. Summary & Hand-Off Intent for Agents

This specification is the single source of truth for **AuraSpend**. Every agent developing any slice of this application (from database repositories to calendar matrices, tree graphs, and PDF exporters) must uphold the invariants:
1. **Zero Float arithmetic in DB** (`Integer Cents`).
2. **UUIDv4** across all models.
3. **Repository Pattern** decoupling.
4. **2-Tap logging** via Leaf Shortcut Indexing.
5. **GPU Layer Isolation** for 60fps Liquid Glass rendering.
6. **Hare-Niemeyer** math for zero-drift budget allocation.
