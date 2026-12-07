# AuraSpend v4.0-alpha — Master Product Requirements Document

**Project Name:** AuraSpend  
**Product Title:** Calendar-Centric Personal Expense Management & Tactile Financial Health PWA  
**Document Version:** 4.0-alpha (Canonical product requirements)  
**Supersedes:** [`archive/PRD_v3.0.md`](../archive/PRD_v3.0.md) — retained verbatim as frozen history  
**Companion Document:** [`alpha/TECH_STACK.md`](./TECH_STACK.md) — canonical engineering blueprint  
**Target Platform:** Mobile-First Offline Progressive Web App (PWA) / Responsive Web App (iPhone 390×844pt primary → 4K desktop)  
**Core Framework:** Next.js 15 (App Router, static export) + React 19 + TypeScript strict + Dexie.js v4 (IndexedDB) + Serwist PWA — **Next.js is a deliberate strategic choice**: Phase 2 cloud sync (Supabase) requires Route Handlers, Server Actions, and SSR cookie auth, which no other candidate framework provides without migration.  
**Design Paradigm:** Native iOS 18/26 Two-Material Architecture (Flat Content Layer + Liquid Glass Control Layer)

---

## 0. Document Authority & Amendment Policy

| Rule | Detail |
| :--- | :--- |
| Canonical source | This document defines product scope and behavior. Engineering implementation details live exclusively in `TECH_STACK.md`. |
| Legacy layout | Historical documents are frozen in `../archive/` (see `../archive/README.md`); ACTIVE design references live in `../design/`; `stitch/` remains at root, untouched. |
| Retired document | `archive/TECH_STACK_SPEC_Vite_v2.1_RETIRED.md` (Vite-based v2.1) is **excluded from consideration** by product decision. |
| Amendment policy | Additive only; every change is logged below and in `TECH_STACK.md` §23. |

### 0.1 What Changed vs v3.0 and Why

| # | Change | Reason |
| :-- | :--- | :--- |
| A1 | Haptic feedback redefined as Android enhancement with a mandatory iOS fallback ladder | `navigator.vibrate` does not exist on iOS — the primary target platform |
| A2 | Receipt photos stored as encrypted-vault-portable Blobs (never Base64 at rest) | Storage/sync efficiency; IndexedDB-native Blob support |
| A3 | Settings persisted as a fixed singleton record (`app-settings`) | Fixes schema/type mismatch carried from v3.0 |
| A4 | IDs generated natively via `crypto.randomUUID()`; currency display via `Intl.NumberFormat` | Platform APIs replace the `uuid` and `currency.js` packages (zero bundle cost) |
| A5 | PDF reports default to a print-pipeline; jsPDF demoted to an open decision gate | jsPDF default fonts cannot render ₹; print pipeline is Unicode-safe and dependency-free |
| A6 | Charts default to a custom SVG kit (~3 KB); Recharts demoted to an open decision gate | Four chart types don't justify ~100 KB gzipped in a mobile-first PWA |
| A7 | Formal performance budgets + CI enforcement added | The 60fps/offline promises were previously unenforceable |
| A8 | Test mandates added (unit/integration/component/E2E/a11y) | Financial math correctness and offline resilience require automated proof |
| A9 | Platform capability matrix + graceful-degradation requirements added (§4) | iOS install, haptics, persistence quota all behave differently than assumed in v3.0 |
| A10 | Vault cryptography fully specified (PBKDF2-SHA256 ≥600k iterations, salt, IV policy) | v3.0 said "AES-GCM" without key derivation — unusable as spec |
| A11 | Heatmap bands, KPI math, leaf-shortcut scoring given exact formulas (§6, §7) | Removes interpretation drift between design and engineering |
| A12 | FR-CAT-04 delete-guard extended to **active child categories** (no orphaned subtrees) | Implemented in Sprint-02 repository (report deviation #6); Sprint-04 guided flow resolves both blocker classes |
| A13 | Icon registry kept at **33 curated keys + legacy aliases** (`cart`/`bag` resolve, never break old data); drift-guard test pins list ≡ map | Review F2 decision: keep universe, amend spec instead of trimming |
| A14 | Ledger made reachable beyond reports drill-down (**FR-DAY-04** day-sheet link) and exports its **filtered view via the print/PDF pipeline** (**FR-LDG-05**) | Ledger was reachable only via donut deep-link; exports previously lived only in Reports/Settings |
| A15 | Ledger export prints the **filtered view grouped by day** (filter contract travels as print-route query params); categories gains the **shared month stepper** (**FR-CAT-07**); calendar month nav restyled to the **shared pill chrome** | Print showed whole months regardless of filters; categories had no month scoping; three headers used three different styles |
| A16 | Custom SVG chart kit kept, Recharts stays demoted (GATE G1 PASS, Sprint 05) | Covered trends scrubbing at ~3.4 KB gzip, 26× smaller than Recharts; budgets hold (TECH §23, 2026-08-27) |
| A17 | Premium-UX P0 trust & consistency decisions (2026-10-06, roadmap §10): **D1** deep fills + white text on v2 light themes, legacy 4 themes frozen byte-identical; **D6** KPIs always as-of-today (**FR-CAL-05** amendment); **D8** RC6 `PageHeader` kept; Quick-Log always opens on today + save toast with Undo (**FR-LOG-05** scope); over-budget copy states money (`₹518 over`) not percentages; vault card states backups-only encryption; 4 additive v2 themes (porcelain/sandstone/evergreen/midnight) | Unreadable accents, wrong-day logging, jumping projections, inaccurate privacy claim, shouting over-budget states; D2–D5, D7, D9–D10 stay open for P1–P3 |
| A18 | Premium-UX P1 signature moments, tickets P1-01–P1-10 (2026-10-08, branch `feat/premium-ux-p1-v2`, unpushed): **D2** resolved — legacy freeze holds, colour v2 ships in v2 themes only; **D4** stroke-icon compositions (no illustrations); **D5** horizontal swipe moves prev/next period only; **D7** all new behaviours approved as additive FRs (onboarding, long-press, row swipe, shortcuts, sound, sample data); **D3** (font) deferred to P1-12 at the latest, **D9–D10** stay open. Delivered: motion tokens (`lib/motion.ts`), `<Money>` rollout, data-viz palette + P3 boost, segmented restyle + today disc, log→land + rolling numbers, one swipe model, heatmap bloom, 3-step onboarding + seed-once starter taxonomy + category choice with Quick-Log prefill, calm empty states with discovery CTAs, Quick-Log polish. Reports size gate red (~49.5/40KB Dexie attribution) deferred as issue #5 with an honest CI gate (PR #6); currency picker deferred to a later owner plan | Owner constraints (frozen legacy, no-illustrations rule), swipe-mode ambiguity, first-run heat calibration, undiscoverable routes; size/product-budget call needs post-feature bundle stability |
| A19 | Calendar initial-JS budget raised 180 KB → **215 KB** (§8.1, owner sign-off 2026-10-09, Premium-UX P1-11 close-out): measured 209.8 KB after P0+P1 feature growth (baseline was 164.86 KB). Interim headroom only — **issue #5 stays OPEN**: the structural product fix (share Dexie into the shell baseline per `alpha/ISSUE_05_SIZE_GATE.md`, option (a)) is deferred post-features, not replaced. CI `build-budget` keeps failing loudly past the new cap. | Honest gate over silent skips; P2 needs room to build while the real fix waits its turn |
| A20 | Unified budget model (owner 2026-10-20, issue #19, ADR-001): the month budget is the primary hard ceiling; category caps are optional soft sub-envelopes; parent/child caps use envelope rollup, not addition; zero or missing means uncapped; over-allocation is a planning warning; month over is the only "over budget" state; category caps remain recurring; `dailyBurnCapCents` is heatmap calibration only and `paydayStartDay` is out of scope | Two independent budget systems produced contradictory over states and an additive/allocation contradiction; #10/#12/#13/#14/#18 are rescoped against this model |

---

## 1. Executive Summary & Product Vision

### 1.1 The Vision
AuraSpend is a calm, tactile, uncompromising personal finance app that reimagines budgeting around a **calendar-centric mental model**. Traditional trackers force tedious forms and detached monthly totals that never build intuition. AuraSpend elevates the calendar into the **central interactive command hub** of financial life:

- Every date cell communicates daily spend **velocity** through subtle pastel heatmaps.
- Upcoming fixed bills and subscriptions appear directly on future dates.
- Routine expenses log in exactly **2 taps** via dynamic leaf-shortcut chips.
- Data remains **100% private, local, and offline-first**, protected by client-side AES-GCM encrypted backups — with a clean, pre-planned hybrid migration path to Supabase cloud sync (Phase 2).

### 1.2 Problem Statement
| Pain today | AuraSpend answer |
| :--- | :--- |
| Logging friction kills habit formation | 2-tap Quick Log + haptic/spring tactile feedback |
| Monthly totals hide daily behavior | Per-day heatmap + week strip + burn-rate projection |
| Upcoming obligations invisible | Bill markers projected up to 90 days onto the grid |
| Cloud-first apps demand accounts and trust | Local vault, exportable encrypted snapshots, zero network dependency |

### 1.3 Success Metrics
1. **Logging speed:** median routine expense logged in < 3 seconds end-to-end.
2. **Offline integrity:** full feature parity with airplane mode; reload-safe.
3. **Math trust:** zero rounding drift across every parent/child budget rollup (proven by property tests).
4. **Performance:** budgets in §8.1 met on mid-tier Android, not just flagship iPhones.
5. **Installability:** Lighthouse PWA checks pass; standalone launch on iOS/Android.

---

## 2. Target Audience & Core Use Cases

1. **The Tactical Daily Budgeter** — logs coffee, groceries, transit in under 3 seconds, no login barriers, no network dependence.
2. **The Visual Cashflow Planner** — reads the whole month at a glance: which days ran hot, which upcoming bills will hit reserves.
3. **The Deep-Dive Analyst** — drills Parent → Sub-category → transactions through interactive donuts and ledgers with exact-cent integrity.
4. **The Privacy-Conscious User** — refuses bank credential sharing entirely; demands local storage, encrypted portable snapshots, manual import/export control.

---

## 3. Core Mental Model & Five Product Pillars

```
+---------------------------------------------------------------------------------------------------+
|                                   CORE MENTAL MODEL HIERARCHY                                     |
|                                                                                                   |
|  1. CALENDAR AS THE HOME SCREEN                                                                   |
|     Month grid is the default dashboard: per-day totals, velocity tints, bill markers, KPI card.  |
|                                                                                                   |
|  2. STRICT TWO-TIER CATEGORY TAXONOMY                                                             |
|     Parent -> Sub-category only (e.g., Food & Dining -> Cafes & Coffee). Macro rollups, micro     |
|     precision, no runaway nesting.                                                                |
|                                                                                                   |
|  3. TOP-DOWN DRILL-DOWN ANALYTICS                                                                 |
|     Monthly overview -> interactive category donut -> sub-categories -> date-grouped ledger.      |
|                                                                                                   |
|  4. THE TWO-MATERIAL SYSTEM                                                                       |
|     Rigid split: solid high-contrast data surfaces (Flat) vs floating translucent controls        |
|     (Liquid Glass). Blur never touches data.                                                      |
|                                                                                                   |
|  5. 100% OFFLINE-FIRST LOCAL DATA VAULT                                                           |
|     0ms actions, AES-GCM encrypted snapshots, in-browser exports, PWA installability,             |
|     pre-wired cloud future (Phase 2) that never compromises Phase 1 autonomy.                     |
+---------------------------------------------------------------------------------------------------+
```

---

## 4. Platform Requirements & Capability Matrix

### 4.1 Supported Baseline
| Class | Minimum | Notes |
| :--- | :--- | :--- |
| iPhone | Safari iOS 16.4+, installed-PWA preferred | Primary design target 390×844pt |
| Android | Chrome 110+ | Full capability tier incl. vibration |
| Desktop | Chrome/Edge/Safari/Firefox latest-2 | Responsive up to 4K; same features |

HTTPS is mandatory (secure context: Web Crypto, service worker, `crypto.randomUUID`).

### 4.2 Capability Degradation Matrix (Invariant: every row must degrade gracefully)
| Capability | iOS Safari/PWA | Android Chrome | Desktop | Fallback behavior |
| :--- | :--- | :--- | :--- | :--- |
| Vibration API | ✗ unsupported | ✓ | ✗ | Spring press-states always; audio tick optional |
| Install prompt event | ✗ (manual A2HS) | ✓ `beforeinstallprompt` | Chrome ✓ | Guided "Add to Home Screen" instructions sheet |
| Persistent storage grant | Often denied | Usually granted | Varies | Denied ⇒ backup-nudge banner + 14-day reminder cadence |
| Backdrop-filter | 16.4+ ✓ | ✓ | ✓ | `reduceTransparency` setting forces solid glass |
| Background Sync (Phase 2) | ✗ | ✓ | Partial | Sync worker polls on `online` event |

---

## 5. Master Screen Inventory & User Journeys

18 high-fidelity screen templates across 4 primary tabs plus contextual drawers.

```mermaid
graph TD
    subgraph GlobalShell ["Global Liquid Glass 4-Tab Navigation"]
        TAB1["Tab 1: Calendar Hub"]
        TAB2["Tab 2: Categories"]
        TAB3["Tab 3: Reports & Analytics"]
        TAB4["Tab 4: Settings & Vault"]
    end

    subgraph J1 ["Calendar Hub & Logging Flow"]
        TAB1 --> S1["Screen 1: Calendar Month View"]
        S1 <-->|"Toggle"| S2["Screen 2: Calendar Week View"]
        S1 -->|"Tap date cell"| S3["Screen 3: Day Detail Sheet"]
        S1 & S3 -->|"Tap '+' FAB"| S4["Screen 4: Quick-Log (Amount & Category)"]
        S4 -->|"Add Details"| S5["Screen 5: Expense Details"]
        S1 -->|"Tap bill dot"| S6["Screen 6: Recurring Bill Details"]
    end

    subgraph J2 ["Category Taxonomy & Tree Engine"]
        TAB2 --> S7["Screen 7: Category Manager"]
        S7 <-->|"Segment switch"| S8["Screen 8: Spatial Linear Tree Graph"]
        S7 & S8 -->|"Edit / '+' node"| S9["Screen 9: Add/Edit Category Modal"]
    end

    subgraph J3 ["Monthly Reports & Ledger"]
        TAB3 --> S10["Screen 10: Monthly Report Overview"]
        S10 <-->|"Sub-tab"| S11["Screen 11: Category Donut & Drill-down"]
        S10 <-->|"Sub-tab"| S12["Screen 12: Spending Trends"]
        S11 -->|"View in Ledger"| S13["Screen 13: Transaction Ledger"]
    end

    subgraph J4 ["Settings & Data Vault"]
        TAB4 --> S14["Screen 14: Settings Main"]
        S14 -->|"Appearance"| S15["Screen 15: Theme & Accent Picker"]
        S14 -->|"Data Management"| S16["Screen 16: Backup & Restore Vault"]
    end

    subgraph J5 ["Prototype Shell & Design Documentation"]
        S17["Screen 17: Interactive Prototype App Shell"]
        S18["Screen 18: Design System Documentation"]
    end
```

**Navigation rules:** persistent tab shell (no unmount flicker, < 100 ms perceived switches); FAB opens Quick-Log from Calendar contexts only; drawers are drag-dismissible with spring physics; back gestures close drawers before leaving routes.

---

## 6. Detailed Screen Specifications

> Prototype truth lives in `../stitch/screens/<id>_<name>.html` (+ `.png`). IDs below match `../stitch/manifest.json`.

### 6.1 Calendar Hub & Expense Logging

| # | Screen | Stitch ID | Purpose & Key Elements | Material |
| :- | :--- | :--- | :--- | :--- |
| 1 | Calendar Home — Month View | `4a646ec94c074df98f8bfdb5ba361aeb` | Default landing. Month header nav, KPI card (Spent / Budget / Remaining / Projected), Mon–Sun 7-column grid, per-cell tabular totals + velocity tint + bill dots (max 3 + overflow count), today highlight, `'+'` FAB | Flat cells/cards + Glass tab bar, FAB, sticky header |
| 2 | Calendar Home — Week View | `8e84c5052db54a18aeff09512da7636a` | Horizontal 7-day selector cards with day-total badges; chronological transaction timeline cards with category icons; FAB | Flat timeline + Glass tab bar/FAB |
| 3 | Day Detail Sheet | `388bbefb54f2404a82f339ffabe21f58` | Bottom sheet on cell tap: date title, Total Spent pill, grouped transaction list (badge, note, time), quick *"Log on this Day"* CTA | Glass sheet (28px radii, blur, specular rim) + flat rows |
| 4 | Add Expense — Amount & Category | `567992ee0bd344dfb8908f518f834e4c` | 48px bold amount display, Top-6 leaf shortcut chips, 2-tier category grid, custom 12-key keypad, *"Add Details"* expander | Glass sheet container + flat keypad/display |
| 5 | Add Expense — Details | `b2bfa192258149ea91c8903738dff34d` | Optional metadata: date override, note ≤ 500 chars, tags ≤ 5, recurrence segmented control, receipt photo attach (Blob, ≤ 5 MB) | Glass sheet + flat form rows w/ hairlines |
| 6 | Recurring Bill Details | `b621b8e09f36433fa9749fcabc0d3512` | Merchant icon/title, amount, due badge, *"Mark Paid"* toggle (creates tx + advances occurrence), auto-log option | Glass modal + flat info rows |

### 6.2 Category Taxonomy & Hierarchy Engine

| # | Screen | Stitch ID | Purpose & Key Elements | Material |
| :- | :--- | :--- | :--- | :--- |
| 7 | Category Manager | `11d7a189ceb64210ae5013543197460a` | List ⇄ Tree segment switch; parent cards (icon, color, budget bar, spend progress) with collapsible sub rows; counts; edit CTAs | Flat grouped cards + Glass tab bar/sticky header |
| 8 | Spatial Tree Graph | `e3b9bb1520754c80a79e67233b9dbf32` | SVG bezier branch connectors root→leaf; node pills/cards with spend/budget rollup badges; tap ⇒ inspector drawer | Flat tree canvas + Glass inspector drawer/tab bar |
| 9 | Add/Edit Category Modal | `bd66650bac3e4f4da2852dfef351918c` | Name (unique per parent), parent selector (depth ≤ 2 enforced), curated 6-hue palette, lucide icon grid, monthly budget cap (integer cents), archive/delete options | Glass sheet + flat inputs |

### 6.3 Analytics, Reports & Transaction Ledger

| # | Screen | Stitch ID | Purpose & Key Elements | Material |
| :- | :--- | :--- | :--- | :--- |
| 10 | Monthly Report — Overview | `e0944ac7f9d94c239bb1e38a8ee44409` | Net-cashflow hero card; Inflow/Outflow KPI pair; Daily Burn-Rate gauge (projected vs cap); Top-3 categories preview; Export PDF/CSV triggers | Flat KPI/gauges + Glass tab bar/header |
| 11 | Report — Categories | `da1c6014557d4483aabd6afd1a8f93f2` | Interactive SVG donut (center total); legend ⇄ ranked list sync; tap segment ⇒ sub-category drill-down; *"View in Ledger"* deep links | Flat donut canvas/ranked cards + Glass chrome |
| 12 | Report — Trends | `2390ae6d49bc4b81876758de4de5c768` | Cumulative spend line vs dashed budget ceiling (touch scrubber); weekday-vs-weekend average bars; Peak-5 days list | Flat charts/tables + Glass chrome |
| 13 | Transaction Ledger | `c11b464a3da34c20b5548a266865c656` | Search (note/category/tag); filter chips (Type, Category, Date range); reverse-chronological groups with sticky date headers (*"Today — Aug 14"*); windowed rows w/ hairlines | Flat list/search + Glass chrome/filter bar |

### 6.4 Settings, Themes & Data Vault

| # | Screen | Stitch ID | Purpose & Key Elements | Material |
| :- | :--- | :--- | :--- | :--- |
| 14 | Settings Main | `85324582b0cb444c962a199a393aa9b3` | iOS-grouped sections: Preferences (currency, haptics master, privacy shield, reduce transparency), Appearance, Security, Data Vault (usage/quota via `storage.estimate()`, last snapshot), About | Flat grouped cards + Glass tab bar |
| 15 | Theme & Accent Picker | `fb37bd328ee14ad9936b6ace49b19a3` | 4 palette preview cards with live mini-UI swatches + checkmark; accent pills (emerald/violet/cyan/amber) | Flat theme cards + Glass specular previews/tab bar |
| 16 | Backup & Restore Vault | `badb8cd8f717422dbfa5acbe80a426c8` | Last-snapshot card; *Create Encrypted Snapshot* (password ≥ 8 + strength meter); Restore drag-drop zone (validates + confirm replace-all); *Wipe All Data* danger zone (typed confirmation `"DELETE"`); PDF/CSV export entries | Flat vault cards + Glass password modal/tab bar |

### 6.5 Prototype Shell & Design System Documentation

| # | Screen | Stitch ID | Purpose |
| :- | :--- | :--- | :--- |
| 17 | Interactive Prototype App Shell | `f47e688c17474c46a4ac5d8e20f63748` | Standalone responsive reference shell w/ mock routing + sample data |
| 18 | Design Documentation | `037b56e435214a29a9d45366943b627e` | Markdown/HTML spec of type scale, colors, glass physics |

---

## 7. Functional Requirements

Acceptance criteria (AC) are testable statements; each FR ships with tests per `TECH_STACK.md` §17.

### 7.1 Calendar Hub — Month View
- **FR-CAL-01** Grid renders Monday-start 7-column matrix for any month/year incl. leap years; trailing/leading days muted but tappable (logs land on their true date).
- **FR-CAL-02** Each past/current day shows its integer-cents total formatted per active currency, right-aligned tabular figures.
- **FR-CAL-03** Velocity tint maps spend against effective daily cap `D = dailyBurnCapCents ?? totalBudgetCapCents ÷ daysInMonth`: `= 0` neutral · `≤ 25% D` tint-1 · `≤ 50% D` tint-2 · `≤ 100% D` tint-3 · `> D` coral over-budget. Exact hexes per theme come from design tokens; tint applies to flat cell background only. AMENDED (owner 2026-10-20, ADR-001): a zero or missing month cap means no budget, so the grid stays neutral; `dailyBurnCapCents` remains optional heatmap calibration only.
- **FR-CAL-04** Future dates show bill-commitment dots (≤ 3 + `+n` overflow) derived from active recurring definitions, horizon ≤ 90 days.
- **FR-CAL-05** KPI card: Spent MTD · Remaining (`cap − spent`) · Projected EOM (`spent ÷ daysElapsed × daysInMonth`) with amber ≥ 75% / coral ≥ 100% status accents. AMENDED (owner 2026-10-20, ADR-001): "over budget" means actual month spend strictly above cap; exactly at cap is "at limit"; projected over is labeled "projected over" or "over pace," never plain "over budget."
- **FR-CAL-06** Month swipe/arrows navigate instantly (< 100 ms perceived); selected month persists across sessions.
- **FR-CAL-07** One-time month-budget suggestion (issue #18, owner 2026-10-21): observation starts on the first Month-view evaluation that finds a saved non-deleted expense dated today or earlier, using the local calendar day and never an old transaction date. It stays silent until 14 complete local days exist, then samples the immediately preceding 14 complete days (excluding today) and requires at least one expense in each seven-day half. It offers at most once per vault lifetime, only for the current month while Month view is visible, with no drawer open, the document visible, settings loaded, currency confirmed, and no positive budget row including retained tombstones. `numerator = max(S × D, M × 14)` and `suggested = ceil(numerator ÷ (14 × 100)) × 100`, where `S` is the sample expense total, `D` is the target month's day count and `M` is target-month expense through today; the arithmetic is exact BigInt and invalid or uneditable results stay silent rather than clamp. All expense categories (including Uncategorized and materialized bills) count; income, tombstones, future transactions and unmaterialized bills do not. Accept, edit or skip happen inside one neutral card with inline validation; a successful save removes the card and confirms the amount and target month with the standard toast. A positive manual budget suppresses the offer even before observation begins, and viewed-month change, navigation or rollover consumes/retires it. A restore preserves a consumed marker from either settings row and only re-observes when neither side consumed it. Calculated amounts and drafts are never persisted in settings.

### 7.2 Week View
- **FR-WEEK-01** Horizontal 7-day selector synced with month-view selection state.
- **FR-WEEK-02** Selected day's transactions render chronologically with category icon/color badges, note preview, time. → AMENDED (2026-12-07, issue #22): header retains the single copy-day summary action; rows render without per-row action icon columns and tap through to TransactionEditSheet for editing or two-step deletion (FR-LOG-05).
- **FR-WEEK-03** Day-total badge per card; empty days show calm placeholder.

### 7.3 Day Detail Sheet
- **FR-DAY-01** Opens from any cell tap; drag handle dismisses with spring physics.
- **FR-DAY-02** Header shows localized long-form date + total-spent pill; body groups by category with per-group subtotal. → AMENDED (2026-12-07, issue #22): header retains copy-day summary (and the conditional keyboard snap toggle when snappable); expense and income rows render without per-row action icon columns and tap through to TransactionEditSheet (FR-LOG-05).
- **FR-DAY-03** *"Log on this Day"* prefills Quick-Log with that date.
- **FR-DAY-04** Day Detail sheet exposes a *"View full ledger"* action that closes the sheet and routes to `/ledger`, so the master history is one tap away from any date cell.

### 7.4 Expense Logging (Quick-Log Engine)
- **FR-LOG-01** Custom 12-key keypad; input constrained to ≤ 9 integer digits + ≤ 2 decimals; parsed string-safely to cents (never float math).
- **FR-LOG-02** Top-6 leaf chips ranked by `score = 0.7 × normFrequency(30d) + 0.3 × e^(−hoursSinceUse/24)`; ties break by orderIndex. Amount + one chip tap = saved (the 2-Tap rule). → AMENDED (2026-12-07, issue #20): when an expense meets or exceeds the user's Quick-Log confirmation threshold (`>= largeAmountConfirmThresholdCents`, or its currency-aware default), Quick-Log shows an inline confirmation card before persisting; amounts below the threshold or when set to `0` keep the single-tap save unchanged (I15).
- **FR-LOG-03** Full category grid fallback navigates Parent → Sub with breadcrumb; depth capped at 2 levels.
- **FR-LOG-04** Details step (optional): date override, note ≤ 500 chars, ≤ 5 tags, recurrence frequency (weekly/monthly/yearly), receipt photo attach (jpeg/png/webp/heic ≤ 5 MB → Blob row).
- **FR-LOG-05** Edit/delete any transaction; delete = soft tombstone + Sonner undo toast (5 s window restores).
- **FR-LOG-06** Every save gives Tier-appropriate feedback (vibration where supported, spring press always) and optimistic UI update.

### 7.5 Recurring Bills
- **FR-BILL-01** Bill definitions (title, merchant icon, amount, frequency, next due) project occurrences ≤ 90 days onto calendar as dots (FR-CAL-04 consumer).
- **FR-BILL-02** *Mark Paid* creates the dated transaction, advances next occurrence, offers auto-log opt-in for future cycles.
- **FR-BILL-03** Overdue bills (past-due, unpaid) render accent-marked on today/past cells until resolved or skipped.

### 7.6 Category Taxonomy
- **FR-CAT-01** CRUD with validation: required name (unique per parent), icon + palette color, optional monthly cap (integer cents). Icon picker draws from the 33-key curated registry (`lib/categoryIcons.ts`); legacy aliases (`cart`, `bag`) must keep resolving so pre-existing categories never silently change icon. AMENDED (owner 2026-10-20, ADR-001): a zero or missing cap means uncapped; editors continue to reject zero.
- **FR-CAT-02** Depth ≤ 2 enforced in UI; reparenting validates cycle-freedom and reindexes siblings.
- **FR-CAT-03** Archive hides from pickers/filters while preserving all historical reporting.
- **FR-CAT-04** Delete is blocked while transactions reference the node **or while active child categories exist** (no orphaned subtrees); guided reassignment / child-resolution offered.
- **FR-CAT-05** Tree Graph renders bezier connectors with animated expand/collapse and live rollup badges (spend/budget) computed bottom-up. AMENDED (owner 2026-10-20, ADR-001): budget rollups use envelope semantics — a node's own cap is its subtree cap; child caps are slices inside it; without a parent cap, the parent total is the sum of child caps.
- **FR-CAT-06** Distributing a parent cap among children uses Hare-Niemeyer allocation; UI displays the exact-sum guarantee result. AMENDED (owner 2026-10-20, ADR-001): allocation must not double-count the parent cap; child caps over the parent are flagged as over-allocated, never silently added.
- **FR-CAT-07** Category Manager exposes a month stepper (same pill chrome and shared `activeMonth` store coordinate as Reports/Calendar): stepping re-scopes all spend/budget rollups to the selected month. AMENDED (owner 2026-10-20, ADR-001): month stepping re-scopes spend; category caps are recurring targets and do not change by month.

### 7.7 Reports & Analytics
- **FR-RPT-01** Overview: net cashflow hero (income − expense), inflow/outflow cards, burn-rate gauge (projection vs cap, ticks at 75%/100%), top-3 category preview, month selector. AMENDED (owner 2026-10-20, ADR-001): the gauge's projected-over state is labeled "projected over" or "over pace," not "over budget"; a zero or missing cap means no budget.
- **FR-RPT-02** Donut: segments ⇄ legend ⇄ ranked rows tri-synced; segment pullout animation; tap ⇒ sub-category breakdown; deep-link buttons open pre-filtered Ledger.
- **FR-RPT-03** Trends: cumulative MTD polyline vs dashed ceiling; weekday-vs-weekend averages; peak-5 days list; scrubber reveals date + running total. AMENDED (owner 2026-10-20, ADR-001): a zero or missing month cap renders no ceiling; a positive cap uses the month ceiling.
- **FR-RPT-04** All report values integer-cent-derived; displayed via locale currency formatting with tabular alignment.

### 7.8 Transaction Ledger
- **FR-LDG-01** Search matches note, category name, tag substrings (case-insensitive, debounced).
- **FR-LDG-02** Filter chips combine: Type · Category (incl. subtree) · Date range; active filters visible + clearable.
- **FR-LDG-03** Reverse-chronological grouping with sticky date headers (*Today/Yesterday/named dates*); virtualized/windowed rendering for large months.
- **FR-LDG-04** Row tap opens edit sheet; amounts tabular-aligned; income/expense visually distinguished.
- **FR-LDG-05** Toolbar Export action opens the print statement for the **filtered view in organized order**: search/type/category/date filters travel as print-route query params (`q/type/cat/from/to`) and the statement re-applies the exact ledger filter pipeline, rendering reverse-chronological day groups with subtotals. The header month still anchors from the active date filter (`dateFrom ?? dateTo`, else today); disabled when the filtered set is empty.

### 7.9 Settings
- **FR-SET-01** Theme picker: 4 palettes with live miniature previews; persists instantly; respects OS reduced-transparency plus manual override.
- **FR-SET-02** Accent selection: emerald/violet/cyan/amber applied to interactive states.
- **FR-SET-03** Currency select: USD/EUR/GBP/INR — drives all `Intl.NumberFormat` rendering; changing currency reformats only (no conversion, ever). → AMENDED (owner 2026-10-20, issue #28, model a): switching to a different currency is an explicit one-time vault re-denomination — the owner enters the rate, reviews exact before/after counts and totals, and confirms; amounts are rewritten once in a single atomic IndexedDB transaction with an audit stamp. No live FX, no silent relabeling, and a zero-amount vault may switch directly.
- **FR-SET-04** Privacy Shield blurs `.currency-sensitive` text; when enabled also installs a visibilitychange blur overlay (app-switcher screenshot protection).
- **FR-SET-05** Haptics master toggle gates all feedback tiers simultaneously. → AMENDED (2026-12-03, issue #26 alignment): `hapticFeedbackEnabled` gates Tier 1 (`navigator.vibrate`) and Tier 3 (WebAudio tick) simultaneously; Tier-2 visual press springs honor `prefers-reduced-motion` rather than `hapticFeedbackEnabled`. → AMENDED (2026-12-04, issue #23): Default stays OFF (`audioTickEnabled = false`); after 10 saved live expenses, an idle Calendar prompt asks *"Want a tick sound on taps?"* (`Enable` / `Not now` / `Never ask again`) with silent-mode honesty copy, yielding to onboarding, open drawers, master-OFF haptics, prior Settings toggles, and active budget suggestions (`FR-CAL-07`), and never adding taps to Quick-Log.
- **FR-SET-06** About section: version, storage usage/quota estimate, licenses.
- **FR-SET-07** First-boot defaults: Frost Light theme + emerald accent + fixed INR currency. Apply to fresh installs and legacy-migration fills only — stored user preferences are never migrated or overwritten.
- **FR-SET-08** First use, issue #13, owner 2026-10-21: open directly on the calendar with a compact dismissible first-expense invitation. Budget, theme, and category setup are optional. Before the first money-entry form becomes usable, confirm the vault currency once or change it through the existing safe currency picker. Persist currency acknowledgement separately from welcome dismissal; existing financial history, including tombstones, suppresses setup without changing stored values. A successful expense and welcome completion persist atomically; failed saves retain the invitation, and Undo or deletion never restarts it. Without a positive month budget, actual calendar cells remain neutral and display saved amounts. Budget setup opens the viewed month's existing editor; theme and accent stay in Settings. Existing users keep the normal logging path.
- **FR-SET-09** Large-amount confirmation threshold (issue #20, owner 2026-12-07): Settings Preferences exposes a threshold editor for Quick-Log saves (`INR` default `₹10,000`; `USD`/`EUR`/`GBP` default `200` major units when unset; `0` disables confirmation; custom non-zero values reset to target default on empty-vault switches while preserving `0`, convert atomically during `convertVaultCurrency` with a `>= 1` minor-unit floor, and follow restored backups).


### 7.10 Backup & Restore Vault
- **FR-VLT-01** Snapshot creation serializes entities (+ receipts serialized transiently inside the encrypted payload), validates via schema, encrypts AES-GCM-256 with PBKDF2-SHA256 (≥ 600k iterations, random salt/IV), downloads `<date>.aura.json`.
- **FR-VLT-02** Restore decrypts (wrong password ⇒ friendly error), validates, shows diff-summary + explicit replace-all confirmation, writes transactionally.
- **FR-VLT-03** Legacy `version: '3.0'` snapshots import with automatic field migration (Base64 receipts → Blob rows, settings wrapped as singleton). `'2.1'` Vite-era files are out of scope.
- **FR-VLT-04** Wipe-all requires typing `DELETE`; performs hard purge of all stores.
- **FR-VLT-05** Persistence-denied state surfaces the backup-nudge banner + 14-day reminder when auto-snapshot is enabled.

### 7.11 Cross-Cutting
- **FR-X-01** Every currency/metric value uses tabular numerals.
- **FR-X-02** Empty states (no transactions/categories/month) ship illustrated + CTA, never blank panels.
- **FR-X-03** App boots fully offline; zero render-blocking network requests.
- **FR-X-04** All destructive actions require confirmation; all deletions offer undo where reversible.

---

## 8. Non-Functional Requirements

### 8.1 Performance Budgets (CI-enforced — see TECH_STACK §18)
| Metric | Budget |
| :--- | :--- |
| Initial JS, calendar route (gzip) | ≤ 215 KB (A19: raised from 180 KB on 2026-10-09 — see amendment log) |
| Incremental JS, reports route (SVG chart kit) | ≤ 40 KB |
| Incremental JS, ledger route (virtualized groups, search/filter) | ≤ 55 KB |
| Incremental JS, export modules | ≤ 20 KB |
| Cold interactive | < 3.0 s mobile / < 1.5 s desktop |
| Tab switch | < 100 ms perceived, zero flicker |
| INP | < 200 ms |
| Scroll & drawer gestures | 60 fps sustained |

### 8.2 Reliability & Offline
Full feature parity offline; multi-tab consistency via reactive queries; soft-delete tombstones; crash-safe writes (single logical transaction per mutation); SW updates never interrupt mid-log flows.

### 8.3 Security & Privacy
No account, no telemetry, no network calls in Phase 1. Snapshots: PBKDF2-SHA256 ≥ 600k iterations, AES-GCM-256, random 16-byte salt + 96-bit IV, password never persisted. Wipe is unrecoverable and clearly labeled.

### 8.4 Accessibility
WCAG 2.2 AA: ≥ 44×44pt touch targets, ≥ 4.5:1 text contrast, focus-visible rings, focus-trapped drawers with Escape/drag dismissal, `aria-label`s on icon-only controls, chart summaries + hidden data-table fallbacks, `prefers-reduced-motion/transparency` respected.

### 8.5 Data Integrity
Integer cents everywhere; Hare-Niemeyer exact-sum allocations; forward-only DB migrations; UUIDv4 PKs from day one (cloud-ready).

### 8.6 Internationalization
Locale-aware currency/date rendering client-side (hydration-safe); English UI strings v4.0 (i18n extraction deferred — see §15).

---

## 9. Data Model Contracts

Authoritative definitions: `TECH_STACK.md` §5. Summary:

| Entity | Key fields | Notes |
| :--- | :--- | :--- |
| `BaseEntity` | uuid id, ISO createdAt/updatedAt, isDeleted tombstone, syncStatus, version | Cloud-replication contract |
| `CategoryNode` | name, icon, colorHex, parentId?, orderIndex, monthlyBudgetCapCents?, isArchived? | Depth ≤ 2 UI-enforced |
| `Transaction` | amountCents, type, date YYYY-MM-DD, categoryId, note?, tags?, recurrence, receiptId? | `[date+categoryId]` compound-indexed |
| `ReceiptAttachment` | blob, mimeType, byteSize ≤ 5 MB, transactionId | Blob-native, never Base64 at rest |
| `MonthlyBudgetConfig` | monthYear, totalBudgetCapCents, dailyBurnCapCents?, paydayStartDay? | Heatmap/KPI calibration source |
| `AppSettingsRecord` | singleton `id:'app-settings'`; theme, accent, currency, shield/haptics/transparency toggles, snapshot prefs | Fixes v3.0 mismatch |

---

## 10. Strict Engineering Invariants

24 non-negotiable rules defined in `TECH_STACK.md` §4 (I01–I24): integer cents, native UUIDv4, Hare-Niemeyer, forward-only schemas, static-export mandate, SSR-safe boundaries, hydration-proof formatters, RSC payload caching, storage-eviction lock + denied UX, repository pattern + live-query seam, native-first dependencies, Blob attachments, persistent tab shell, 2-tap logging, tabular numerals, graceful degradation, two-material separation, GPU isolation, 100% offline, lazy heavy modules, performance gates, financial-math coverage, prompt-mode updates. Every ticket cites the invariants it touches.

---

## 11. Two-Material Design System & Themes

### 11.1 Material Rules
1. **Flat Content Layer:** canvas, cards, cells, lists, charts, tables, form fields, keypad — solid fills only; 1px hairlines (`#E5E5EA` light / `#38383A` dark equivalents per theme); zero blur/glow.
2. **Liquid Glass Control Layer:** tab bar, FAB, bottom sheets/modals, scrolled sticky headers — translucent fill 70–85%, `backdrop-filter: blur(20px) saturate(180%)`, specular top edge, 0.5px lensed rim; GPU-isolated compositing; ≤ 2 stacked backdrop layers anywhere.

### 11.2 Typography
System stack (`-apple-system/SF Pro Text` first); Display 48px bold (amount), Title 22/17, Body 15, Footnote 13; all numerals tabular.

### 11.3 Curated Palettes
| Theme | Canvas | Character | Accent default |
| :--- | :--- | :--- | :--- |
| Aurora Sage | `#0F1412` + sage mesh undertones | Zen biophilic | emerald |
| Twilight Slate | `#0B0F19` navy | Night luxury; cyan/violet speculars | emerald |
| Frost Light *(default)* | `#F2F2F7` | Daylight editorial; white cards | emerald |
| OLED Black | `#000000` | True black; max contrast | emerald |

Accents: emerald · violet · cyan · amber. Full token values: `../design/UI_DESIGN_SPEC.md` + `globals.css` mapping (`TECH_STACK.md` §12).

*P0 amendment (A17, 2026-10-06):* 4 additive v2 themes — porcelain · sandstone · evergreen · midnight — implement the §5.1 accent roles (`--accent` fill / `--accent-ink` / `--on-accent` / `--accent-soft`, all AA) with heat-ramp v2 + inset over-budget ring. The 4 legacy themes above are frozen byte-identical (contrast-exempted by test); all new themes pass the strict AA contrast gate.

---

## 12. Quality Assurance & Verification Matrix

All audits must pass before sprint sign-off; automation noted.

| # | Audit | Method |
| :-- | :--- | :--- |
| 1 | Two-Material Boundary — no blur on data surfaces; glass confined to chrome | Manual + lint rule review |
| 2 | Tabular Numerals — every currency/metric vertically decimal-aligned | Automated class scan + visual |
| 3 | Ergonomic Targets — ≥ 44×44pt on all interactives | axe + layout inspection |
| 4 | Offline Resilience — airplane-mode cold boot, full journey, hard reload persistence | Playwright E2E (automated) |
| 5 | Math Integrity — rollups/allocation sum exactly | Property tests (automated, 100% branches) |
| 6 | Haptic Degradation — Android fires patterns; iOS attempts nothing and still feels responsive | Device matrix checklist |
| 7 | Bundle Budgets — route budgets hold | size-limit CI gate (automated) |
| 8 | Print-Export Unicode — ₹ € £ £ render correctly in generated PDF | Print-route snapshot test |
| 9 | Multi-Tab Consistency — concurrent edits propagate reactively | Integration test + manual smoke |
| 10 | Persistence Denial UX — banner + reminder cadence verified | Instrumented E2E |
| 11 | Accessibility — zero critical violations all routes | axe-core artifact (automated) |
| 12 | Update Prompt Mode — toast flow works; no surprise reloads; loop-guard holds | Playwright scenario |

---

## 13. Implementation Phases & Sprint Mapping

Phase 1 (offline PWA) → Phase 2 (cloud). Detailed tickets: `./roadmap/SPRINT_0X_*.md` (this folder's canonical roadmap).

| Sprint | Focus | Screens | Gates/Notes |
| :--- | :--- | :--- | :--- |
| 01 Core Foundation & Liquid Glass system | Shell, tokens, tab bar, FAB, common components | 17, 18 refs | Scaffold alias `@/*`; Tailwind v4 CSS-first; perf harness wired |
| 02 Storage Engine, Dexie & Financial Math | Models, repo, live seam, money/HN utils | Domain | Coverage gates active from day one |
| 03 Calendar Hub & 2-Tap Logging | Matrix, heatmap, sheets, keypad, shortcuts, bills | 1–6 | 2-tap rule verified |
| 04 Taxonomy & Tree Graph | Manager, SVG tree, modals, rollups | 7–9 | Hare-Niemeyer UI |
| 05 Reports, Donut & Ledger | Overview, donut drill-down, trends, ledger | 10–13 | **Gate G1:** adopt Recharts only if SVG kit insufficient |
| 06 Vault, Crypto, Settings & Exports | Settings, themes, AES-GCM vault, CSV, print-PDF | 14–16 | **Gate G2:** programmatic PDF only if required (font subset mandatory) |
| 07 Serwist PWA & QA Audit | SW caching, update flow, full matrix run | All | Audits 1–12 executed |
| 08 Supabase Cloud Sync (Phase 2) | Postgres schema, `/api/sync`, outbox worker, SSR auth | Cloud layer | Remove static export; RLS mandatory; local-first preserved |

---

## 14. Explicitly Out of Scope (v4.0-alpha)

Bank/credential aggregation · automatic multi-currency conversion · receipt OCR · home-screen widgets/watch apps · multi-user collaboration · server-side rendering or analytics in Phase 1 · importing Vite-era (`2.1`) snapshots · push notifications (revisited post-Sprint 08 only if installed-PWA iOS ≥ 16.4 strategy is desired).

---

## 15. Open Questions & Decision Gates

| Gate | When | Question | Default if unanswered |
| :--- | :--- | :--- | :--- |
| G1 Charts | Sprint 05 | Does the SVG kit cover trends scrubbing acceptably, or adopt Recharts (+~100 KB)? | Keep SVG kit |
| G2 Programmatic PDF | Sprint 06 | Is `window.print()` sufficient, or must the app generate PDF Blobs (share-sheet)? | Print pipeline |
| G3 Base hosting path | Sprint 01 | GitHub Pages subpath (requires `basePath`/`assetPrefix`) vs root-domain CDN? | Root-domain CDN |
| G4 i18n extraction | Post-Sprint 07 | Extract strings for localization? | English-only v4.0 |
| G5 HEIC intake | Sprint 06 | Transcode HEIC → JPEG at attach, or store as-is (Safari decodes natively)? | Store as-is, document caveat |

---

## 16. Document Registry

| Document | Status | Path |
| :--- | :--- | :--- |
| **PRD (canonical)** | ✔ Authoritative | `alpha/PRD.md` |
| **Tech Stack (canonical)** | ✔ Authoritative | `alpha/TECH_STACK.md` |
| **Roadmap (canonical)** | ✔ Authoritative | `alpha/roadmap/00_MASTER_ROADMAP.md` + `SPRINT_*.md` |
| PRD v3.0 | Historical reference | `../archive/PRD_v3.0.md` |
| Next.js Architecture Spec v3.1 | Historical reference (superseded) | `../archive/NEXTJS_ARCHITECTURE_SPEC_v3.1.md` |
| Tech Stack Spec v2.1 (Vite) | **Retired — do not use** | `../archive/TECH_STACK_SPEC_Vite_v2.1_RETIRED.md` |
| UI Design Spec | Visual truth (ACTIVE) | `../design/UI_DESIGN_SPEC.md` |
| UI Verification Checklist | QA methodology (ACTIVE) | `../design/UI_VERIFICATION_CHECKLIST.md` |
| Roadmap v3 | Historical reference | `../archive/roadmap_v3/*` |
| Stitch manifest + prototypes + design tokens | Screen/design truth | `../stitch/*` |

**Executing sprints with AI sessions:** open a fresh session per sprint → provide `@alpha/roadmap/SPRINT_XX_….md` + `@alpha/TECH_STACK.md` + `@alpha/PRD.md` (+ `@design/UI_DESIGN_SPEC.md` where visual) → implement tickets sequentially → verify against sprint acceptance checklists and §12 audits.

---
*v4.0-alpha — authored as the amended consolidation of AuraSpend planning documents. Subsequent changes append to §0.1 with date + rationale.*
