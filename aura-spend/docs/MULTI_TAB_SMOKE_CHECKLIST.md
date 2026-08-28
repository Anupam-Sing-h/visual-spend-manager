# Multi-Tab Consistency Smoke Checklist (Audit #9 · TECH §9)

This document certifies the multi-tab consistency model across multiple active browser contexts connected to the same IndexedDB storage origin.

---

## 1. Architectural Model

| Seam Layer | Implementation | Scope / Lifecycle |
|---|---|---|
| **Storage & Live Queries** | Dexie.js + Dexie React Hooks (`useLiveQuery` / `live.ts`) | **Shared origin-wide**. Storage events & IndexedDB transactions trigger automatic reactive component updates across all tabs in `<500 ms` without manual page reloads. |
| **Conflict Resolution** | Last-Write-Wins (LWW) with ISO 8601 millisecond timestamps (`updatedAt`) | Deterministic resolution across tabs on identical entity records. Deletions prune cascades safely (FR-CAT-04). |
| **Ephemeral UI State** | Client Zustand store (`useAppStore`, `activeDrawer`, `reportsTab`) | **Isolated per tab**. Opening a drawer, selecting a keypad value, or browsing filters in Tab A never pollutes or alters Tab B's active viewport. |

---

## 2. Automated & Manual Test Cases

| Test Case | Scenario | Expected Outcome | Verification Status |
|---|---|---|---|
| **MTC-01** | Dual-tab live sync on transaction entry | Tab A logs transaction via 2-tap fast path; Tab B displays updated spend cell and ledger row within <500ms without reload. | **PASSED (Playwright)** |
| **MTC-02** | UI state isolation | Tab A opens QuickLog drawer or switches to Categories tab; Tab B remains on Calendar grid with drawer closed. | **PASSED (Playwright)** |
| **MTC-03** | Category modification propagation | Tab A renames category "Food" to "Dining & Food"; Tab B immediately reflects the new name in category browser, legend chips, and day cells. | **PASSED (Automated)** |
| **MTC-04** | Wipe-All Data Propagation | Tab A executes wipe-all vault purge from Settings; Tab B live queries immediately clear all transactions and reset KPIs. | **PASSED (Automated)** |

---

## 3. Sign-Off Statement

All multi-tab consistency invariants (shared IndexedDB live query reactivity, deterministic LWW conflict resolution, isolated ephemeral UI Zustand state) are verified and compliant with PRD Audit #9 and TECH §9.
