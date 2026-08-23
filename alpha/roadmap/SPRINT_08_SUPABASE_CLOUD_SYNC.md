# Sprint 08 — Supabase Cloud Sync (Phase 2)

**Status:** ☐ not-started  
**Phase:** 2 · **Depends on:** Sprint 07 (RC) · **Tickets:** 8 · **Scope:** cloud layer only  
**Prime Directive:** Cloud is ADDITIVE. After this sprint, the app must still boot and fully function with zero network — every Phase 1 test suite must remain green.

**Session context to load:** master protocol · `@alpha/PRD.md` (§0 framework rationale, §13 Sprint 08 row) · `@alpha/TECH_STACK.md` (§19 hosting, §20 sync blueprint, §3.7 deferred installs)  
**Stitch context:** None — cloud layer only (auth UI lives inside the already-built Settings screen region).

### 🚀 Quick Launch (paste into a fresh AI chat)

```text
You are implementing Sprint 08 of AuraSpend v4.0-alpha.
Work order: @alpha/roadmap/SPRINT_08_SUPABASE_CLOUD_SYNC.md  (this file)
Priority: this file → @alpha/TECH_STACK.md (§19 hosting, §20 sync, §3.7 deferred installs)
        → @alpha/PRD.md → @alpha/DEVOPS.md (§6.5 CI jobs unlock here)
Stitch context: none — cloud layer only.
Preflight: v4.0.0-rc.1 tagged and baselined; Node-capable host chosen; offline suite green.
Unlocks: npm i @supabase/supabase-js @supabase/ssr  (TECH §3.7 gate now open).
Prime Directive: cloud is ADDITIVE — every Phase 1 suite must stay green.
Tickets strictly S08-T01 … T08. End with the Sprint Report + release tag v4.1.0.
```

---

## Sprint Objective
Activate the strategic reason Next.js was chosen: remove static export, stand up Supabase PostgreSQL with owner-scoped RLS, ship `/api/sync` with idempotent version-guarded upserts, run an outbox sync worker behind unchanged local seams, and add optional cookie-based auth — without regressing a single offline guarantee.

## Prerequisites
- [ ] v4.0.0-rc.1 tagged; all Phase 1 suites green (this sprint re-runs them as regression baseline).
- [ ] Decision: Node-capable host chosen (Vercel recommended per TECH §19).

## Ticket Tracker
| ID | Ticket | Status |
| :--- | :--- | :--- |
| S08-T01 | Un-export: server runtime enablement & host config | ☐ |
| S08-T02 | Supabase schema + RLS policies | ☐ |
| S08-T03 | `/api/sync` idempotent upsert endpoint | ☐ |
| S08-T04 | Outbox queue (Dexie v3 migration) + write hooks | ☐ |
| S08-T05 | Sync worker: batching, apply, conflict flagging | ☐ |
| S08-T06 | Conflict resolution sheet | ☐ |
| S08-T07 | Auth (SSR cookies) — additive only | ☐ |
| S08-T08 | Phase 2 regression gauntlet & release | ☐ |

---

### S08-T01 — Server Runtime Enablement
- **Depends on:** RC baseline
- **Objective:** Safely transition `output:'export'` → Node runtime without breaking the SPA shell.
- **Spec:** TECH §19 Phase-2 row; I05 formally lifted HERE only.
- **Deliverables:** next.config change, env secret scaffolding (`SUPABASE_URL`/anon key via server env), middleware skeleton, deploy pipeline to Node host, health-check route.
- **Verification:**
  - [ ] Build+deploy succeeds on Node host; all routes render identically to RC (visual diff spot checks).
  - [ ] Client bundle deltas vs RC explained (server bits excluded from client graph — analyzer proof).
  - [ ] Secrets NOT exposed to client bundle (grep gate + build manifest review).
  - [ ] Rollback plan documented (re-enable export = revert single commit).

### S08-T02 — Supabase Schema + RLS
- **Depends on:** S08-T01
- **Objective:** PostgreSQL tables mapping 1:1 from TECH §5 models, protected by owner-only RLS.
- **Spec:** TECH §20 property 4 (schema parity); migrations-as-code (supabase/migrations committed).
- **Deliverables:** tables `transactions/categories/budgets/app_settings/receipts/bills` (uuid PKs, bigint cents, timestamptz, version int), RLS: `auth.uid() = user_id` on ALL operations, indexes mirroring Dexie compound needs, storage bucket or bytea decision FOR receipts (recorded as ADR row).
- **Verification:**
  - [ ] Schema diff tool confirms parity with TypeScript models field-for-field.
  - [ ] RLS negative tests: anonymous/foreign-user reads+writes REJECTED on every table (policy matrix executed via SQL harness).
  - [ ] Owner CRUD allowed; `ON CONFLICT (id)` unique constraints present per table.

### S08-T03 — `/api/sync` Endpoint
- **Depends on:** S08-T02
- **Objective:** Batch mutation endpoint performing idempotent, version-guarded upserts per TECH §20 sequence.
- **Spec:** TECH §20 diagram + property 2; batch ≤50.
- **Deliverables:** Route Handler with auth-context extraction, transactional batch upsert (`WHERE excluded.version > table.version`), response `{syncedIds, conflicts[], serverChanges[]}` incl. changes since cursor.
- **Verification:**
  - [ ] Integration suite (local supabase/emulator): duplicate delivery of same batch ⇒ identical DB state (idempotency proof incl. replay storms).
  - [ ] Stale version loses silently-but-tracked; equal version = conflict flagged per rule doc.
  - [ ] Oversized/unauthenticated/malformed batches rejected with typed errors (contract tests).
  - [ ] Pull side: serverChanges since cursor returns compact delta (tested pagination edge).

### S08-T04 — Outbox Queue + Write Hooks
- **Depends on:** S08-T03 design freeze; local repo stable
- **Objective:** Dexie `version(3)` adding outbox store; every entity write enqueues a mutation payload atomically with status transition to `pending_upload`.
- **Spec:** TECH §6 comment reservation honored now; §20 steps 1–3; invariant I20 preserved.
- **Invariants:** I04 third forward migration (process discipline again), I20.
- **Verification:**
  - [ ] Upgrade-path tests v2→v3 (existing installs) AND fresh-v3 (both matrices green).
  - [ ] Atomicity: crash-between-write-and-enqueue impossible (same transaction scope) — failure-injection test.
  - [ ] Offline queue growth unbounded-safe (cap + compaction policy documented/tested).
  - [ ] With sync DISABLED (logged-out), zero outbox accumulation (additive-only proof — Phase 1 behavior byte-identical).

### S08-T05 — Sync Worker
- **Depends on:** S08-T04
- **Objective:** Background poller + online-event trigger draining outbox in batches; applying serverChanges; flagging conflicts.
- **Spec:** TECH §20 alt-flows; PRD capability matrix background-sync row (poll fallback everywhere).
- **Deliverables:** worker module (tab-elected leader to avoid multi-tab stampedes), backoff schedule, `syncStatus` transitions incl. `conflict`.
- **Verification:**
  - [ ] Simulated networks: flappy connectivity never duplicates mutations (server idempotency + client dedupe tested together).
  - [ ] Backoff curve respected (1s→…cap) with jitter; leader election ensures ONE worker across tabs (election race tests).
  - [ ] serverChanges applied are themselves deduped by version guard locally.
  - [ ] Battery-sane: idle quiescence proven (no timers when drained + offline).

### S08-T06 — Conflict Resolution Sheet
- **Depends on:** S08-T05
- **Objective:** Human resolution for `conflict` rows: keep mine / take theirs / keep both (duplicate).
- **Spec:** TECH §20 property 3; PRD NFR 8.2 tone (calm, non-blocking).
- **Deliverables:** conflicts inbox UI listing conflicted entities with field-level diffs; three-way actions wired to repository ops that clear flags appropriately.
- **Verification:**
  - [ ] Each resolution produces specified end-state (integration matrix ×3 paths × entity types sample).
  - [ ] "Keep both" creates non-conflicting duplicate w/ new UUID + audit note field (traceability test).
  - [ ] Inbox reachable via subtle badge; unresolved conflicts never block any other UX (non-modal assertion).
  - [ ] Resolution propagates to server on next drain (round-trip test).

### S08-T07 — Auth (Additive Only)
- **Depends on:** S08-T01..T03
- **Objective:** Cookie-session login/logout via `@supabase/ssr`; entirely optional gate for SYNC, never for APP usage.
- **Spec:** TECH §19/§20 property 5; PRD persona-privacy promise intact.
- **Deliverables:** middleware cookie exchange, minimal auth section in Settings (sign in/out, account email), data-ownership binding on login (attach local user_id namespace or fresh-cloud-start policy — DECISION DOCUMENTED).
- **Verification:**
  - [ ] Logged-out app = byte-equivalent Phase 1 experience (regression subset auto-run).
  - [ ] Login/session-refresh/offline-login-expiry flows: expired session degrades to local-only WITHOUT error walls (graceful ladder test).
  - [ ] Logout clears server session; local data RETAINED (privacy-respecting default documented).
  - [ ** ] No sync occurs until BOTH authenticated AND user-enabled (double opt-in test).

### S08-T08 — Regression Gauntlet & Release
- **Depends on:** all above
- **Objective:** Prove the prime directive, then release Phase 2.
- **Deliverables:** full Phase 1 test matrix re-run (unit/integration/E2E/a11y/perf budgets) PLUS new sync E2Es (two-browser-context device simulation: diverge offline → converge online → identical states), updated docs/changelog, tag `v4.1.0`.
- **Verification:**
  - [ ] Phase 1 suites: 100% green, zero waivers.
  - [ ] Offline-first directive test: airplane-mode cold boot post-Phase-2 behaves exactly like RC (journey parity script).
  - [ ] Convergence E2E: two contexts make conflicting edits offline, reconnect, resolve, both converge to identical datasets (the flagship Phase 2 proof).
  - [ ] Budgets §18 still hold client-side (server routes excluded from client budgets — measurement note).
  - [ ] Release notes cover: enabling sync, data ownership policy, rollback story.

## Sprint Exit Criteria
Prime directive proven · convergence demo recorded · v4.1.0 tagged · project COMPLETE per roadmap scope.
