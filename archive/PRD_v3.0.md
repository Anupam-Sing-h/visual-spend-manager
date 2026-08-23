# Master Product Requirements Document (PRD) — AuraSpend v3.0

**Project Name:** AuraSpend  
**Product Title:** Calendar-Centric Personal Expense Management & Tactile Financial Health PWA  
**Target Platform:** Mobile-First Offline Progressive Web App (PWA) / Responsive Web App (Optimized for iPhone 390×844pt to 4K Desktop)  
**Core Framework:** Next.js 15 (App Router) + React 19 + TypeScript + Dexie.js (IndexedDB) + Serwist PWA Engine  
**Design System Paradigm:** Native iOS 18/26 Two-Material Architecture (Flat Content Layer + Liquid Glass Control Layer)  
**Primary References:** [`NEXTJS_ARCHITECTURE_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md), [`UI_DESIGN_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md), [`UI_VERIFICATION_CHECKLIST.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_VERIFICATION_CHECKLIST.md), [`stitch/manifest.json`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/manifest.json)

---

## 1. Executive Summary & Product Vision

### 1.1 The Vision
**AuraSpend** is a calm, tactile, and uncompromising personal financial management application that reimagines personal budgeting around a **calendar-centric mental model**. 

Traditional expense trackers force users into tedious form filling and detached monthly totals that fail to build intuition about daily spending habits. AuraSpend elevates the calendar from a secondary date-picker into the **central interactive command hub** of financial life:
* Every date cell communicates daily spend velocity through subtle pastel heatmaps.
* Upcoming fixed bills and subscriptions are visualized directly on future dates.
* Logging routine expenses requires only **2 taps** via dynamic leaf-shortcut indexing.
* All data remains **100% private, local, and offline-first** in the user's browser, protected by client-side AES-GCM encryption and persistent IndexedDB storage, with a clean hybrid migration path to Supabase cloud sync.

### 1.2 Target Audience & Core Use Cases
1. **The Tactical Daily Budgeter:** Needs to log coffee, groceries, and transit in `<3 seconds` without friction or cloud login barriers.
2. **The Visual Cashflow Planner:** Wants to see the entire month at a glance, understanding exactly which days experienced high spending velocity and which upcoming bills will impact cash reserves.
3. **The Deep-Dive Analyst:** Desires structured multi-tier category drill-downs (Parent $\rightarrow$ Sub-category $\rightarrow$ Leaf) with interactive donut charts and zero-penny rounding errors.
4. **The Privacy-Conscious User:** Refuses to connect bank credentials to untrusted servers; insists on offline local storage, client-side data vault backups, and manual export/import.

---

## 2. Core Mental Model & Five Product Pillars

```
+---------------------------------------------------------------------------------------------------+
|                                      CORE MENTAL MODEL HIERARCHY                                  |
|                                                                                                   |
|  1. CALENDAR AS THE HOME SCREEN:                                                                  |
|     The calendar is the primary dashboard. Every date cell displays real-time total expenses,     |
|     a spending velocity background tint, and recurring bill commitment markers.                   |
|                                                                                                   |
|  2. STRICT TWO-TIER CATEGORY TAXONOMY:                                                            |
|     Every expense belongs to a clean Parent Category -> Sub-Category hierarchy                    |
|     (e.g., Food & Dining -> Cafes & Coffee). Enables macro rollups with micro precision.          |
|                                                                                                   |
|  3. TOP-DOWN DRILL-DOWN ANALYTICS:                                                                |
|     Monthly reports drill smoothly from macro financial health (Net Savings, Inflow/Outflow) into |
|     interactive category donuts, sub-category distributions, and date-grouped transaction ledgers.|
|                                                                                                   |
|  4. THE TWO-MATERIAL SYSTEM (FLAT DATA vs. LIQUID GLASS):                                         |
|     Rigid separation between solid, high-contrast readable data (Flat Content Layer) and          |
|     floating, translucent UI controls (Liquid Glass Layer with specular refraction).              |
|                                                                                                   |
|  5. 100% OFFLINE-FIRST LOCAL DATA VAULT:                                                          |
|     Instant 0ms latency on all actions. Complete offline functionality with IndexedDB, client     |
|     AES-GCM encryption, in-browser PDF/CSV generation, and PWA standalone installability.         |
+---------------------------------------------------------------------------------------------------+
```

---

## 3. Master Screen Inventory & User Journeys (In Logical First-Open Flow)

AuraSpend contains **18 high-fidelity screen templates** organized across 4 primary navigation tabs and contextual bottom drawers.

```mermaid
graph TD
    subgraph GlobalShell ["Global Liquid Glass 4-Tab Navigation Bar"]
        TAB1["Tab 1: Calendar Hub"]
        TAB2["Tab 2: Categories"]
        TAB3["Tab 3: Reports & Analytics"]
        TAB4["Tab 4: Settings & Vault"]
    end

    subgraph CalendarJourneys ["1. Calendar Hub & Logging Flow"]
        TAB1 --> S1["Screen 1: Calendar Month View"]
        S1 <-->|Toggle Switch| S2["Screen 2: Calendar Week View"]
        S1 -->|Tap Date Cell| S3["Screen 3: Day Detail Sheet"]
        S1 & S3 -->|Tap '+' FAB| S4["Screen 4: Quick-Log (Amount & Category)"]
        S4 -->|Optional Details| S5["Screen 5: Add Expense Details"]
        S1 -->|Tap Bill Dot| S6["Screen 6: Recurring Bill Details"]
    end

    subgraph CategoryJourneys ["2. Category Taxonomy & Tree Engine"]
        TAB2 --> S7["Screen 7: Category Manager (2-Tier List)"]
        S7 <-->|Segment Switch| S8["Screen 8: Spatial Linear Tree Graph"]
        S7 & S8 -->|Tap '+' / Edit Node| S9["Screen 9: Add/Edit Category Modal"]
    end

    subgraph ReportJourneys ["3. Monthly Reports & Ledger"]
        TAB3 --> S10["Screen 10: Monthly Report - Overview"]
        S10 <-->|Sub-tab: Categories| S11["Screen 11: Category Donut & Drill-down"]
        S10 <-->|Sub-tab: Trends| S12["Screen 12: Spending Trends & Velocity"]
        S11 -->|Tap Category Row| S13["Screen 13: Filtered Transaction Ledger"]
    end

    subgraph SettingsJourneys ["4. Settings & Vault Management"]
        TAB4 --> S14["Screen 14: Settings Main"]
        S14 -->|Appearance| S15["Screen 15: Theme & Accent Picker"]
        S14 -->|Data Management| S16["Screen 16: Backup & Restore Vault"]
    end

    subgraph DocumentationAndPrototype ["5. Prototype Shell & Design Documentation"]
        S17["Screen 17: Interactive Prototype App Shell"]
        S18["Screen 18: Design System & Style Guidelines Documentation"]
    end
```

---

### Detailed Screen Specifications

#### Category 1: Calendar Hub & Expense Logging

```
+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 1: Calendar Home - Month View                                                                                           |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | 4a646ec94c074df98f8bfdb5ba361aeb                                                                           |
| Local Prototype   | stitch/screens/4a646ec94c074df98f8bfdb5ba361aeb_calendar_home_month_view.html                              |
| Screenshot Image  | stitch/screens/4a646ec94c074df98f8bfdb5ba361aeb_calendar_home_month_view.png                               |
| Role & Purpose    | Default landing view. Displays 7-column monthly calendar with daily spend totals, velocity heatmap, & KPI. |
| Key UI Elements   | Month navigation header, Month KPI summary card (Spent, Budget, Remaining), 7-day header (Mon-Sun),        |
|                   | 31 date cells with tabular sums and heatmap backgrounds, upcoming bill commitment chips, floating '+' FAB. |
| Material Layer    | Flat Content (Canvas, Cards, Cells) + Liquid Glass (Tab Bar, FAB, Top Sticky Header).                       |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 2: Calendar Home - Week View                                                                                            |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | 8e84c5052db54a18aeff09512da7636a                                                                           |
| Local Prototype   | stitch/screens/8e84c5052db54a18aeff09512da7636a_calendar_home_week_view.html                               |
| Screenshot Image  | stitch/screens/8e84c5052db54a18aeff09512da7636a_calendar_home_week_view.png                                |
| Role & Purpose    | High-granularity horizontal week strip with expanded hourly/daily vertical transaction timeline.           |
| Key UI Elements   | 7-day horizontal date selector cards, Day total badge, Chronological transaction cards with icons, FAB.   |
| Material Layer    | Flat Content (Cards, Timeline) + Liquid Glass (Tab Bar, FAB).                                              |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 3: Day Detail Sheet                                                                                                     |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | 388bbefb54f2404a82f339ffabe21f58                                                                           |
| Local Prototype   | stitch/screens/388bbefb54f2404a82f339ffabe21f58_day_detail_sheet.html                                        |
| Screenshot Image  | stitch/screens/388bbefb54f2404a82f339ffabe21f58_day_detail_sheet.png                                         |
| Role & Purpose    | Native touch bottom sheet sliding up when any calendar date is tapped. Full breakdown of daily spend.     |
| Key UI Elements   | Drag handle indicator, Selected Date Title (e.g., 'Friday, Aug 14, 2026'), Total Spent Pill, Grouped       |
|                   | transaction list with category badges, notes, timestamps, quick 'Log on this Day' button.                  |
| Material Layer    | Liquid Glass Bottom Sheet (28px top radii, 20px blur, specular rim) + Flat Content list rows.              |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 4: Add Expense - Amount & Category (Step 1 / Quick-Log)                                                                 |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | 567992ee0bd344dfb8908f518f834e4c                                                                           |
| Local Prototype   | stitch/screens/567992ee0bd344dfb8908f518f834e4c_add_expense_amount_category.html                           |
| Screenshot Image  | stitch/screens/567992ee0bd344dfb8908f518f834e4c_add_expense_amount_category.png                            |
| Role & Purpose    | Ultra-fast numeric logging interface. The core of the 2-Tap Quick Logging engine.                          |
| Key UI Elements   | 48px bold currency display ($0.00), Dynamic Top 6 Leaf Shortcut chips (Coffee, Groceries, Dining, etc.),    |
|                   | 2-tier Category grid picker, Custom haptic 12-key numeric keypad, 'Add Details' expansion button.          |
| Material Layer    | Liquid Glass Sheet container + Flat Content keypad buttons and amount display.                             |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 5: Add Expense - Details (Step 2 / Metadata Entry)                                                                      |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | b2bfa192258149ea91c8903738dff34d                                                                           |
| Local Prototype   | stitch/screens/b2bfa192258149ea91c8903738dff34d_add_expense_details.html                                   |
| Screenshot Image  | stitch/screens/b2bfa192258149ea91c8903738dff34d_add_expense_details.png                                    |
| Role & Purpose    | Supplementary metadata sheet for logging notes, date override, tags, recurring toggles, & receipt photos.  |
| Key UI Elements   | Date picker field, Note text area, Tag selector pills, Recurring frequency segmented control, Photo upload.|
| Material Layer    | Liquid Glass Sheet container + Flat Content form rows with 1px hairlines.                                  |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 6: Recurring Bill Details                                                                                               |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | b621b8e09f36433fa9749fcabc0d3512                                                                           |
| Local Prototype   | stitch/screens/b621b8e09f36433fa9749fcabc0d3512_recurring_bill_details.html                               |
| Screenshot Image  | stitch/screens/b621b8e09f36433fa9749fcabc0d3512_recurring_bill_details.png                                |
| Role & Purpose    | Modal detail sheet when tapping an upcoming bill indicator on the calendar.                                |
| Key UI Elements   | Merchant icon, Bill title (e.g., 'Figma Professional'), Amount, Due Date badge, 'Mark Paid' toggle, Auto-log|
| Material Layer    | Liquid Glass Modal Sheet + Flat Content info rows.                                                         |
+--------------------------------------------------------------------------------------------------------------------------------+
```

---

#### Category 2: Category Taxonomy & Hierarchy Engine

```
+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 7: Category Manager (2-Tier Grouped List View)                                                                          |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | 11d7a189ceb64210ae5013543197460a                                                                           |
| Local Prototype   | stitch/screens/11d7a189ceb64210ae5013543197460a_category_manager.html                                      |
| Screenshot Image  | stitch/screens/11d7a189ceb64210ae5013543197460a_category_manager.png                                       |
| Role & Purpose    | Master category management. Displays Parent Categories with collapsible Sub-Category rows.                 |
| Key UI Elements   | Segment switch (List vs. Tree), Total Categories count, Parent cards (Icon, Color, Budget, Spend bar),      |
|                   | Nested sub-category rows with 1px hairlines, Edit/Add Category CTA button.                                 |
| Material Layer    | Flat Content (Grouped Cards & Rows) + Liquid Glass (Tab Bar, Sticky Header).                               |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 8: Category Tree Graph (Spatial Linear Tree View)                                                                       |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | e3b9bb1520754c80a79e67233b9dbf32                                                                           |
| Local Prototype   | stitch/screens/e3b9bb1520754c80a79e67233b9dbf32_category_tree_graph.html                                   |
| Screenshot Image  | stitch/screens/e3b9bb1520754c80a79e67233b9dbf32_category_tree_graph.png                                    |
| Role & Purpose    | Visual structural tree graph showing root-to-leaf hierarchy with branch connector lines and spend rollups. |
| Key UI Elements   | SVG bezier tree connector lines, Root node pills, Interactive child node cards with spent/budget progress,  |
|                   | Node tap inspection sheet trigger, Live budget rollup badges.                                              |
| Material Layer    | Flat Content (Tree Canvas, Node Cards, Connector Lines) + Liquid Glass (Tab Bar, Node Inspector Drawer).   |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 9: Add/Edit Category Modal                                                                                              |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | bd66650bac3e4f4da2852dfef351918c                                                                           |
| Local Prototype   | stitch/screens/bd66650bac3e4f4da2852dfef351918c_add_edit_category_modal.html                               |
| Screenshot Image  | stitch/screens/bd66650bac3e4f4da2852dfef351918c_add_edit_category_modal.png                                |
| Role & Purpose    | Form sheet to create or edit categories, assign parent nodes, choose icons/colors, and set budget limits.  |
| Key UI Elements   | Name input, Parent selector dropdown, Curated color palette picker (6 curated hues), Icon picker grid,      |
|                   | Monthly budget cap input in integer cents, Archive/Delete options.                                          |
| Material Layer    | Liquid Glass Sheet container + Flat Content input surfaces.                                                |
+--------------------------------------------------------------------------------------------------------------------------------+
```

---

#### Category 3: Analytics, Reports & Transaction Ledger

```
+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 10: Monthly Report - Overview                                                                                           |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | e0944ac7f9d94c239bb1e38a8ee44409                                                                           |
| Local Prototype   | stitch/screens/e0944ac7f9d94c239bb1e38a8ee44409_monthly_report_overview.html                               |
| Screenshot Image  | stitch/screens/e0944ac7f9d94c239bb1e38a8ee44409_monthly_report_overview.png                                |
| Role & Purpose    | High-level monthly financial health summary. Compares total income, total spend, net savings, & burn rate.  |
| Key UI Elements   | Month selector header, Net Cashflow Hero card, Inflow vs Outflow KPI cards, Daily Burn Rate gauge,          |
|                   | Top 3 spending categories preview, Export PDF/CSV trigger buttons.                                         |
| Material Layer    | Flat Content (KPI Cards, Gauges) + Liquid Glass (Tab Bar, Sticky Header).                                  |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 11: Monthly Report - Categories (Donut & Drill-down)                                                                    |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | da1c6014557d4483aabd6afd1a8f93f2                                                                           |
| Local Prototype   | stitch/screens/da1c6014557d4483aabd6afd1a8f93f2_monthly_report_categories.html                             |
| Screenshot Image  | stitch/screens/da1c6014557d4483aabd6afd1a8f93f2_monthly_report_categories.png                              |
| Role & Purpose    | Interactive category breakdown. Tapping a donut segment filters the breakdown to sub-categories.           |
| Key UI Elements   | SVG Donut Chart with center total, Interactive legend, Ranked category list with progress bars, % shares,   |
|                   | and direct 'View in Ledger' deep-link buttons.                                                             |
| Material Layer    | Flat Content (Donut Canvas, Ranked List Cards) + Liquid Glass (Tab Bar, Sticky Header).                    |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 12: Monthly Report - Trends (Spending Velocity Curves)                                                                  |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | 2390ae6d49bc4b81876758de4de5c768                                                                           |
| Local Prototype   | stitch/screens/2390ae6d49bc4b81876758de4de5c768_monthly_report_trends.html                                 |
| Screenshot Image  | stitch/screens/2390ae6d49bc4b81876758de4de5c768_monthly_report_trends.png                                  |
| Role & Purpose    | Time-series spending analysis comparing weekday vs. weekend burn rates and cumulative monthly spend curve. |
| Key UI Elements   | Cumulative spend vs. budget ceiling line chart, Weekday vs Weekend bar chart, Peak spending days list.     |
| Material Layer    | Flat Content (Recharts Charts, Table Cards) + Liquid Glass (Tab Bar).                                      |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 13: Transaction Ledger (Date-Grouped Master History)                                                                    |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | c11b464a3da34c20b5548a266865c656                                                                           |
| Local Prototype   | stitch/screens/c11b464a3da34c20b5548a266865c656_transaction_ledger.html                                    |
| Screenshot Image  | stitch/screens/c11b464a3da34c20b5548a266865c656_transaction_ledger.png                                     |
| Role & Purpose    | Searchable, filterable, reverse-chronological transaction ledger with sticky date headers.                 |
| Key UI Elements   | Search bar, Filter chips (Type, Category, Date range), Sticky Date section headers (e.g., 'Today — Aug 14'),|
|                   | Grouped list rows with icon, category title, notes, and tabular currency values with 1px hairlines.        |
| Material Layer    | Flat Content (List rows, Search bar) + Liquid Glass (Tab Bar, Sticky Filter Bar).                          |
+--------------------------------------------------------------------------------------------------------------------------------+
```

---

#### Category 4: Settings, Themes & Data Vault

```
+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 14: Settings Main                                                                                                       |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | 85324582b0cb444c962a199a393aa9b3                                                                           |
| Local Prototype   | stitch/screens/85324582b0cb444c962a199a393aa9b3_settings.html                                              |
| Screenshot Image  | stitch/screens/85324582b0cb444c962a199a393aa9b3_settings.png                                               |
| Role & Purpose    | App preferences, currency selection, haptic toggles, privacy shield, and data management entry point.       |
| Key UI Elements   | iOS-style grouped settings sections (Preferences, Appearance, Security, Data Vault, About), chevron rows.  |
| Material Layer    | Flat Content (Grouped Cards & Rows) + Liquid Glass (Tab Bar).                                              |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 15: Theme & Accent Picker                                                                                               |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | fb37bd328ee14ad99736b6ace49b19a3                                                                           |
| Local Prototype   | stitch/screens/fb37bd328ee14ad99736b6ace49b19a3_theme_picker.html                                          |
| Screenshot Image  | stitch/screens/fb37bd328ee14ad99736b6ace49b19a3_theme_picker.png                                           |
| Role & Purpose    | Theme selector for 4 bespoke Liquid Glass palettes (Aurora Sage, Twilight Slate, Frost Light, OLED Black).|
| Key UI Elements   | Visual theme preview cards with live swatch displays, Checkmark indicator, Accent color selector pills.    |
| Material Layer    | Flat Content (Theme Cards) + Liquid Glass (Tab Bar, Specular Preview Cards).                               |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 16: Backup & Restore Vault                                                                                              |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | badb8cd8f717422dbfa5acbe80a426c8                                                                           |
| Local Prototype   | stitch/screens/badb8cd8f717422dbfa5acbe80a426c8_backup_restore.html                                         |
| Screenshot Image  | stitch/screens/badb8cd8f717422dbfa5acbe80a426c8_backup_restore.png                                          |
| Role & Purpose    | Offline security vault. Export password-encrypted JSON snapshots, restore data, export PDF/CSV reports.     |
| Key UI Elements   | Last Snapshot Timestamp card, 'Create Encrypted Snapshot' CTA, 'Restore from File' drag-and-drop zone,     |
|                   | Password protection modal prompt, 'Wipe All Local Data' danger zone button with confirmation modal.        |
| Material Layer    | Flat Content (Vault Cards, Danger Button) + Liquid Glass (Tab Bar, Password Prompt Modal).                 |
+--------------------------------------------------------------------------------------------------------------------------------+
```

---

#### Category 5: Prototype App Shell & Design System Documentation

```
+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 17: Interactive Prototype App Shell                                                                                     |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | f47e688c17474c46a4ac5d8e20f63748                                                                           |
| Local Prototype   | stitch/screens/f47e688c17474c46a4ac5d8e20f63748_auraspend_finance_app.html                                 |
| Role & Purpose    | Complete standalone responsive prototype shell with interactive tab routing and sample mock data.         |
+--------------------------------------------------------------------------------------------------------------------------------+

+--------------------------------------------------------------------------------------------------------------------------------+
| Screen 18: AuraSpend v3.0 Design Documentation                                                                                 |
+-------------------+------------------------------------------------------------------------------------------------------------+
| Screen ID         | 037b56e435214a29a9d45366943b627e                                                                           |
| Local Prototype   | stitch/screens/037b56e435214a29a9d45366943b627e_auraspend_v3_0_design_documentation.html                    |
| Role & Purpose    | In-depth markdown & HTML design system specification documenting typography scales, colors, and physics.   |
+--------------------------------------------------------------------------------------------------------------------------------+
```

---

## 4. Technical Architecture & Next.js Implementation Specs

All architecture and implementation rules are specified in [`NEXTJS_ARCHITECTURE_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md).

```mermaid
graph TD
    subgraph ClientRuntime ["Client-Side Runtime (100% Offline Capable)"]
        NextLayout["Next.js App Shell (Persistent Tab Layout)"]
        PWAEngine["@serwist/next PWA Worker (App Cache Storage)"]
        DexieDB["Dexie.js v4 IndexedDB (Local Primary Storage)"]
        ZustandStore["Zustand Store (Ephemeral UI State)"]
        MathEngine["currency.js + Hare-Niemeyer Remainder Engine"]
    end

    subgraph Phase2CloudLayer ["Phase 2 Cloud Sync Layer (Supabase)"]
        NextAPI["Next.js Route Handlers (/api/sync)"]
        ServerActions["Next.js Server Actions (SSR Auth)"]
        SupabaseDB[("Supabase PostgreSQL Database")]
    end

    NextLayout --> PWAEngine
    NextLayout --> DexieDB
    NextLayout --> ZustandStore
    NextLayout --> MathEngine
    DexieDB -.->|Outbox Queue Sync| NextAPI
    NextAPI --> ServerActions
    ServerActions --> SupabaseDB
```

### 4.1 Technology Stack Summary
* **Frontend Framework:** `Next.js 15` (App Router) + `React 19` + `TypeScript` (Strict Mode).
* **PWA & Offline Worker:** `@serwist/next` & `@serwist/sw` with `app/manifest.ts` (Pre-cached app shell, prompt-mode background updates).
* **Local Persistence:** `dexie` (v4) & `dexie-react-hooks` with repository pattern (`IExpenseRepository`).
* **Client UI State:** `zustand` (Active date, active drawer, subtree filter, active theme).
* **Validation:** `valibot` (0.8KB tree-shakeable validator).
* **Financial Math:** `currency.js` (Integer Cents arithmetic) + **Hare-Niemeyer Algorithm**.
* **Date Engine:** `date-fns` v4.
* **Styling & Physics:** `tailwindcss`, `vaul` (touch sheets), `framer-motion`, `lucide-react`, `sonner`.
* **Analytics & Exports:** `recharts`, `jspdf` + `jspdf-autotable`, `papaparse`.
* **Phase 2 Cloud Sync:** `@supabase/supabase-js` + `@supabase/ssr`.

---

## 5. Core Data Models & Database Schema

All database models inherit from `BaseEntity` with `UUIDv4` strings and `Integer Cents` to guarantee 100% cloud replication compatibility:

```typescript
// Core Data Contracts
export type UUID = string;
export type Cents = number; // $24.50 -> 2450

export interface BaseEntity {
  id: UUID;
  createdAt: string; // ISO 8601 UTC
  updatedAt: string; // ISO 8601 UTC
  isDeleted: boolean; // Soft-delete tombstone for sync
  syncStatus: 'local_only' | 'pending_upload' | 'synced' | 'conflict';
  version: number; // Monotonic revision counter for conflict resolution
}

export interface CategoryNode extends BaseEntity {
  name: string;
  icon: string; // Lucide icon name
  colorHex: string; // Hex code
  parentId: UUID | null; // null = Top-level Root
  orderIndex: number;
  monthlyBudgetCapCents?: Cents;
  isArchived?: boolean;
}

export interface Transaction extends BaseEntity {
  amountCents: Cents; // Strictly Integer Cents
  type: 'expense' | 'income' | 'transfer';
  date: string; // YYYY-MM-DD (Indexed for O(1) queries)
  time?: string; // HH:mm
  categoryId: UUID; // Foreign key referencing CategoryNode
  note?: string;
  tags?: string[];
  isRecurring: boolean;
  recurringFrequency?: 'weekly' | 'monthly' | 'yearly';
  receiptPhotoUri?: string;
}

export interface MonthlyBudgetConfig extends BaseEntity {
  monthYear: string; // YYYY-MM
  totalBudgetCapCents: Cents;
  dailyBurnCapCents?: Cents;
  paydayStartDay?: number; // 1 to 31
}

export interface AppSettings {
  theme: 'aurora-sage' | 'twilight-slate' | 'frost-light' | 'oled-black';
  accentColor: 'emerald' | 'violet' | 'cyan' | 'amber';
  currencyCode: string; // 'USD', 'EUR', 'INR', 'GBP'
  currencySymbol: string; // '$', '€', '₹', '£'
  autoSnapshotEnabled: boolean;
  lastSnapshotDate?: string;
  reduceTransparency: boolean;
  hapticFeedbackEnabled: boolean;
  privacyShieldEnabled: boolean;
}
```

---

## 6. Strict Engineering Invariants

```
+---------------------------------------------------------------------------------------------------+
|                                     STRICT ENGINEERING INVARIANTS                                 |
+----+-----------------------------------+----------------------------------------------------------+
| 1  | Integer Cents Rule                | NEVER store floats in DB or state. All money is stored   |
|    | (Zero Floating Points in DB)      | as integer cents ($24.50 -> 2450). Converted ONLY in UI. |
+----+-----------------------------------+----------------------------------------------------------+
| 2  | SSR-Safe Client Boundary          | Dexie, window, navigator, and IndexedDB must NEVER run   |
|    | (No SSR Hydration Crashes)        | in Server Components. Must use 'use client' boundaries.  |
+----+-----------------------------------+----------------------------------------------------------+
| 3  | Hydration-Proof Formatters        | Currency and dates must render in client components or   |
|    | (Zero Timezone/Locale Mismatch)   | have suppressHydrationWarning attributes.                |
+----+-----------------------------------+----------------------------------------------------------+
| 4  | UUIDv4 Primary Keys               | Every record generates a client UUIDv4 string. NEVER use |
|    | (Cloud-Ready Keys)                | auto-increment numbers.                                  |
+----+-----------------------------------+----------------------------------------------------------+
| 5  | Storage Repository Pattern        | UI components MUST NEVER import Dexie directly. All data |
|    | (Decoupled Data Layer)            | operations MUST go through IExpenseRepository.           |
+----+-----------------------------------+----------------------------------------------------------+
| 6  | 2-Tap Quick Logging Rule          | Dynamic leaf shortcut indexer must expose top 6 leaf     |
|    | (Leaf Shortcut Fast-Path)         | categories as 1-tap chips directly in the logging sheet. |
+----+-----------------------------------+----------------------------------------------------------+
| 7  | Hare-Niemeyer Budget Allocation   | Splitting parent budgets among child nodes must use the  |
|    | (Zero-Penny Rounding Loss)        | Largest Remainder Method to guarantee sum(child)===parent|
+----+-----------------------------------+----------------------------------------------------------+
| 8  | GPU Layer Isolation for Glass     | Apply transform: translateZ(0) and contain: paint on all |
|    | (60fps Mobile Performance)        | Liquid Glass surfaces to prevent mobile frame drops.     |
+----+-----------------------------------+----------------------------------------------------------+
| 9  | iOS Storage Eviction Lock         | Execute navigator.storage.persist() on bootstrap to      |
|    | (Safari Data Eviction Prevention) | prevent WebKit from purging IndexedDB after 7 days.      |
+----+-----------------------------------+----------------------------------------------------------+
| 10 | 100% Offline-First Functionality  | The app MUST boot and operate with zero network access.  |
|    | (Zero Server Dependency)          | Calculations, PDF reports, and charts run 100% locally.  |
+----+-----------------------------------+----------------------------------------------------------+
```

---

## 7. The Two-Material Design System & Theme Specifications

### 7.1 Material Layer Architecture
1. **Flat Content Layer (100% Solid Data Surfaces):**
   * Screen canvas backgrounds, transaction cards, calendar date cells, tree canvas & nodes, charts, tables, form fields, and numpad buttons.
   * **Rule:** Zero transparency, zero backdrop blur, zero decorative glow. Standardized with 1px razor-sharp hairlines (`#E5E5EA` light / `#38383A` dark).
2. **Liquid Glass Control Layer (Floating UI Surfaces):**
   * Bottom 4-tab navigation bar, circular Floating Action Button (FAB), modal bottom sheets (`Vaul`), and sticky navigation headers during scroll.
   * **Rule:** Translucent fill (70–85% opacity), `backdrop-filter: blur(20px) saturate(180%)`, thin specular top-lit edge (`rgba(255,255,255,0.6)`), and faint 0.5px lensed rim.

### 7.2 The 4 Curated Theme Palettes
* **Theme 1: Aurora Sage (Zen Biophilic - Default):** Dark canvas `#0F1412` with emerald/sage mesh undertones and Apple System Blue interactive accents.
* **Theme 2: Twilight Slate (Night Luxury):** Deep navy/slate canvas `#0B0F19` with cyan/violet specular highlights.
* **Theme 3: Frost Light (Daylight Editorial):** Pure daylight gray canvas `#F2F2F7` with solid `#FFFFFF` cards and translucent white liquid glass tab bars.
* **Theme 4: OLED Black (True Black):** Pure `#000000` canvas with high-contrast `#FFFFFF` typography and `#0A84FF` blue markers.

---

## 8. Quality Assurance & UI Verification Matrix

All screens must pass the verification framework defined in [`UI_VERIFICATION_CHECKLIST.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_VERIFICATION_CHECKLIST.md):
1. **Two-Material Boundary Test:** Verify that Liquid Glass does not bleed onto flat content cards, and flat content cards do not use blur.
2. **Tabular Numerals Test:** Verify that every currency display uses monospaced tabular figures (`tnum`) for exact vertical decimal alignment.
3. **Ergonomic Touch Test:** Verify that every clickable date, chip, button, and keypad key has a minimum bounding box of `44×44pt` (Apple HIG) / `48×48px`.
4. **Offline Resilience Test:** Verify that disconnecting Wi-Fi and reloading the application maintains 100% usability with no broken UI states or missing icons.
5. **Math Integrity Test:** Verify that budget sums across parent and child nodes match to the exact integer cent.

---

## 9. Implementation Roadmap

### Phase 1: Offline-First Next.js PWA (Immediate Milestone)
* **Sprint 1:** Scaffold Next.js 15 + React 19 + TypeScript + Tailwind CSS with Liquid Glass design tokens.
* **Sprint 2:** Implement `DexieDatabase` schema, `IExpenseRepository` implementation, and client storage provider.
* **Sprint 3:** Build `CalendarGrid`, `SpendingHeatmap`, `DayDetailDrawer`, and `QuickLogDrawer` with 2-tap shortcut indexing.
* **Sprint 4:** Implement `CategoryManager`, `CategoryTreeGraph`, and `Hare-Niemeyer` budget distribution engine.
* **Sprint 5:** Build `MonthlyOverview`, `CategoryDonut`, `SpendingTrends`, and `TransactionLedger`.
* **Sprint 6:** Setup `BackupRestoreVault` (AES-GCM JSON), `jsPDF` report exporter, `PapaParse` CSV generator, and `@serwist/next` PWA service worker.

### Phase 2: Supabase Hybrid Cloud Sync (Future Milestone)
* **Sprint 7:** Deploy Next.js Route Handlers (`/api/sync`) and Supabase PostgreSQL schema with UUIDv4 tables.
* **Sprint 8:** Implement background Outbox Queue sync worker with optimistic local writes and idempotent PostgreSQL upserts.
* **Sprint 9:** Enable Supabase SSR cookie authentication and multi-device cloud backup.

---

## 10. Document Registry & Master Cross-References

| Document | Description | Path |
| :--- | :--- | :--- |
| **Next.js Architecture Spec** | Technical specifications, Serwist PWA setup, Dexie repository, and SSR hydration guards | [`NEXTJS_ARCHITECTURE_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md) |
| **UI Design Specification** | Master UI/UX design system, screen layouts, material rules, and component tokens | [`UI_DESIGN_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md) |
| **UI Verification Checklist** | 16-screen QA audit matrix, compliance criteria, and inspection benchmarks | [`UI_VERIFICATION_CHECKLIST.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_VERIFICATION_CHECKLIST.md) |
| **Stitch Manifest Index** | Metadata index of all 18 downloaded screens, HTML prototypes, and screenshots | [`stitch/manifest.json`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/manifest.json) |
| **Design System Tokens** | Structured JSON tokens for colors, typography, spacing, and liquid glass styles | [`stitch/design_system/design_system.json`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/design_system/design_system.json) |
| **Design System Guidelines** | Design guidelines markdown for Apple HIG aesthetic and Liquid Glass physics | [`stitch/design_system/style_guidelines.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/design_system/style_guidelines.md) |
| **Screen Prototypes & Images** | Directory containing all 18 standalone HTML templates and PNG mockups | [`stitch/screens/`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens) |
