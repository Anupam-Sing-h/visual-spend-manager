# Sprint 01 Report — Core Foundation, Design Tokens & Liquid Glass Shell

**Branch:** `sprint/01-core-foundation` · **Merged:** squash → `main` · **Tag:** `v0.1.0`  
**Result:** 7/7 tickets ✔ · typecheck ✔ · lint ✔ · 34 unit/component tests ✔ · 16 Playwright E2E ✔ · static export ✔ · bundle budgets ✔ (exit 0)

---

## Gate G3 — Hosting Base Path (recorded per ticket S01-T01)

| Item | Decision |
| :--- | :--- |
| Decision | **Root-domain CDN** (PRD §15 default) — e.g. Vercel / Cloudflare Pages / Netlify at domain root |
| Consequence | No `basePath`, no `assetPrefix` in `next.config.ts`; recorded as a comment in the config |
| ADR row | Not required (default chosen; ADR rows are only appended for non-default decisions) |

---

## Per-Ticket Evidence

### S01-T01 — Scaffold & Toolchain ✔
- Scaffolded via `create-next-app@15.5.23 aura-spend --typescript --tailwind --app --src-dir --eslint --import-alias "@/*" --use-npm --disable-git` → `next@15.5.23`, `react@19.1.0`, `tailwindcss@4.x`. (Pinned to the 15-line deliberately: `@latest` now resolves Next 16, violating TECH §3.1 "next 15.x".)
- Alias proof: `src/app/page.tsx` imported `@/lib/sample` (`APP_NAME`) and rendered it; sanity test asserted the heading.
- `output: 'export'` in `next.config.ts`; `npm run build` emits static `out/` (`✓ Exporting (2/2)`).
- Scripts live and green on first pass: `npm run typecheck && npm run lint && npm test` (tsc strict, eslint, vitest 4 with jsdom + RTL + jest-dom).
- Playwright smoke committed (`e2e/smoke.spec.ts`): headless Chromium against the served export via `serve out` — `1 passed`.
- Full Phase-1 runtime set installed per TECH §21 (dexie, dexie-react-hooks, zustand, valibot, date-fns, @serwist/next, serwist, clsx, tailwind-merge, vaul, motion, lucide-react, sonner, papaparse) plus engineering infra (§3.6). Deferred packages (recharts/jspdf/@supabase) NOT installed.

### S01-T02 — Token System & 4-Theme Engine ✔
- `src/app/globals.css`: Tailwind v4 CSS-first — no `tailwind.config.*` anywhere (verified by search). `@theme inline` maps canvas/glass/hairline/text/accent tokens; stitch type scale (headline/title/body/currency/label), spacing rhythm (12/16/20/32), radii (14/16/28) consumed once here.
- Four palettes switchable at runtime via `data-theme`: aurora-sage (verbatim TECH §12), twilight-slate, frost-light, oled-black (anchored to PRD §11.3 / UI_DESIGN_SPEC §3 values; derivations commented in-file). `.tabular`, `.safe-bottom`, `.glass-material`, specular primitive, reduced-transparency (media query **and** `[data-reduce-transparency]`), reduced-motion included.
- Pre-paint bootstrap inline script in root layout reads `auraspend-theme` before paint (TECH §10.3); constants injected from a plain module (`src/lib/theme-config.ts`) after discovering that importing value-exports across the `'use client'` boundary serializes client-references (`undefined`) into the bootstrap.
- Evidence (Playwright, `e2e/theme.spec.ts`, all passing):
  - Palette repaint screenshots for all four themes → `aura-spend/qa-evidence/theme-{aurora-sage,twilight-slate,frost-light,oled-black}.png`.
  - Hard-refresh no-flash: MutationObserver timeline captured the FIRST pre-paint application = persisted theme at <100 ms after navigation start → `qa-evidence/theme-reload-no-flash.png`.
  - `.tabular` computed style assertion: `fontVariantNumeric` contains `tabular-nums` on fixture amounts (fixture kept permanently at `/dev/tokens`).

### S01-T03 — Common Primitives ✔
- Delivered: `src/lib/cn.ts` (clsx+tailwind-merge), `components/common/{ClientOnly,GlassCard,GlassButton,HairlineDivider}.tsx` + fixtures page `/dev/primitives`.
- `renderToString(<ClientOnly>…)` returns empty string pre-mount; children mount post-hydration (test-proven; build prerender shows no window access).
- GlassCard GPU-isolation unit assertions (I19): inline `transform: translateZ(0)` + `contain: paint`; stacked-card test counts exactly ≤2 backdrop layers.
- HairlineDivider: inline height exactly `1px` + `backgroundColor: var(--hairline)` (computed-style assertion per theme token).
- axe scans (axe-core in jsdom): zero critical violations on primitives fixture and GlassButton isolation (color-contrast deferred to Sprint 07 in-browser audit; jsdom cannot resolve theme variables).
- Tests green: ClientOnly(3) + GlassCard(3) + GlassButton(4) + HairlineDivider(2) + axe(2).

### S01-T04 — Persistent Shell & LiquidGlassTabBar ✔
- `src/app/(shell)/layout.tsx` persists across all child routes (Next layouts guarantee); placeholders shipped: `/` calendar home, `/ledger`, `/categories`, `/reports`, `/settings` (+ inert `/print/report/[month]` stub required by T07 budget wiring).
- TabBar: `role="tablist"` + `role="tab"` links, `aria-selected`/`aria-current`, arrow/Home/End keyboard nav, visible focus rings (global `:focus-visible` accent outline), ≥44×44pt targets, motion layout pill (transform-only), glass material + specular + GPU isolation (I18/I19).
- E2E evidence (`e2e/shell.spec.ts`, passing):
  - Shell-marker trick proves the tab bar node is never remounted across all four tab switches; switches complete well under the perceived-100ms bar locally.
  - Indicator animation observed mid-spring sampling computed `transform` each frame → transform-only confirmed.
  - **Two-Material audit #1 automated**: on every placeholder route the ONLY element with a non-none `backdrop-filter` is the tab bar (`nav(tabbar)`), count == 1.
  - Bounding-box audit: all tabs ≥44×44pt.

### S01-T05 — FloatingActionButton ✔
- `FloatingActionButton.tsx` + `src/lib/navigation.ts` (`isCalendarContext`: `/` and `/calendar*` only).
- Component tests with pathname mocks: rendered on `/`; absent on `/ledger`, `/reports`, `/settings`, `/categories`; inline `translateZ(0)`/`contain:paint` asserted.
- E2E evidence (`e2e/fab.spec.ts`, passing): visibility toggle across routes; settled hit area ≥56×56pt positioned above the tab bar clear of `env(safe-area-inset-bottom)`; press spring suppressed under `reducedMotion: reduce` while remaining tappable; Two-Material extension on `/`: exactly one blurred surface besides the nav = the FAB. Screenshot `qa-evidence/fab-calendar.png`.

### S01-T06 — Provider Layer ✔
- `src/types/models.ts` full §5 contracts (introduced early as the repository contract depends on them; `ThemeMode` canonical in `types/theme.ts`, re-used here).
- `services/storage/IExpenseRepository.ts` verbatim §7 surface; `StubRepository` implements 100% of it in-memory with empty fixtures + settings singleton `app-settings` (ADR-15 defaults); soft-delete tombstones; UUIDv4 via `crypto.randomUUID()` (I02).
- Providers: `StorageProvider` (+`createStorageAdapter()` single swap point for Sprint 02 Dexie), `PWAProvider` skeleton (online status only, NO service worker yet), Zustand stores `useAppStore`/`useThemeStore`; ThemeProvider refactored onto the store (store = SSOT, same public context API; mount-time reconcile with the pre-paint attribute).
- Verification:
  - Scratch consumer `SettingsScratch` on `/settings` reads settings exclusively through context (zero dexie/storage imports) — browser E2E asserts hydrated `USD`/`aurora-sage` (`e2e/providers.spec.ts`).
  - Seam swap proven by test: an interface-typed fake repository injected via `<StorageProvider repository={fake}>` changes consumer output with ZERO component edits.
  - Selector isolation proven: component subscribed to `activeDate` does NOT re-render when `drawer` changes (render-count assertions).
  - StubRepository suite: CRUD round-trip, singleton settings merge, expense-only daily aggregation, wipe-reset — 6 tests green.

### S01-T07 — Performance Harness & CI Gates ✔
- `.size-limit.mjs` computes budgets from the App Router build manifest:
  - Calendar initial JS = exact union of root+shell layout/page script chunks → **159.31 KB gzip ≤ 180 KB ✔**
  - Reports incremental (route chunks beyond shell baseline) → **136 B ≤ 40 KB ✔**
  - Export/print incremental → **136 B ≤ 20 KB ✔**
  - Route chunk paths contain glob metacharacters (`(shell)`, `[month]`) → measured files are staged into a flat dir (`.size-limit-work/`, gitignored) so size-limit measures literal files. Accounting note: initial-JS excludes the nomodule-only polyfill bundle (38.6 KB) and CSS, matching the PRD metric's meaning ("Initial JS … incl. framework" executed on modern targets).
- Bundle analyzer: `npm run analyze` produces static reports `.next/analyze/{client,nodejs,edge}.html`.
- Negative test (proof of enforcement): temporarily imported Dexie into the print route's client graph → rebuilt → `size-limit` **exit=1**, log: `Package size limit has exceeded by 82.83 kB` (and reports entry exceeded too during the experiment). Fixture removed; re-run exit=0.
- CI workflow `.github/workflows/ci.yml` (repo root): quality(typecheck→lint) → test(vitest --coverage + artifact) → build-budget(analyze build → size-limit | tee + analyzer artifacts) → e2e-smoke (PR-only, Playwright). Hardening per DEVOPS §6.4: actions pinned to full commit SHAs (`checkout@11d5960…`, `setup-node@49933ea…`, `upload-artifact@ea165f8…`, verified via GitHub API), least-privilege `permissions: contents: read`, concurrency cancel-in-progress, Node 22 pinned, npm cache via setup-node.

---

## Definition of Done Sweep (master §4.2)
- [x] typecheck + lint green on every ticket commit
- [x] full suite green: 34 unit/component + 16 E2E (one load-flake pair re-verified individually: 8/8)
- [x] cited invariants honored — I05 (`output:'export'`), I06 (ClientOnly/prerender-safe stubs/bootstrap try-catch), I16 (.tabular + computed-style test), I17 (reduced-motion/transparency ladders), I18/I19 (audit #1 automated; translateZ+contain on all glass), I10 (components consume interface only), I22/I21 (CI-enforced budgets), I02 (randomUUID in stub), I14 (persistent-shell marker evidence)
- [x] bundle delta within §18 budgets (159.31/136B/136B vs 180KB/40KB/20KB)
- [x] no new RUNTIME dependency without ADR — none added beyond TECH §21 set; devDeps added for toolchain: `@vitejs/plugin-react` (Vitest 4/Rolldown requires it for TSX), `cross-env` (portable env for scripts), `serve` (serves static export for E2E), `size-limit@11` pin (v13 needs Node ≥22.18; environment runs 22.15)
- [x] zero TODO/FIXME in delivered files

## Spec Conflicts & Deviations (protocol §3 requirement)
1. **TECH §21 `create-next-app@latest`** now scaffolds Next 16; §3.1 mandates next 15.x → pinned `create-next-app@15.5.23`. Priority rule applied (TECH §3.1 over §21 example).
2. **A15/§9.1 claim** "`optimizePackageImports` stable top-level since Next 15" — next@15.5.23 rejects it top-level (`Unrecognized key`); implemented under `experimental:` (supported since 15.0), intent preserved, flagged for TECH §23 correction.
3. **Ticket T03 says `lib/cn.ts`**, TECH §11 tree shows `utils/cn.ts` → followed the sprint file (higher priority): `src/lib/cn.ts`.
4. **`ThemeMode` location**: T02 needed it before models exist → canonical in `types/theme.ts`; T06's `models.ts` imports rather than redefines. Sprint 02 may fold it into §5's single file if preferred.
5. **Static export rejects `generateStaticParams() → []`** even with `dynamicParams=false` on 15.5 (misleading "missing generateStaticParams" error) → print route emits one inert fixture month `2026-08`.
6. **size-limit version**: v13 requires Node ≥22.18 (env: 22.15.0) → pinned `size-limit@11` (`path` key semantics, gzip mode). Budget numbers unchanged (match PRD §8.1 verbatim).
7. **npm audit**: 11 high advisories, ALL inside next@15.5's bundled postcss/sharp (build-time surface; runtime deps clean). Fix path forces next@16 → conflicts with the version mandate. Accepted risk, to be tracked by nightly audit from DEVOPS §6.2.
8. **PR protocol**: `gh` CLI unavailable in this environment → PR mirrored as local squash-merge after all gates green; remote push/tag-publish left to maintainer.

## Environment Incident Log (disclosure)
The workspace exhibited intermittent file-state rollbacks (a written `globals.css`, later `types/models.ts`, reverted to prior content; a deleted negative-test fixture transiently resurrected into one commit). Each incident was detected by post-write verification, corrected, and the final tree verified clean before merge. Root cause external to the repo (suspected sync/AV interference); recommend excluding this workspace from real-time sync tools during future sprints.

## Exit Criteria
All tickets ✔ · full suite green · pipeline green on GitHub-hosted runners (CI on push + Nightly dispatch, post Node-24 action repin `28ca4c6`) · **G3 recorded (root-domain CDN, default)** · this report filed.

---

## Post-Merge Verification (2026-08-24, maintainer-confirmed)

| Item | Status |
| :--- | :--- |
| `main` + tag `v0.1.0` pushed to origin | ✔ (`28ca4c6` = Node-24 action repin; warnings from the pre-repin run are obsolete) |
| GitHub Actions — CI & Nightly | ✔ green, zero deprecation annotations |
| Production hosting | ✔ **<https://aura-spend.vercel.app>** — Aurora Sage shell, glass tab bar, FAB, all four placeholder routes (Root Directory `aura-spend`, static export served) |
| Governance sync | ✔ `c02554e` spec corrections (deviations #1–#4 folded into TECH_STACK §23) · `8c9bda1` `nightly.yml` (DEVOPS §6.2) |
| Sprint-01 statuses | ✔ header + 7/7 tracker rows flipped in `SPRINT_01_CORE_FOUNDATION.md` |
