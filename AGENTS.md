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

## Session state (updated 2026-10-11 — verify before trusting)

- Branches: `main` (P0 merged + honest-CI fix merged — verify against `origin/main`, local `main` may lag; pull before trusting); `feat/premium-ux-p2-v2` (**working branch**: P1 base + 8 ticket commits P2-01…P2-06 + List batch; local was IN SYNC with `origin/feat/premium-ux-p2-v2` at `4751fa9` — amending after sync means any future push needs explicit force approval, never assume); `feat/premium-ux-p2` holds the long-press prototype (`42c7d50`, reference only); keep forever, never delete: `feat/premium-ux-p0`, `feat/premium-ux-p1` (pre-v2 checkpoint), `feat/premium-ux-p1-v2`, `fix/size-gate-pipeline`.
- P2-01 REDIRECTED (owner call 2026-10-11): tap → Day Detail already covers Log-here/View-day, so only Copy shipped — header Copy-day icon + per-row icon-only copy buttons in `DayDetailDrawer` AND week `DayTimeline` (timeline is a dynamic chunk per `CalendarHome.tsx:40`, so calendar initial-JS is untouched), all right-aligned; rows pointer-only icon-only (no aria-label, `tabIndex={-1}`, owner order), header action is the keyboard/AT route. New shared code: `src/lib/clipboard.ts` (copyText + fallback), `src/utils/dayCopy.ts` (single = note·category·amount; day = subtotals + income lines + Total spent). Roadmap P2-01 line kept with redirect note; long-press prototype kept on `feat/premium-ux-p2` for reference.
- Suite (2026-10-13): 119 files / 1051 unit tests green (typecheck + lint clean); size last measured at the P2-06 rebuild batch: calendar 209.81/215, reports 5.53/40, ledger 10.51/55, export 6.29/20 (14-page clean build, no truncation); full e2e effectively 59/59 there (58 + tree-polish fix 5/5 solo). STALE since: default-zoom 75%, minimized-300 default, bar removal, List batch, facts-row rework have NO fresh-build coverage — `out/` is stale and the tree-polish spec updates are unrun; List has no e2e spec yet. Rebuild + full batch needs explicit owner authorization (granted once for P2-06, then re-deferred).
- Workflow: see Working rules above (subagent-run gates, no `.next` races, no excess rebuilds).
- Size gate is **honestly red on main**: reports ~49.5/40KB (Dexie chunk attribution). Tracked in open issue #5 + `alpha/ISSUE_05_SIZE_GATE.md`; product fix deferred until after features. CI `build-budget` now fails loudly (pipefail) — a red check there is expected, not a regression.
- Build fragility (Windows): `next build` has produced truncated manifests (empty pages, 8-instead-of-14) with exit 0. If `npm run size` looks wrong, rebuild from clean (`node -e "require('fs').rmSync('.next',{recursive:true,force:true})"` in `aura-spend/`) and re-measure; `size-limit` now refuses to measure corrupt manifests.
- Fresh vaults show onboarding (`OnboardingHost` on `/`) and boot-seed a starter taxonomy — e2e specs that model returning users must call `dismissOnboardingIfPresent(page)` from `e2e/helpers.ts` after first paint; seeded chips exist fresh (no manual category setup needed).
- Drawer host is `AppDrawers`, mounted once in `app/(shell)/layout.tsx` — drawers open from every route. Do not scope hosts per route.
- Visual evidence: `e2e/visual-baseline.spec.ts` + `e2e/greyscale.spec.ts` are `@visual` (excluded from default runs; run with `--grep "@visual"` — quote the `@` in PowerShell). Artifacts go to `qa-evidence/` (gitignored).
- Legacy 4 themes are frozen byte-identical by owner order — premium colour/motion work ships in the 4 additive v2 themes only; contrast tests enforce the freeze.
- Learned traps (do not re-learn): the ledger editor mounts TWICE on `/ledger` (shell `AppDrawers` host + `LedgerView` local instance) — e2e must assert `.first()`; `findByTestId`'s 1s timeout is too short for Dexie live propagation — poll with `waitFor` ≥10s; budget caps roll up bottom-up (Food's real envelope was 165k, not its 100k own cap); never assert via `canvas.firstElementChild` (a floating button stole it) — give layers testids; nearest-step ties snap UP; spotlight keep = over + ancestors + over-descendants; pinch implemented inline in the graph (no separate hook file); clamp the render PRODUCT, not the factors; `widthOf` is parent-based (expanded parents never shrink); canvas default-minimized (`MINIMIZED_H=300`, owner-owned — do not "fix"); question tool: list questions in text by default, use the tool itself only when the owner explicitly invites it.
