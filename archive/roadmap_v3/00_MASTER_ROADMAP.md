# AuraSpend v3.0 — Master Engineering Roadmap & Sprint Blueprint

**Project Name:** AuraSpend  
**Product Title:** Calendar-Centric Personal Expense Management & Tactile Financial Health PWA  
**Architecture:** Next.js 15 (App Router) + React 19 + TypeScript + Dexie.js (IndexedDB) + Serwist PWA + Tailwind CSS v4  
**Design Paradigm:** Native iOS 18/26 Two-Material Architecture (Flat Content Layer + Liquid Glass Control Layer)  

---

## 1. Executive Roadmap Architecture

This Master Roadmap breaks down the end-to-end development of AuraSpend into **8 organized, sequential, and dependency-locked Sprints**. Each Sprint is isolated into its own dedicated Markdown file inside the [`roadmap/`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/roadmap) directory, allowing you to copy-paste or reference individual files across different AI chat sessions or development environments without context loss.

```mermaid
graph TD
    subgraph Phase1 ["Phase 1: 100% Offline-First Client PWA"]
        S1["Sprint 01: Core Architecture, Design Tokens & Liquid Glass Foundations"]
        S2["Sprint 02: Storage Engine, Dexie Database & Financial Math"]
        S3["Sprint 03: Calendar Hub, Spending Heatmap & 2-Tap Quick-Log"]
        S4["Sprint 04: Category Taxonomy, Spatial Tree Graph & Rollups"]
        S5["Sprint 05: Analytics Reports, Category Donut & Master Ledger"]
        S6["Sprint 06: Data Vault, AES-GCM Encryption, Settings & Exports"]
        S7["Sprint 07: Serwist Service Worker, PWA Caching & 16-Screen QA Audit"]
    end

    subgraph Phase2 ["Phase 2: Hybrid Cloud Sync (Supabase Extension)"]
        S8["Sprint 08: Supabase PostgreSQL, Sync Outbox Worker & SSR Auth"]
    end

    S1 --> S2
    S2 --> S3
    S2 --> S4
    S3 --> S5
    S4 --> S5
    S2 --> S6
    S3 & S4 & S5 & S6 --> S7
    S7 --> S8
```

---

## 2. Master Sprint Index & Documentation Cross-Reference

| Sprint File | Sprint Title | Primary Screens | Core Milestones & Documentation Topics |
| :--- | :--- | :--- | :--- |
| [`SPRINT_01_CORE_FOUNDATION.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/roadmap/SPRINT_01_CORE_FOUNDATION.md) | **Sprint 01: Core Foundation & Liquid Glass Design System** | Global Shell | Next.js 15 Scaffolding, Static Export (`output: 'export'`), Tailwind CSS v4 tokens, 4 Curated Palettes (`Aurora Sage`, `Twilight Slate`, `Frost Light`, `OLED Black`), `LiquidGlassTabBar`, `FloatingActionButton`, `GlassCard`, `HairlineDivider`. |
| [`SPRINT_02_STORAGE_DATABASE_MATH.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/roadmap/SPRINT_02_STORAGE_DATABASE_MATH.md) | **Sprint 02: Storage Engine, Dexie DB & Financial Math** | Domain Layer | Strict Domain Models (`UUID`, `Integer Cents`), Valibot Schemas, Dexie.js v4 IndexedDB with Compound Indexes, SSR-Safe Client Singleton, `IExpenseRepository` Contract & `DexieRepository`, `currency.js` Math Engine, Hare-Niemeyer Remainder Allocation. |
| [`SPRINT_03_CALENDAR_LOGGING_FLOW.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/roadmap/SPRINT_03_CALENDAR_LOGGING_FLOW.md) | **Sprint 03: Calendar Hub & 2-Tap Quick Logging Flow** | Screens 1, 2, 3, 4, 5, 6 | 7-Column Calendar Matrix (`date-fns` v4), Heatmap Velocity Tints, Week Horizontal Strip & Timeline, `Vaul` Day Detail Sheet, 2-Tap Quick-Log Engine with Top 6 Leaf Shortcut Chips, 12-Key Haptic Keypad, Recurring Bill Details Modal. |
| [`SPRINT_04_CATEGORY_TAXONOMY_TREE.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/roadmap/SPRINT_04_CATEGORY_TAXONOMY_TREE.md) | **Sprint 04: Category Taxonomy & Spatial Tree Graph** | Screens 7, 8, 9 | 2-Tier Grouped List Category Manager, Spatial 2D Tree Graph with SVG Orthogonal Bezier Splines, Node Edit Bottom Sheet, Add/Edit Category Modal, Live Icon Preview, Hare-Niemeyer Budget Rollup, Leaf Indexer Hook. |
| [`SPRINT_05_ANALYTICS_REPORTS_LEDGER.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/roadmap/SPRINT_05_ANALYTICS_REPORTS_LEDGER.md) | **Sprint 05: Analytics Reports, Donut & Master Ledger** | Screens 10, 11, 12, 13 | Monthly Overview Net Cashflow Hero Card, Inflow/Outflow Gauge, Daily Burn Rate, Interactive Recharts SVG Donut Chart with Segment Pullout, Sub-category Drill-down, Weekday vs. Weekend Velocity Chart, Date-Grouped Searchable Ledger. |
| [`SPRINT_06_DATA_VAULT_SETTINGS_EXPORTS.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/roadmap/SPRINT_06_DATA_VAULT_SETTINGS_EXPORTS.md) | **Sprint 06: Data Vault, Client Crypto & Settings** | Screens 14, 15, 16 | iOS Grouped Settings, Theme & Accent Picker with Miniature UI Previews, Web Crypto AES-GCM 256-bit Encrypted JSON Vault Snapshot, `jsPDF` + `jspdf-autotable` Client PDF Generator, `PapaParse` CSV Exporter, `navigator.storage.persist()`. |
| [`SPRINT_07_PWA_OFFLINE_QA_AUDIT.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/roadmap/SPRINT_07_PWA_OFFLINE_QA_AUDIT.md) | **Sprint 07: Serwist PWA Caching & 16-Screen QA Audit** | All 16 Screens | `@serwist/next` Service Worker Configuration, Next.js RSC Payload Pre-caching, Offline Prompt Update Toast, 16-Screen Journey QA Verification, Two-Material Boundary Audit, Tabular Numbers Verification, 60fps GPU Profiling. |
| [`SPRINT_08_SUPABASE_CLOUD_SYNC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/roadmap/SPRINT_08_SUPABASE_CLOUD_SYNC.md) | **Sprint 08: Supabase Hybrid Cloud Sync (Phase 2)** | Cloud Sync Layer | Supabase PostgreSQL Schema, UUIDv4 Tables, RLS Policies, Next.js `/api/sync` Route Handlers, SSR Cookie Auth, Background Outbox Queue Sync Worker, Optimistic Local Writes, Idempotent PostgreSQL Upserts. |

---

## 3. Strict Engineering & Architectural Invariants

All implementation tickets across all Sprints must strictly comply with the **12 Core Invariants**:

```
+---------------------------------------------------------------------------------------------------+
|                                 STRICT ARCHITECTURAL INVARIANTS                                   |
+----+-----------------------------------+----------------------------------------------------------+
| 1  | Phase 1: Static Export Mandate    | Enforce `output: 'export'` in next.config.ts for Phase 1.|
|    | (Zero SSR & Pure SPA Build)       | Guarantees offline SPA routing without SSR DB crashes.   |
+----+-----------------------------------+----------------------------------------------------------+
| 2  | Integer Cents Rule                | NEVER store floats in DB or state. All money is stored   |
|    | (Zero Floating Points in DB)      | as integer cents ($24.50 -> 2450). Converted ONLY in UI. |
+----+-----------------------------------+----------------------------------------------------------+
| 3  | SSR-Safe Client Boundary          | Dexie, window, navigator, and IndexedDB must NEVER run   |
|    | (No Hydration Crashes)            | in Server Components. Use 'use client' + ClientOnly.     |
+----+-----------------------------------+----------------------------------------------------------+
| 4  | Tabular Numerals Rule             | Apply `tnum` / `tabular-nums` on ALL currency values.    |
+----+-----------------------------------+----------------------------------------------------------+
| 5  | UUIDv4 Primary Keys               | Every record generates a client UUIDv4 string. NEVER use |
|    | (Cloud-Ready Keys)                | auto-increment numeric IDs.                              |
+----+-----------------------------------+----------------------------------------------------------+
| 6  | Storage Repository Pattern        | UI components MUST NEVER import Dexie directly. All data |
|    | (Decoupled Data Layer)            | operations MUST go through IExpenseRepository.           |
+----+-----------------------------------+----------------------------------------------------------+
| 7  | 2-Tap Quick Logging Rule          | Dynamic leaf shortcut indexer must expose top 6 leaf     |
|    | (Leaf Shortcut Fast-Path)         | categories as 1-tap chips directly in the logging sheet. |
+----+-----------------------------------+----------------------------------------------------------+
| 8  | Hare-Niemeyer Budget Allocation   | Splitting parent budgets among child nodes must use the  |
|    | (Zero-Penny Rounding Loss)        | Largest Remainder Method to guarantee sum(child)===parent|
+----+-----------------------------------+----------------------------------------------------------+
| 9  | Two-Material System Separation    | Flat data surfaces NEVER use glass/blur; Liquid Glass is |
|    | (Strict Material Boundary)        | restricted strictly to Tab Bar, FAB, and Bottom Sheets.  |
+----+-----------------------------------+----------------------------------------------------------+
| 10 | GPU Layer Isolation for Glass     | Apply transform: translateZ(0) and contain: paint on all |
|    | (60fps Mobile Performance)        | Liquid Glass surfaces to prevent mobile frame drops.     |
+----+-----------------------------------+----------------------------------------------------------+
| 11 | iOS Storage Eviction Lock         | Execute navigator.storage.persist() on bootstrap to      |
|    | (Safari Data Eviction Prevention) | prevent WebKit from purging IndexedDB after 7 days.      |
+----+-----------------------------------+----------------------------------------------------------+
| 12 | 100% Offline-First Functionality  | The app MUST boot and operate with zero network access.  |
|    | (Zero Server Dependency)          | Calculations, PDF reports, and charts run 100% locally.  |
+----+-----------------------------------+----------------------------------------------------------+
```

---

## 4. How to Execute These Sprints in Separate AI Chats

To execute any part of this project with maximum focus and zero hallucination:
1. Open a new chat session.
2. Provide the target Sprint file: e.g., `@roadmap/SPRINT_01_CORE_FOUNDATION.md`.
3. Provide the referenced specification files: e.g., `@NEXTJS_ARCHITECTURE_SPEC.md`, `@UI_DESIGN_SPEC.md`, `@TECH_STACK_SPEC.md`.
4. Instruct the AI assistant to implement the tickets sequentially as specified in the Sprint file.
5. Verify against the automated tests and acceptance checklist provided at the end of each Sprint.
