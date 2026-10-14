# AuraSpend — Agent Notes

Calendar-centric personal expense management PWA. Phase 1 is a 100%-offline static export; no env vars, no backend.

## Repo layout

- `aura-spend/` — the app (Next.js 15, React 19, TS strict, Tailwind v4). **All npm commands run here.**
- `alpha/` — canonical product/engineering truth: `PRD.md`, `TECH_STACK.md` (24 invariants), `DEVOPS.md`, `roadmap/SPRINT_*.md`. Conflict resolution order: PRD → TECH_STACK → DEVOPS → sprint files → design.
- `design/` + `stitch/` — visual acceptance criteria only; never shipped.
- `archive/` — frozen, read-only; dead internal links by design. Never load it.
- There is no root package.json: do not run npm from the repo root.

## Commands (cwd: `aura-spend/`, Node 22 + npm 11)

- Quality gate order (CI enforces): `npm run typecheck && npm run lint && npm test`
- `npm test` — Vitest (jsdom); `npm run test:coverage` for v8 coverage gates
- Single test file: `npx vitest run src/utils/money.test.ts` (or `-t "pattern"`)
- `npm run build` — static export to `out/` (required before `npm run e2e` and `npm run serve`)
- `npm run e2e` — Playwright; serves `out/` itself, but the export must be fresh
- `npm run size` — size-limit budget gates (fails PR if over budget)
- `npm run analyze` — build with bundle report

## Non-obvious constraints

- `output: "export"` in `next.config.ts` — no server features (no Route Handlers, no `next/image` optimization, no ISR). Removed only at Sprint 08.
- Tailwind v4 CSS-first: tokens live in `src/app/globals.css`; there is **no** `tailwind.config.*` by design.
- Path alias `@/` → `src/` (works in tsc, vitest, next).
- Serwist service worker: `src/app/sw.ts` → `public/sw.js`, disabled in dev. Regenerated on build; don't hand-edit `public/sw.js`.
- Money math is branch-coverage-gated at 100% in `vitest.config.ts` (`money.ts`, `mathAllocation.ts`, `leafShortcuts.ts`, `categoryTree.ts`, `budgetProgress.ts`, `parentOptions.ts`). Adding a branch to these files without tests **fails CI**.
- Tests: fake-indexeddb for Dexie storage tests; Playwright smoke suite runs on PRs only. E2E smoke must pass against a fresh `out/`.
- Tests require the `cross-env VITE_CONFIG_NATIVE_IGNORE_WARNING=true` prefix that's already in the npm scripts — prefer `npm test` over bare `vitest`.

## Conventions

- Financial values in minor currency units via `src/utils/money.ts`; never float math on money.
- Persistence goes through the repository contract in `src/services/storage/` (Dexie impl); don't touch `localStorage` directly.
- PRs: CI job order is quality → test+coverage → build-budget (analyze+size-limit) → e2e-smoke.

## Working rules (sub-agents, builds, verification — owner standing orders)

- **Division of labor:** the main agent implements and does fast read-only checks (file reads, `git status/diff`, single targeted test runs only when trivially quick). **All gate execution goes to subagents:** typecheck/lint/unit runs, full `npm test`, build+size+e2e batches, diff/guardrail reviews and second opinions, and research sweeps (e.g. existing-vs-proposed comparisons(Scoped to the current working Feature and anything else with which it will conflict) before implementing).
- **Subagent prompts must say:** cwd `aura-spend/` (never repo root); PowerShell 5.1 limits (no `tail`/`head`/`&&` — separate calls or `; if ($?) { }`; quote `"@visual"`); exact commands in exact order; expected counts so drift is visible; **read-only** (no fixes, no commits/pushes/merges unless explicitly ordered); report format = pass/fail per step + first lines of any failure.
- **Never race `.next`:** gates and builds must NOT run concurrently — a build wiping `.next` mid-typecheck produces false-red `TS6053` errors (observed 2026-10-11). Serialize; batch all build-gated verification (clean build → manifest page-count check ≥14 → `npm run size` → e2e) into **one** subagent job.
- **No excessive rebuilds:** `next build` on Windows emits truncated manifests with exit 0 (seen: 7 pages, empty `{"pages":{}}`, `/404` `_document` flake). Rebuild from clean only when build-gated evidence is needed, then measure everything at once; unit-covered changes may defer e2e to the next batched build — record the deferral in session state instead of rebuilding.
- **Fake-indexeddb discipline:** Dexie-backed test files run SOLO, never in parallel batches (8–15s `waitFor` timeouts are normal); a flaky file gets one solo re-run before being called red.
- **Trust but verify subagents:** report their verdicts honestly (including infra flakes and dissenting opinions); main agent fixes, subagents re-verify. Never let "already verified" skip a cheap local evidence check.
- **Confirm before implementing:** every feature goes research → present plan → explicit owner approval (use the question tool). Never start building on a proposal, however obvious. Deviations from approved scope get flagged, not smuggled.
- **Commits:** one commit per ticket; message cites the P-ticket plus extended P0 tickets, e.g. `feat(money): … (P1-02; extends P0-03, P0-05)`; fixups go into the ticket commit via amend only on instruction; **never commit, push, merge, tag, or delete branches without explicit approval**. `.gitignore` tweak stays local (do not commit it).
- **Docs ride along, concise:** feature work updates the roadmap ticket line in place — original text kept, one tight `→ SHIPPED/REDIRECTED (owner DATE):` sentence appended. Keep documentation to the point; never remove the original ticket.

## Session state (updated 2026-10-15 — verify before trusting; latest handoff `alpha/HANDOFF_2026-10-15_P2.md`, prior session record in `alpha/HANDOFF_2026-10-14_P2.md`)

- Branches: `main` (treat `origin/main` as truth; reports gate honestly red there, issue #5); `feat/premium-ux-p2-v2` (**working branch**: P2-01…P2-09 pushed at `31b8d1c`, plus 2 UNPUSHED commits — `62ec160` P2-10 audio tick + ledger-only gate, P2-11 dense header at HEAD (D8 revised; amended in place per owner order — session state, ticket docs, handoff; never pushed, so plain push works when authorized)); `feat/premium-ux-p2` holds the long-press prototype (`42c7d50`, reference only); keep forever, never delete: `feat/premium-ux-p0`, `feat/premium-ux-p1` (pre-v2 checkpoint), `feat/premium-ux-p1-v2`, `fix/size-gate-pipeline`. PR #8 OPEN, CI green for P2-09 (run `38453275372`) but STALE for the 2 local commits.
- P2-08 SKIPPED (owner 2026-10-13, decided-no-work, no code). P2-09 SHIPPED (owner 2026-10-13): over chip (collapsed banner only) → 44pt button opening `OverspendSheet` (5th `AppDrawers` dynamic, zero calendar initial-JS); sheet owns its `useCategoryForest(month)` subscription, ranks over-band parents by overage, inline cap edits (empty clears), stays open with live repaint; Done dismisses. P2-10 SHIPPED (owner 2026-10-14): ≤30ms WebAudio tick mirroring all Tier-1 triggers, `audioTickEnabled` default-OFF optional schema (no Dexie bump), Settings toggle nested under master; switch-input experiment NOT bundled (no such API exists). Follow-ups: over-chip tap + ledger-editor save + overspend-cap save tick; `edit-transaction` payload carries required `origin` (ledger commits, day silent; delete-error warns everywhere). Silent-switch honesty enforced in hook comment + Settings copy + TECH_STACK §13 (tick plays even in silent mode — never promise otherwise). QuickLog save commit is pre-existing P0, out of scope unless reopened. P2-11 SHIPPED unit-gated (owner 2026-10-15, all 3 month screens): `PageHeader` dense mode docks the stepper pill (month h1) into row 1 with trailing docked right, 44pt chevrons, per-screen testids kept; Categories counts moved to the sticky summary (chip + search overflow row 1 at 390px); Settings/Transactions keep the `text-headline` one-row title (nothing to merge, peers match).
- Suite (2026-10-15): typecheck + lint clean; 120 files / 1080 unit tests (1076/1080 under parallel load — LedgerViewT10 probe + AppDrawers chunk-wait flakes, both green solo; fixed CalendarHeaderKpi 20/20 solo); size at the trigger-follow-up rebuild batch: calendar 209.83/215, reports 5.79/40, ledger 14.88/55, export 6.29/20 (14-page clean build, no truncation); full e2e 71/71 on that out/. STALE since: P2-11 + the ledger-only origin gate have UNIT-ONLY evidence (owner forbade rebuilds after: "do not run build" — persists until lifted); next authorized batch re-proves build→manifest≥14→size→e2e at once.
- Device gate PENDING (owner, live preview serves worktree — no rebuild needed): pre-filled checklist at `aura-spend/qa-evidence/gate-p2-10-tick.md` (15 rows; gitignored); versioned template at `alpha/DEVICE_GATE_TEMPLATE.md`. Roadmap P2-10 line records the pending gate. P2-11 header changes will shift the `@visual` baselines at the next capture (expected, not a regression).
- Issues open: #5 (honest-red reports gate) + #9–#17 (owner UX, budget model, onboarding, toggles, truncation, tooltips, icon picker) + #18–#26 (third-party review: ADR order, actuals-based budget, pre-save projection, large-amount confirm, row-action noise, sound-prompt adoption, a11y pass, e2e sharding, gate notes). Nothing scoped — research → plan IN TEXT → explicit approval per ticket.
- Workflow: see Working rules above (subagent-run gates, no `.next` races, no excess rebuilds). Auto-stager STILL ACTIVE (staged both ticket sets pre-commit) — always verify `git status` + staged names before committing.
- Size gate is **honestly red on main**: reports ~49.5/40KB (Dexie chunk attribution). Tracked in open issue #5 + `alpha/ISSUE_05_SIZE_GATE.md`; product fix deferred until after features. CI `build-budget` now fails loudly (pipefail) — a red check there is expected, not a regression.
- Build fragility (Windows): `next build` has produced truncated manifests (empty pages, 8-instead-of-14) with exit 0. If `npm run size` looks wrong, rebuild from clean (`node -e "require('fs').rmSync('.next',{recursive:true,force:true})"` in `aura-spend/`) and re-measure; `size-limit` now refuses to measure corrupt manifests.
- Fresh vaults show onboarding (`OnboardingHost` on `/`) and boot-seed a starter taxonomy — e2e specs that model returning users must call `dismissOnboardingIfPresent(page)` from `e2e/helpers.ts` after first paint; specs needing the KPI chip must COMPLETE onboarding step 1 with a month budget (key-{k} + `onboarding-budget-save`, then `onboarding-skip`) — Skip leaves the month uncapped and no chip renders. Seeded chips exist fresh (no manual category setup needed); leaf select AUTO-SAVES — never touch quick-log-save-button in helpers (detaches mid-click; proven flake).
- Drawer host is `AppDrawers`, mounted once in `app/(shell)/layout.tsx` — drawers open from every route. Do not scope hosts per route.
- Visual evidence: `e2e/visual-baseline.spec.ts` + `e2e/greyscale.spec.ts` are `@visual` (excluded from default runs; run with `--grep "@visual"` — quote the `@` in PowerShell). Artifacts go to `qa-evidence/` (gitignored), alongside human-written `gate-*.md` notes.
- Legacy 4 themes are frozen byte-identical by owner order — premium colour/motion work ships in the 4 additive v2 themes only; contrast tests enforce the freeze.
- Learned traps (do not re-learn): the ledger editor mounts TWICE on `/ledger` (shell `AppDrawers` host + `LedgerView` local instance) — e2e must assert `.first()`; `findByTestId`'s 1s timeout is too short for Dexie live propagation — poll with `waitFor` ≥10s; budget caps roll up bottom-up (Food's real envelope was 165k, not its 100k own cap); never assert via `canvas.firstElementChild` (a floating button stole it) — give layers testids; nearest-step ties snap UP; spotlight keep = over + ancestors + over-descendants; pinch implemented inline in the graph (no separate hook file); clamp the render PRODUCT, not the factors; `widthOf` is parent-based (expanded parents never shrink); canvas default-minimized (`MINIMIZED_H=300`, owner-owned — do not "fix"); question tool: list questions in text by default, use the tool itself only when the owner explicitly invites it. NEW (P2-09/P2-10): arrow-function stubs are NOT constructible (`vi.fn(() => ctx)` throws under `new` — AudioContext stubs must use `function`; the hook's best-effort catch hides stub bugs as silence); never assert a haptic fire synchronously after an async save (assert after completion evidence or poll the spy); module singletons need ONE shared stub per describe (per-test global install + individual mockClears); exact-path vitest filters can report "No test files found" spuriously on Windows (retry substring form); Read/Edit choke on `(shell)` backslash paths (use forward slashes); full-suite parallel load flakes the LedgerViewT10 8000ms probe + 15s dynamic-chunk waitFors (solo verdict, never a fix). NEW (P2-11): CalendarHome month-rendered tests must seed view-prefs localStorage BEFORE mount (P0-04 pattern) — otherwise hydrate flips the store to the real today and month assertions fail.
