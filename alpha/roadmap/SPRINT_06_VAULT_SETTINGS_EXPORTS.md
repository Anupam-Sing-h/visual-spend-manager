# Sprint 06 — Data Vault, Settings, Crypto & Exports

**Status:** ☑ completed  
**Phase:** 1 · **Depends on:** Sprint 02 (hard); Sprint 03 patterns advised · **Tickets:** 11 · **Screens:** 14–16  
**Gates owned:** **G2 — programmatic PDF** · **G5 — HEIC intake**

**Session context to load:** master protocol · `@alpha/PRD.md` (§6.4, §7.9–7.10, §8.3) · `@alpha/TECH_STACK.md` (§16 vault crypto, §13 haptics ladder reuse, §14 exports)  
**Stitch context:** `../../stitch/screens/85324582b0cb444c962a199a393aa9b3_settings.html` · `fb37bd328ee14ad9936b6ace49b19a3_theme_picker.html` · `badb8cd8f717422dbfa5acbe80a426c8_backup_restore.html`

### 🚀 Quick Launch (paste into a fresh AI chat)

```text
You are implementing Sprint 06 of AuraSpend v4.0-alpha.
Work order: @alpha/roadmap/SPRINT_06_VAULT_SETTINGS_EXPORTS.md  (this file)
Priority: this file → @alpha/TECH_STACK.md (§16 vault crypto, §14 exports) → @alpha/PRD.md
        (§7.9–7.10, §8.3) → @alpha/DEVOPS.md → @design/UI_DESIGN_SPEC.md
Stitch context: three screen HTMLs listed above — visual acceptance criteria.
Preflight: Sprint 02 complete (settings singleton + receipt Blobs live); S03 patterns advised.
Owns GATES G2 (programmatic PDF) and G5 (HEIC) at T11 — evidence-based verdicts required.
Vault crypto implemented EXACTLY per TECH §16 (PBKDF2 ≥600k / AES-GCM-256).
Tickets strictly S06-T01 … T11. End with the Sprint Report (per-ticket evidence).
```

---

## Sprint Objective
Ship the trust layer: fully specified AES-GCM encrypted snapshot vault with legacy migration, the iOS-grade settings experience (themes, privacy shield, haptics master), persistence-denial UX, and dependency-light exports (BOM'd CSV + print-pipeline PDF).

## Prerequisites
- [x] Settings singleton repository (S02-T08), receipt Blobs (S02-T07), drawers/haptics patterns (S03).
- [x] CI coverage gates active.

## Ticket Tracker
| ID | Ticket | Status |
| :--- | :--- | :--- |
| S06-T01 | Settings Main screen & toggle wiring | ☑ |
| S06-T02 | Privacy Shield engine | ☑ |
| S06-T03 | Theme & Accent Picker with live previews | ☑ |
| S06-T04 | Crypto vault core (`cryptoVault.ts`) | ☑ |
| S06-T05 | Backup screen: create snapshot + quota card | ☑ |
| S06-T06 | Restore flow + legacy v3.0 migration | ☑ |
| S06-T07 | Wipe-all danger zone | ☑ |
| S06-T08 | Persistence-denial UX & reminder cadence | ☑ |
| S06-T09 | CSV export engine | ☑ |
| S06-T10 | Print-to-PDF pipeline | ☑ |
| S06-T11 | **GATES G2 + G5** evaluation & records | ☑ |

---

### S06-T01 — Settings Main Screen & Toggle Wiring
- **Depends on:** S02-T08
- **Objective:** iOS-grouped settings screen where every control persists through the singleton immediately.
- **Spec:** PRD FR-SET-03..06, About section; Screen 14 stitch `85324582…`.
- **Invariants:** I16/I18 styling rules; I17 toggles gate ladders globally.
- **Deliverables:** `settings/page.tsx` grouped cards; controls bound to `useLiveSettings` + optimistic updates.
- **Verification:**
  - [x] Every toggle/select writes through and survives reload (round-trip integration per control).
  - [x] Currency change reformats visible amounts app-wide WITHOUT conversion (spot checks: calendar cell, KPI, ledger row all reflect new symbol instantly).
  - [x] About shows version + storage usage/quota from `navigator.storage.estimate()` (mocked estimate test).
  - [x] Grouped-list semantics (headers/rows) axe-clean; chevron rows keyboard-operable.

### S06-T02 — Privacy Shield Engine
- **Depends on:** S06-T01
- **Objective:** `.currency-sensitive` blur everywhere + app-switcher screenshot protection overlay.
- **Spec:** PRD FR-SET-04; `usePrivacyShield` hook in TECH §11 tree.
- **Invariants:** I17 (graceful), I07 (blur class application hydration-safe).
- **Deliverables:** hook + global class instrumentation on every money display component (audit list maintained), visibilitychange overlay.
- **Verification:**
  - [x] Enumerated sweep: automated DOM scan finds ZERO unblurred currency nodes while shield ON (the audit IS the test).
  - [x] visibilitychange to hidden adds blur overlay; return removes it (simulated lifecycle tests).
  - [x] Shield OFF leaves zero residual blur classes (toggle-off cleanliness test).
  - [x] Blur uses filter only (layout-stable; no CLS metric regression).

### S06-T03 — Theme & Accent Picker
- **Depends on:** S06-T01, S01-T02 tokens
- **Objective:** Four palette preview cards with miniature live UI swatches + accent pills, instant persist.
- **Spec:** PRD FR-SET-01/02; Screen 15 stitch `fb37bd32…`.
- **Deliverables:** `settings/theme/page.tsx`; mini-preview components rendering real tokens at small scale.
- **Verification:**
  - [x] Previews are LIVE (composed from actual CSS vars, not images) — theme change reflects inside previews instantly (test asserts var() linkage).
  - [x] Selection persists + applies app-wide <50 ms perceived; checkmark indicator moves (state tests).
  - [x] All 4 themes × 4 accents combination matrix smoke-passes contrast spot-checks (automated contrast sampling on key surfaces).
  - [x] OS reduced-transparency respected independently of manual override precedence rule (documented + tested).

### S06-T04 — Crypto Vault Core
- **Depends on:** S02-T02 schemas
- **Objective:** PBKDF2(600k)+AES-GCM-256 envelope encrypt/decrypt exactly per spec, fully property-tested.
- **Spec:** TECH §16 (envelope JSON shape, salt 16 B, IV 96-bit never-reused, tag defaults); PRD §8.3.
- **Invariants:** I12 (Web Crypto native only), I23-grade testing rigor.
- **Deliverables:** `services/security/cryptoVault.ts`: `encryptSnapshot(data, password)` → envelope; `decryptSnapshot(envelope, password)` → validated plaintext.
- **Verification:**
  - [x] Round-trip property tests (random payloads × passwords) byte-exact.
  - [x] Wrong password ⇒ OperationError mapped to typed friendly error; tampered ciphertext ⇒ auth failure NOT silent corruption (integrity tests).
  - [x] Envelope structure validation: fields/types/base64 well-formedness; iterations below policy rejected on decrypt (downgrade guard).
  - [x] Salt/IV uniqueness statistical check across 1k encryptions (no repeats); zero entropy from Math.random (code-review gate: crypto.getRandomValues only).
  - [x] Runs under jsdom+polyfilled subtlecrypto OR node webcrypto in CI — environment note documented.

### S06-T05 — Backup Screen: Create Snapshot + Quota Card
- **Depends on:** S06-T04, S06-T01
- **Objective:** One-tap encrypted snapshot download; last-snapshot + storage-quota cards.
- **Spec:** PRD FR-VLT-01; Screen 16 stitch `badb8cd8…` upper half.
- **Deliverables:** backup page create flow (password modal ≥8 chars + strength meter), filename `<YYYY-MM-DD>.aura.json`, last-snapshot timestamp persistence, estimate card.
- **Verification:**
  - [x] Created file parses as valid envelope and decrypts with entered password (loop-back test in browser context harness).
  - [x] Password <8 blocked; strength meter bands match documented heuristic (unit tests on meter fn).
  - [x] Snapshot includes transactions/categories/budgets/settings AND receipts serialized transiently (I13 exception honored — payload inspection test proves base64 ONLY here).
  - [x] Download works offline (service-worker-absent dev env fine) via blob URL; no network calls fired (request spy).

### S06-T06 — Restore Flow + Legacy Migration
- **Depends on:** S06-T05
- **Objective:** File → decrypt → validate → diff-summary → explicit replace-all confirm → transactional import; accepts legacy '3.0'.
- **Spec:** PRD FR-VLT-02/03; TECH §5 restore-compatibility note; §16 flow.
- **Deliverables:** restore drop-zone UI, diff-summary sheet (counts by entity), migration adapter `migrateV30ToV40()` (base64 receipts→Blob rows, settings wrapped singleton).
- **Verification:**
  - [x] Happy path: exported snapshot → wipe → restore ⇒ dataset equivalent (deep-equal modulo regenerated timestamps — documented equivalence function).
  - [x] Wrong password / corrupt file / invalid schema each produce distinct friendly errors, NO partial writes (failure-atomicity integration tests).
  - [x] Legacy '3.0' fixture imports: base64 receipt becomes Blob row w/ correct mime; '2.1' rejected explicitly per scope.
  - [x] Replace-all confirmation REQUIRED — cannot be skipped via any UI path (flow audit test).

### S06-T07 — Wipe-All Danger Zone
- **Depends on:** S06-T01
- **Objective:** Typed-DELETE unrecoverable purge of every store incl. blobs.
- **Spec:** PRD FR-VLT-04; TECH §7 `clearAllData`.
- **Deliverables:** danger card + typed confirmation modal + purge action.
- **Verification:**
  - [x] Typing anything ≠ "DELETE" keeps button disabled (exact-match tests incl. whitespace/case).
  - [x] Post-wipe: all tables verifiably empty incl. receiptBlobs; settings re-seed defaults on next read (S02-T08 interplay asserted).
  - [x] No undo exists — copy states this clearly (content review checklist item).
  - [x] Wipe during open drawers/sheets leaves UI in coherent empty state (chaos-ish sequence test).

### S06-T08 — Persistence-Denial UX & Reminder Cadence
- **Depends on:** S06-T05, bootstrap hook placement per S01-T06/PWA stub
- **Objective:** Graceful denied-persist story: dismissible banner + 14-day snapshot reminder when auto-snapshot enabled.
- **Spec:** PRD FR-VLT-05; TECH §9.4 ladder; invariant I09 UX half.
- **Deliverables:** bootstrap `requestStoragePersistence()` util (idempotent, once-flagged), banner component, reminder scheduler keyed off `lastSnapshotAt`.
- **Verification:**
  - [x] Mocked navigator matrix: granted ⇒ silent; denied ⇒ banner once (dismissal persisted); unsupported ⇒ banner variant copy (all three paths unit-tested).
  - [x] Reminder fires when `today − lastSnapshotAt ≥ 14d` and auto-snapshot ON (clock-injected tests); snooze respects dismissal window (cadence doc).
  - [x] Banner never blocks logging flows (z-index/interaction tests).
  - [x] `persisted()` result surfaced in Backup screen diagnostics line (observability check).

### S06-T09 — CSV Export Engine
- **Depends on:** S05-T09 filter model
- **Objective:** Filtered-view CSV with BOM, RFC-4180 quoting, deterministic filename.
- **Spec:** TECH §14.1; PRD FR-RPT-01 export trigger placement.
- **Invariants:** I12 (papaparse sanctioned), I21 lazy module.
- **Deliverables:** `services/export/csvExporter.ts` + Reports/Ledger export buttons (lazy-loaded on first use).
- **Verification:**
  - [x] Golden-file test: seeded dataset → exact expected CSV bytes incl. quoted commas/newlines in notes and ₹ amount formatting.
  - [x] Export honors ACTIVE ledger/report filters (same-filter parity test vs on-screen rows).
  - [x] Excel-open sanity documented (BOM present — byte assert); filename pattern regex-checked.
  - [x] Bundle: csv chunk absent from initial load (analyzer assertion), appears after first export interaction.

### S06-T10 — Print-to-PDF Pipeline
- **Depends on:** S06-T01
- **Objective:** `/print/report` (`?month=YYYY-MM`) A4 print view + trigger producing pixel-clean, Unicode-perfect PDFs via native dialog.
- **Spec:** TECH §14.2; PRD FR-RPT-01 PDF trigger; audit #8 Unicode requirement.
- **Invariants:** I21 (route-isolated), I16 (print uses tabular too), two-material relaxed FOR PRINT medium intentionally (documented deviation: print stylesheet is its own medium).
- **Deliverables:** print route + `@media print` stylesheet (page setup, headers repeat), `printReport.ts` opener (new tab → await load → print()), back-link hidden in print.
- **Verification:**
  - [x] Playwright pdf() snapshot: ₹ € £ glyphs render (font embedding proof) — THE audit #8 automation.
  - [x] Report content reconciles with on-screen overview numbers (same selectors — parity test).
  - [x] Multi-page month prints repeat table headers; page margins respected (@page rule assertions via emitted css).
  - [x] Trigger works offline; zero JS deps added (package.json diff empty — reviewer gate).

### S06-T11 — GATES G2 + G5 Evaluation
- **Depends on:** S06-T06, S06-T10
- **Objective:** Formal records: (G2) is print pipeline sufficient or must we generate PDF Blobs? (G5) HEIC stored-as-is vs transcode?
- **Spec:** PRD §15 gate definitions; TECH ADR-10 reopen procedure + §14.3 requirements if reopened.
- **Deliverables:** Gate report with evidence (use-case survey of triggers like Web Share API needs; device matrix notes on HEIC decode), decisions appended to TECH_STACK §23.
- **Verification:**
  - [x] Both gates have written verdicts + rationale regardless of outcome.
  - [x] If G2 opens: jspdf installed WITH subset-font plan, budget re-approval recorded against §18 before any implementation begins.
  - [x] If G5 opens: transcode path specced (canvas re-encode) with quality/size targets; else caveat text shipped in Details-step helper copy.
  - [x] Default-path continuity confirmed: skipping both changes nothing already shipped.

## Sprint Exit Criteria
All tickets ✔ · vault round-trip + legacy migration proven · exports Unicode-clean · gates recorded · audits #1–#3 continuous green · sprint report.
