# AuraSpend — App Workspace (`aura-spend/`)

Next.js 15 (App Router, **static export**) + React 19 + TypeScript strict + Tailwind CSS v4.
Engineering law: [`../alpha/TECH_STACK.md`](../alpha/TECH_STACK.md) · Product: [`../alpha/PRD.md`](../alpha/PRD.md).

## Commands

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Dev server on <http://localhost:3000> |
| `npm run build` | Production build → static export in `out/` |
| `npm run serve` | Serve `out/` at <http://localhost:3000> |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run lint` | ESLint (`next/core-web-vitals` + `next/typescript`) |
| `npm test` / `npm run test:coverage` | Vitest unit/component suites (+ v8 coverage) |
| `npm run e2e` | Playwright E2E against the built static export |
| `npm run analyze` | Build with `@next/bundle-analyzer` report |
| `npm run size` | `size-limit` bundle budget gates |

## Layout

- `src/app/` — routes; `(shell)/` is the persistent tab shell (S01-T04+)
- `src/components/{common,navigation,providers}/` — primitives, glass chrome, DI providers
- `src/services/storage/` — repository contract + stub/Dexie implementations (Sprint 02)
- `src/stores/`, `src/hooks/`, `src/lib/`, `src/utils/` — state, hooks, helpers
- `e2e/` — Playwright specs
- No `tailwind.config.*` by design: Tailwind v4 CSS-first tokens live in `src/app/globals.css`.
