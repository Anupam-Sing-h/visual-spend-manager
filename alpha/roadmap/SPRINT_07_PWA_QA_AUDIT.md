# Sprint 07 — Serwist PWA, Offline Hardening & Final QA Audit

**Status:** ☐ not-started  
**Phase:** 1 (capstone) · **Depends on:** Sprint 05 + Sprint 06 · **Tickets:** 10 · **Screens:** all  
**Outcome:** Release candidate `v4.0.0-rc.1` passing ALL 12 PRD §12 audits.

**Session context to load:** master protocol · `@alpha/PRD.md` (§12 audit matrix — this sprint executes it) · `@alpha/TECH_STACK.md` (§9 PWA architecture, §17 testing, §18 budgets)  
**Stitch context:** All 16 app screens serve as visual tie-breakers during audits — index: `../../stitch/manifest.json` (no single-screen implementation input; the live app is the audit subject).

### 🚀 Quick Launch (paste into a fresh AI chat)

```text
You are implementing Sprint 07 of AuraSpend v4.0-alpha.
Work order: @alpha/roadmap/SPRINT_07_PWA_QA_AUDIT.md  (this file)
Priority: this file → @alpha/PRD.md §12 (the audit contract this sprint executes)
        → @alpha/TECH_STACK.md (§9 PWA, §17 testing, §18 budgets) → @alpha/DEVOPS.md
Stitch context: all screens as tie-breakers only — the LIVE app is the audit subject.
Preflight: Sprints 05 AND 06 complete; feature surface frozen.
Outcome is contractual: 12/12 audits evidenced → tag v4.0.0-rc.1 at T10.
No waivers: a failed audit blocks the tag, not the standard.
Tickets strictly S07-T01 … T10. End with the Sprint Report + QA sign-off doc.
```

---

## Sprint Objective
Make AuraSpend a true installable offline PWA: Serwist precache + RSC payload caching so tab navigation works in airplane mode, prompt-mode update lifecycle that never interrupts logging, storage-persistence bootstrap wired end-to-end — then run the complete 12-audit verification matrix and tag the release candidate.

## Prerequisites
- [ ] Sprints 01–06 exit criteria met; full feature surface present.
- [ ] Continuous audits #1–#3 already green from prior sprints.

## Ticket Tracker
| ID | Ticket | Status |
| :--- | :--- | :--- |
| S07-T01 | Serwist integration & RSC payload cache | ☐ |
| S07-T02 | Manifest, icons & installability | ☐ |
| S07-T03 | Prompt-mode update flow with loop guard | ☐ |
| S07-T04 | Storage persistence bootstrap end-to-end | ☐ |
| S07-T05 | Offline resilience E2E suite (audit #4) | ☐ |
| S07-T06 | Multi-tab consistency smoke (audit #9) | ☐ |
| S07-T07 | Accessibility sweep (audit #11) | ☐ |
| S07-T08 | Performance certification on mid-tier profile (audits #7 + §8.1) | ☐ |
| S07-T09 | Haptic degradation device-matrix run (audit #6) | ☐ |
| S07-T10 | Full 12-audit sign-off & release candidate | ☐ |

---

### S07-T01 — Serwist Integration & RSC Payload Cache
- **Depends on:** RC-feature-complete build
- **Objective:** Service worker precaching app shell AND RSC payloads so offline tab transitions are flawless.
- **Spec:** TECH §9.2 exact worker behavior (precache `__SW_MANIFEST`, skipWaiting:false, clientsClaim:true, navigationPreload:true, NetworkFirst `next-rsc-payloads` ≤120 entries / 30 d); invariant I08.
- **Deliverables:** `src/app/sw.ts`, registration via `PWAProvider` (dev-disabled per config), SW-scope headers guidance doc for hosts.
- **Verification:**
  - [ ] Playwright: cold-load online → go offline (`context.setOffline(true)`) → navigate ALL four tabs ⇒ zero white screens, zero failed shell fetches (request-log assertions).
  - [ ] RSC payload requests served from `next-rsc-payloads` cache when offline (cache inspection).
  - [ ] Precache revision changes between builds (stale-chunk impossibility test after rebuild+revisit).

### S07-T02 — Manifest, Icons & Installability
- **Depends on:** S07-T01
- **Objective:** Installable on Android/desktop programmatically and iOS via A2HS, themed correctly.
- **Spec:** TECH §9.3 manifest spec; PRD capability matrix install rows; guided-A2HS instructions sheet fallback.
- **Deliverables:** `app/manifest.ts`, maskable 192/512 + apple-touch-icon assets, `beforeinstallprompt` capture → custom install card, iOS detection → instructions sheet.
- **Verification:**
  - [ ] Lighthouse PWA category passes installability checks (report artifact attached).
  - [ ] Android Chrome shows native prompt via captured event (Playwright override test); desktop Chrome installs standalone.
  - [ ] iOS manual A2HS sheet displays correct share/icon steps (device-matrix screenshot evidence).
  - [ ] Installed-standalone launch uses theme colors; no browser chrome flash (visual evidence).

### S07-T03 — Prompt-Mode Update Flow
- **Depends on:** S07-T01
- **Objective:** New-version toast with explicit user consent; guarded single reload; zero interruptions mid-log.
- **Spec:** TECH §9.2 update flow + I24.
- **Deliverables:** waiting-worker detection in `PWAProvider`, Sonner toast ("Update ready"), SKIP_WAITING postMessage, controllerchange reload with session-flag loop protection.
- **Verification:**
  - [ ] E2E: deploy build A → interact → deploy build B → revisit ⇒ toast appears; tapping updates content hash; NOT tapping keeps session stable indefinitely (assert no auto-reload within observation window).
  - [ ] Loop-guard test: corrupted flag scenario cannot exceed ONE automatic reload (instrumented counter).
  - [ ] Update toast suppressed while QuickLog drawer holds uncommitted amount input (interaction-state gate test).
  - [ ] Audit #12 checklist row signed.

### S07-T04 — Storage Persistence Bootstrap End-to-End
- **Depends on:** S06-T08 banner/reminder components
- **Objective:** Wire the real `navigator.storage.persist()` request into boot and connect its outcome to vault UX everywhere.
- **Spec:** TECH §9.4; I09 complete chain.
- **Deliverables:** bootstrap call in root client provider (idempotent), persisted() diagnostics surfaced to Backup screen (replacing S06 mock), analytics-free event log line for support.
- **Verification:**
  - [ ] Instrumented matrix: granted/denied/unsupported each drive correct downstream UX (banner vs silent vs variant) — automated with navigator mocks.
  - [ ] Request fires exactly ONCE per origin lifetime (call-count spy across remounts/reloads).
  - [ ] Audit #10 signed using real-browser overrides (Chrome flags / Safari profile where available; simulator otherwise documented).

### S07-T05 — Offline Resilience E2E Suite
- **Depends on:** S07-T01..T04
- **Objective:** THE airplane-mode journey as permanent regression armor. (PRD audit #4.)
- **Deliverables:** Playwright spec suite: cold boot offline → log expense (2-tap) → add category → view reports → create snapshot file download → hard reload → EVERYTHING persisted; plus flappy-network chaos variant (toggle online/offline mid-flows, no corrupt states).
- **Verification:**
  - [ ] Full journey passes with ZERO network requests succeeding (block-all assertion proves truthfulness).
  - [ ] Chaos variant ends in consistent state (invariant re-validation queries over db post-suite).
  - [ ] Suite runs in CI (<5 min) and is tagged as release-blocking.

### S07-T06 — Multi-Tab Consistency Smoke
- **Depends on:** feature-complete build
- **Objective:** Two tabs stay live-consistent without user refreshes. (PRD audit #9.)
- **Deliverables:** dual-context Playwright scenario + manual checklist doc: edit in tab A appears in B's calendar/KPI/ledger reactively; concurrent writes last-write-wins with version bump observable.
- **Verification:**
  - [ ] Automated: write in context-B reflects in context-A DOM <500 ms (live-query propagation proof at browser level, complementing S02 unit-level).
  - [ ] Concurrent same-row edits resolve deterministically per LWW rule (seeded race ×20 runs, zero divergence).
  - [ ] No cross-tab duplicate FAB/sheet states leak (session-scoped state audit).

### S07-T07 — Accessibility Sweep
- **Depends on:** all routes final
- **Objective:** Zero critical axe violations everywhere; drawer focus discipline proven. (PRD audit #11; NFR §8.4.)
- **Deliverables:** axe programmatic scan per route (artifact JSONs), manual pass results (VoiceOver/NVDA notes), focus-trap tests on every drawer/modal, reduced-motion/transparency behavior matrix.
- **Verification:**
  - [ ] Automated scans: zero critical/serious across routes; moderate findings triaged with dispositions (fix-now or documented rationale).
  - [ ] Focus-trap cycle tests: Tab cycles inside sheet; Escape/drag dismiss restores focus to invoker (per-drawer assertions).
  - [ ] Icon-only controls enumerated and verified to carry accessible names (DOM sweep script).
  - [ ] Contrast sampling ≥4.5:1 on text across all four themes (automated sampler report).

### S07-T08 — Performance Certification
- **Depends on:** S07-T01 (SW affects loading), final bundles
- **Objective:** Prove every §18 budget on constrained hardware profiles, not just CI numbers. (Audits #7 + PRD §8.1.)
- **Deliverables:** measurement report: size-limit CI outputs, Lighthouse mobile (throttled) LCP/TTI/INP, Playwright long-task traces during month scroll + drawer drags + tree expand, heatmap frame-budget check on emulated 4× CPU throttle.
- **Verification:**
  - [ ] Every budget row has a measured number ≤ limit (table filled; failures block release, not waive).
  - [ ] 60fps sustained through: month swipe, sheet drag, ledger virtualized scroll, **tree graph pointer-pan + zoom + collapse** (S04 deferred its E2E fps evidence here; constraints already in place: transform/opacity-only animation, GPU-isolated pan layer, reduced-motion switch) (trace evidence attached).
  - [ ] INP <200 ms on representative interactions (keypad taps, chip save).
  - [ ] Findings list: any near-miss (>80% of budget) gets an optimization note for post-RC hardening.

### S07-T09 — Haptic Degradation Device Matrix
- **Depends on:** S03-T07 hook, real devices/emulators
- **Objective:** Formal evidence that feedback feels intentional on every platform tier. (PRD audit #6.)
- **Deliverables:** device-matrix checklist executed: Android physical device (vibration patterns fire), iPhone Safari + installed PWA (no vibration attempted — console/instrumented spy clean — springs feel responsive), desktop (springs only), audio-tier opt-in path verified once then OFF.
- **Verification:**
  - [ ] iOS instrumentation proves ZERO `navigator.vibrate` calls attempted (spy log artifact).
  - [ ] Master toggle kills all tiers on every platform (matrix column complete).
  - [ ] Subjective responsiveness noted per device (press-latency feel) — recorded for tuning.
  - [ ] Reduced-motion users get non-animated but immediate press feedback (accessibility interplay verified).
- [ ] **2-Tap median timing measured on physical devices** (deferred from S03 exit criteria) — recorded against the PRD <3 s success metric; component/e2e budget evidence (<400 ms optimistic paint) is the baseline.

### S07-T10 — Full 12-Audit Sign-Off & Release Candidate
- **Depends on:** T01–T09
- **Objective:** Consolidate continuous + sprint audit evidence into the release verdict; tag RC.
- **Spec:** PRD §12 matrix is the contract; master roadmap §4.4.
- **Deliverables:** `docs/QA_SIGNOFF_v4.0.md`: 12-row table with method/evidence-link/status per audit; known-issues list w/ severities; release notes draft; git tag `v4.0.0-rc.1`; G4 i18n default confirmed (English-only v4.0).
- **Verification:**
  - [ ] All 12 rows status ✔ with linked artifacts (any ✘ blocks tag — no conditional releases).
  - [ ] Known issues carry severity + owner + Sprint-08-compatibility note (nothing blocking Phase 2 contracts).
  - [ ] Tag pushed; CHANGELOG updated; roadmap statuses flipped to ✔ in tracker tables.
  - [ ] Handoff note for Sprint 08 session prepared (baseline expectations listed).
- [ ] **Sticky-glass-header decision recorded** (S03 deviation #5): if implemented before/during this sprint, the audit-#1 e2e expectation is updated from "exactly one blurred element" to an enumerated blurred-surface list; if not implemented, the flat scrolling header stands as final for v4.0.

## Sprint Exit Criteria
All tickets ✔ · 12/12 audits evidenced · `v4.0.0-rc.1` tagged · project shippable offline-first · Phase 2 baseline frozen.
