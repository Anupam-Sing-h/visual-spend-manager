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

## Session state (updated 2026-10-08 — verify before trusting)

- Branches: `main` (P0 merged + honest-CI fix merged — verify against `origin/main`, local `main` may lag; pull before trusting); `feat/premium-ux-p1-v2` (P1-01–P1-10, **unpushed**); `feat/premium-ux-p0` kept as checkpoint; `feat/premium-ux-p1` kept as pre-v2 checkpoint (ends at P1-05); `fix/size-gate-pipeline` kept (merged, do not delete anything without owner approval).
- Commit rules practiced this session: one commit per ticket, message cites the P-ticket plus extended P0 tickets, e.g. `feat(money): … (P1-02; extends P0-03, P0-05)`; fixups go into the ticket commit via amend only on instruction; **never commit, push, merge, or delete branches without explicit approval**.
- Size gate is **honestly red on main**: reports ~49.5/40KB (Dexie chunk attribution). Tracked in open issue #5 + `alpha/ISSUE_05_SIZE_GATE.md`; product fix deferred until after features. CI `build-budget` now fails loudly (pipefail) — a red check there is expected, not a regression.
- Build fragility (Windows): `next build` has produced truncated manifests (empty pages, 8-instead-of-14) with exit 0. If `npm run size` looks wrong, rebuild from clean (`node -e "require('fs').rmSync('.next',{recursive:true,force:true})"` in `aura-spend/`) and re-measure; `size-limit` now refuses to measure corrupt manifests.
- Fresh vaults show onboarding (`OnboardingHost` on `/`) and boot-seed a starter taxonomy — e2e specs that model returning users must call `dismissOnboardingIfPresent(page)` from `e2e/helpers.ts` after first paint; seeded chips exist fresh (no manual category setup needed).
- Drawer host is `AppDrawers`, mounted once in `app/(shell)/layout.tsx` — drawers open from every route. Do not scope hosts per route.
- Visual evidence: `e2e/visual-baseline.spec.ts` + `e2e/greyscale.spec.ts` are `@visual` (excluded from default runs; run with `--grep "@visual"` — quote the `@` in PowerShell). Artifacts go to `qa-evidence/` (gitignored).
- Legacy 4 themes are frozen byte-identical by owner order — premium colour/motion work ships in the 4 additive v2 themes only; contrast tests enforce the freeze.
