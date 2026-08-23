# AuraSpend v4.0-alpha — Master Engineering Roadmap (Alpha Edition)

**Companion Documents (load in EVERY session):** [`alpha/PRD.md`](../PRD.md) · [`alpha/TECH_STACK.md`](../TECH_STACK.md)  
**Supersedes:** [`../../archive/roadmap_v3/00_MASTER_ROADMAP.md`](../../archive/roadmap_v3/00_MASTER_ROADMAP.md) (frozen history)  
**Roadmap Version:** 4.0-alpha · 8 dependency-locked sprints · 60 tickets  
**Execution Model:** Every sprint is designed to be completed **independently in a fresh AI chat session**, referencing only this roadmap's sprint file + the two canonical documents.

---

## 1. Phase Architecture & Dependency Graph

```mermaid
graph TD
    subgraph Phase1 ["Phase 1 — Offline-First Next.js PWA"]
        S1["Sprint 01 — Core Foundation,<br/>Design Tokens & Liquid Glass Shell"]
        S2["Sprint 02 — Storage Engine,<br/>Dexie DB & Financial Math"]
        S3["Sprint 03 — Calendar Hub,<br/>Heatmap & 2-Tap Quick-Log"]
        S4["Sprint 04 — Category Taxonomy<br/>& Spatial Tree Graph"]
        S5["Sprint 05 — Reports, Donut,<br/>Trends & Master Ledger"]
        S6["Sprint 06 — Data Vault, Settings,<br/>Crypto & Exports"]
        S7["Sprint 07 — Serwist PWA,<br/>Offline Hardening & Final QA Audit"]
    end
    subgraph Phase2 ["Phase 2 — Hybrid Cloud Sync"]
        S8["Sprint 08 — Supabase PostgreSQL,<br/>Outbox Sync Worker & SSR Auth"]
    end

    S1 --> S2
    S2 --> S3
    S2 --> S4
    S3 --> S5
    S4 --> S5
    S2 --> S6
    S3 -.->|"haptics/drawer patterns"| S6
    S5 --> S7
    S6 --> S7
    S7 --> S8
```

| Phase | Sprints | Outcome |
| :--- | :--- | :--- |
| **Phase 1** | 01–07 | Installable, offline-complete AuraSpend PWA passing all 12 PRD §12 audits |
| **Phase 2** | 08 | Optional cloud sync layered on top **without breaking any offline behavior** |

---

## 2. Master Sprint Index

| Sprint File | Title | Screens | Tickets | Depends On | Gates |
| :--- | :--- | :--- | :-- | :--- | :--- |
| [`SPRINT_01_CORE_FOUNDATION.md`](./SPRINT_01_CORE_FOUNDATION.md) | Core Foundation, Tokens & Glass Shell | 17, 18 ref | 7 | — | G3 hosting |
| [`SPRINT_02_STORAGE_MATH.md`](./SPRINT_02_STORAGE_MATH.md) | Storage Engine, Dexie & Financial Math | Domain | 13 | S01 | — |
| [`SPRINT_03_CALENDAR_LOGGING.md`](./SPRINT_03_CALENDAR_LOGGING.md) | Calendar Hub & 2-Tap Quick-Log | 1–6 | 13 | S02 | — |
| [`SPRINT_04_TAXONOMY_TREE.md`](./SPRINT_04_TAXONOMY_TREE.md) | Category Taxonomy & Tree Graph | 7–9 | 7 | S02 | — |
| [`SPRINT_05_REPORTS_LEDGER.md`](./SPRINT_05_REPORTS_LEDGER.md) | Reports, Charts & Master Ledger | 10–13 | 11 | S03, S04 | **G1 charts** |
| [`SPRINT_06_VAULT_SETTINGS_EXPORTS.md`](./SPRINT_06_VAULT_SETTINGS_EXPORTS.md) | Vault, Settings, Crypto & Exports | 14–16 | 11 | S02 (S03 advised) | **G2 pdf · G5 heic** |
| [`SPRINT_07_PWA_QA_AUDIT.md`](./SPRINT_07_PWA_QA_AUDIT.md) | Serwist PWA & Final QA Audit | All | 10 | S05, S06 | Release audit |
| [`SPRINT_08_SUPABASE_CLOUD_SYNC.md`](./SPRINT_08_SUPABASE_CLOUD_SYNC.md) | Supabase Cloud Sync (Phase 2) | Cloud layer | 8 | S07 | — |

---

## 3. Independent Session Protocol (copy into every new chat)

> 💡 **Shortcut:** every `SPRINT_*.md` file starts with a ready-to-paste **🚀 Quick Launch** block — a thin wrapper over this protocol with that sprint's preflight, gates, and stitch context pre-filled. Prefer it; this section remains the single source of truth for the rules.

```text
You are implementing ONE sprint of AuraSpend v4.0-alpha.

Load and obey, in priority order (conflicts are resolved TOP-DOWN):
1. @alpha/roadmap/SPRINT_0X_TITLE.md      ← your work order (tickets, objectives, verification)
2. @alpha/TECH_STACK.md                   ← engineering law (esp. §4 Invariants I01–I24,
                                             §5 models, §6 schema, §8 algorithms, §17 tests)
3. @alpha/PRD.md                          ← product behavior + acceptance criteria (§7 FRs)
4. @design/UI_DESIGN_SPEC.md                ← only for visually-focused tickets

Rules of engagement:
- Implement tickets strictly in order S0X-T01 … S0X-Tnn; never skip ahead.
- A ticket is DONE only when every item in its "Verification" checklist passes.
- Touch ONLY files listed in the ticket's Deliverables (plus their direct tests).
- NEVER install a package marked deferred/gated in TECH_STACK §3.7 without the
  sprint gate being formally passed.
- If you find a spec contradiction: STOP, record it as an open question at the
  end of the sprint report. Never improvise product decisions.
- End the session with a Sprint Report: ticket-by-ticket status + evidence
  (commands run, outputs) + any deviations.
```

---

## 4. Global Conventions

### 4.1 Ticket Anatomy (every ticket follows this shape)
- **ID** — `S{NN}-T{MM}` (stable, citable across sessions)
- **Depends on** — IDs that must be complete first
- **Objective** — single outcome sentence
- **Spec** — authoritative references (`PRD §7.x FR-…`, `TECH_STACK §…`, screens)
- **Invariants touched** — I-codes from `TECH_STACK §4`
- **Deliverables** — exact files created/modified
- **Verification** — exhaustive, executable checklist (commands + observable outcomes). A ticket without passing verification is NOT done.

### 4.2 Definition of Done (every ticket, non-negotiable)
1. `npm run typecheck` and `npm run lint` pass.
2. All new logic ships with the tests mandated by `TECH_STACK §17`; full suite green.
3. Cited invariants demonstrably honored (reviewer can point to the mechanism).
4. Bundle delta stays within §18 budgets — verified via the size-limit script when UI code changed.
5. No new runtime dependency without an appended ADR row in `TECH_STACK §23`.
6. No TODO/FIXME left in delivered files.

### 4.3 Status Vocabulary
Per-sprint header carries: `Status: ☐ not-started | ◐ in-progress | ✔ complete` — update after each session. Ticket-level status lives in each sprint file's tracker table.

### 4.4 Continuous Audits (run during Sprints 01–06; formally signed off in Sprint 07)
Two-Material boundary (#1) · Tabular numerals (#2) · ≥44pt targets (#3) are checked **at every UI ticket**; the remaining nine audits consolidate in Sprint 07.

### 4.5 Repository Workflow
Branching, commit convention, tagging, PR protocol, CI pipelines, and security gates are governed by [`DEVOPS.md`](../DEVOPS.md). It activates the moment S01-T01 creates the repository and binds every session thereafter.

---

## 5. Critical Cross-Sprint Contracts (memorize before coding)

| Contract | Source | Consequence |
| :--- | :--- | :--- |
| Integer cents everywhere | I01, TECH §8.1 | No float ever enters DB/state; parse/format only via `utils/money.ts` |
| UUID keys via `crypto.randomUUID()` | I02 | No auto-increment anywhere |
| Repository + live seam only | I10/I11 | Components import `live.ts` hooks, never dexie |
| Forward-only schema versions | I04 | Any new store (e.g., Sprint 03 `bills`) = new `this.version(n)` block + TECH_STACK §23 entry |
| Static export until S08 | I05 | No server-only APIs may leak into Phase 1 imports |
| Blob receipts | I13 | Base64 only transiently inside encrypted snapshot payload |
| Prompt-mode SW updates | I24 | No auto-reloads mid-log |
| Deferred packages | TECH §3.7 | `recharts`/`jspdf`/`@supabase/*` only after their gate |

---

## 6. Decision Gates Register

| Gate | Sprint | Trigger | Default if skipped |
| :--- | :--- | :--- | :--- |
| G1 Charts | 05 (T08) | SVG kit fails trends-interaction or a11y bar | Keep custom kit |
| G2 Programmatic PDF | 06 (T11) | Product requires PDF Blob/share-sheet output | Print pipeline stands |
| G3 Hosting base path | 01 (T01) | GitHub Pages subpath chosen | Root-domain CDN (no basePath) |
| G5 HEIC intake | 06 (T11) | Transcode-vs-store decision needed | Store as-is + documented caveat |

Gate procedure: evaluate criteria → record decision + rationale in the sprint report → append ADR row to `alpha/TECH_STACK.md §23` → proceed.

---

*Alpha roadmap v4.0 — generated alongside `alpha/PRD.md` and `alpha/TECH_STACK.md`. Amend only via logged changes.*
