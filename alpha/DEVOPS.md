# AuraSpend v4.0-alpha — DevOps, Version Control & Security Protocol

**Companion Documents:** [`PRD.md`](./PRD.md) · [`TECH_STACK.md`](./TECH_STACK.md) · [`roadmap/00_MASTER_ROADMAP.md`](./roadmap/00_MASTER_ROADMAP.md)  
**Scope:** Repository workflow, CI/CD pipelines, container stance, and the security development checklist.  
**Activation:** §1–§5 activate the moment Sprint 01-T01 creates the repository; §6 activates with the first push; §8 applies to every ticket from day one.

---

## 0. Authority & Scope Rules
1. This document governs **process**, not product behavior (PRD) or engineering design (TECH_STACK).
2. Where a ticket's Verification checklist and this document overlap, both must pass.
3. Amendments are additive and dated at the bottom, matching the house style.

---

## 1. Repository Layout & Hygiene

| Rule | Detail |
| :--- | :--- |
| Committed | All source, configs, docs (`alpha/**`, `roadmap/**` historical, `stitch/**`, specs). |
| Never committed | `node_modules/`, `.next/`, `out/`, `coverage/`, `playwright-report/`, `test-results/`, `.env*` (`.env.example` allowed, placeholders only). |
| **Prototype isolation** | `stitch/` is documentation. It MUST NOT be copied into `public/` and MUST NOT ship in build output. *(This overrides the illustrative `public/mockups/` entry that appeared in early drafts of TECH §11 — corrected there by changelog.)* |
| Generated QA evidence | Uploaded as CI artifacts, never committed. Sprint reports may link artifact URLs. |

---

## 2. Branching Model — Trunk-Based

```text
main  ── always shippable, protected ─── squash-merge only
  │
  ├── sprint/01-core-foundation
  ├── sprint/02-storage-math        ← one branch PER SPRINT
  ├── sprint/03-calendar-logging        (never shared between sessions)
  ├── ...
  ├── fix/<ticket-or-issue-slug>        (out-of-cycle fixes)
  └── chore/<slug>                      (tooling/docs)
```

| Rule | Detail |
| :--- | :--- |
| One session, one branch | Two AI sessions must NEVER share a working branch. Parallel sprints (e.g., 02 ∥ 04 after 01) run in separate `git worktree`s — two checkouts, zero interference. |
| Merge order | Follows the roadmap dependency graph exactly (master §1). A sprint branch may open its PR early but merges only after its dependency sprint merged. |
| Sync discipline | Rebase onto `main` before opening the PR; resolve conflicts locally, never on `main`. |
| Protection on `main` | Require PR + green CI + linear history; disable force-push and deletion. Solo ≠ unprotected. |

Useful commands (reference):
```bash
git worktree add ../aura-sp-04 -b sprint/04-taxonomy-tree   # parallel session isolation
git rebase main                                              # before every PR
git merge --squash sprint/02-storage-math                    # via PR, locally mirrored
```

---

## 3. Commit Convention

Conventional Commits **plus mandatory roadmap ticket tag** — this is what makes every commit auditable against its Verification checklist:

```text
<type>(<scope>): <imperative summary> [S{nn}-T{mm}]

feat(storage): transaction CRUD with tombstones [S02-T04]
fix(math): hare-niemeyer tie-break order [S02-T11]
test(vault): legacy v3.0 migration fixtures [S06-T06]
chore(ci): enable size-limit budgets [S01-T07]
```

| Rule | Detail |
| :--- | :--- |
| Types | `feat` `fix` `test` `perf` `refactor` `docs` `chore` |
| Granularity | One logical unit per commit; a ticket may span several commits; NEVER mix two tickets in one commit. |
| Gate | A PR touching ticket X must contain ≥1 commit tagged `[X]` (CI-enforceable via regex over PR commits). |

---

## 4. Tags & Release Line

Versions track the ROADMAP, not calendar dates:

| Milestone | Tag |
| :--- | :--- |
| Sprint 01 complete | `v0.1.0` |
| Sprint 02 complete | `v0.2.0` |
| Sprint 03 complete | `v0.3.0` |
| Sprint 04 complete | `v0.4.0` |
| Sprint 05 complete | `v0.5.0` |
| Sprint 06 complete | `v0.6.0` |
| Sprint 07 sign-off (audits 12/12) | `v4.0.0-rc.1` |
| Phase 1 general availability | `v4.0.0` |
| Sprint 08 cloud sync released | `v4.1.0` |

Patch bumps (`v0.x.N`) for between-sprint fixes on `main`.

---

## 5. Pull Request Protocol

Every sprint opens ONE PR per sprint branch (ticket-scoped commits inside). The PR description IS the governance record:

```markdown
## Sprint {nn} — {title}
Depends on: #{issue-of-prior-sprint}   Gate(s): {Gx if any}

## Ticket Verification (paste checklist, tick with evidence links)
- [ ] S{nn}-T01 — {title}
      - evidence: {command outputs / artifact links / screenshots}
- [ ] S{nn}-T02 …

## Definition of Done (master §4.2)
- [ ] typecheck + lint green
- [ ] full test suite green, coverage gates met
- [ ] cited invariants honored (mechanism pointed to)
- [ ] bundle delta within §18 budgets (size-limit job green)
- [ ] no undeclared dependencies (ADR rows appended if any)
- [ ] zero TODO/FIXME in delivered files

## Spec conflicts encountered
- {none | list + resolution proposal}
```

Reviewer pass (even solo): walk the DoD boxes against evidence, spot-check two cited invariants in the diff, confirm `stitch/` untouched, merge = sign-off.

---

## 6. GitHub Actions Pipelines

Enforces TECH §17 pipeline order. Start minimal; expand only as sprints demand.

### 6.1 `ci.yml` — every push + PR
| Job | Steps | Fails when |
| :--- | :--- | :--- |
| **quality** | `npm run typecheck` → `npm run lint` | any error |
| **test** | `vitest run --coverage` → upload coverage artifact → enforce I23 thresholds | coverage below gate OR any red test |
| **build-budget** | `next build` → `size-limit` → upload `@next/bundle-analyzer` report | budget breach (§18) OR build failure |
| **e2e-smoke** | Full Chromium suite across two shards (PRs only) | any Playwright failure |
| **a11y** | `npm run e2e:a11y` gate — axe routes, the #42 v2 theme sweep, 44pt targets, reduced motion + evidence artifact (PRs only) | any accessibility test failure |

Shared: npm cache, `concurrency` cancel-in-progress per ref, Node LTS matrix pinned to one version (add matrix only if a real divergence appears).

#### Accessibility audit on PRs (#42 follow-up 2)

The PR `a11y` job is the twin of the Nightly a11y job: same steps, PR-only condition, 30-day evidence retention (`pr-a11y` artifact). It runs 77 tests (13 default axe surfaces plus one exception-hygiene test, 52 v2 theme-sweep runs, 5 target viewports, 6 motion surfaces) after `test`, in parallel with `build-budget` and the browser shards. The default `npm run e2e` selection still ignores `a11y-*.spec.ts`; the job runs the a11y config explicitly. It is advisory by owner decision 2026-11-26: the check name, the failure and the artifact make a regression visible on the PR, and making it required is an owner action in the GitHub UI (the branch-protection API is unavailable on this plan). Measured on the first PR run of `chore/a11y-pr-gate`: the job passed in 5m57s ([run 45810389037](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/45810389037)), finishing inside the browser-shard window, so the PR critical path is unchanged and the added cost is about 6 runner minutes per PR. For comparison, the merged-main Nightly ran the same 77-test gate in 6m48s ([run 45810203564](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/45810203564)), up from 3m34s for the pre-sweep 25-test gate. Rollback: delete the `a11y` job block from `ci.yml` — nothing depends on it, and Nightly enforcement and the default e2e selection are unchanged.

### 6.2 `nightly.yml` — scheduled evidence generator
Full Playwright suite across two shards, including the offline journeys → artifacts retained 90 days. Feeds Sprint 07 audit sign-off and regression watch between sprints. Lighthouse CI remains deferred.

#### Browser execution: two shards by default

PR CI and scheduled Nightly run the full Chromium suite as two shards, one worker each, through `.github/workflows/e2e-comparison.yml` with `mode: sharded`. Each shard builds and audits the same source revision, runs `--shard=n/2`, and uploads its JSON results, Playwright blob, raw results and traces. The report job merges the blobs, verifies that the shard union accounts for every test in the unsharded inventory exactly once, and fails on any failed, missing or unexpected outcome. PR artifacts are retained 30 days; Nightly artifacts 90 days. A wrapper job in `ci.yml` keeps the `e2e-smoke` check name, so branch protection does not need to change.

Evidence for the default: two matched pairs on `9ade959` with the pinned Playwright 1.62.1 image and Node 22.23.5. Median wall time fell from 10m59s to 6m32s (40.5%); browser-plus-report runner minutes rose about 12%. All 360 test outcomes passed with zero retries, and each sharded run verified 46 + 44 tests. Runs: [44730947027](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44730947027), [44730952662](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44730952662), [44734638805](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44734638805), [44734644571](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44734644571).

`serial`, `two-workers`, `shards-build` and `shards-reuse` remain available for opt-in comparisons through Nightly's `e2e-mode` input. `shards-reuse` is implemented but unmeasured; do not make it the default without its own paired evidence. Every mode runs the full suite with the current assertions, retry limits and timeouts, and the dependency audit still runs in parallel.

`serial`, `sharded` and `shards-build` use the same digest-pinned Playwright image and Node 22 patch version. The image supplies Chromium, fonts and system libraries. Slow Ubuntu font downloads pushed one shard's browser setup to 4m01s in the host-runner benchmark. Update the image tag and digest when the Playwright version in `aura-spend/package-lock.json` changes. [Matched shard log](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44512221357/job/135519077107)

The script-graph audit trusts only the checked-out workspace for that command. GitHub mounts the checkout under a different owner inside the browser container. [Initial container pilot](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44534418752/job/135595960314)

Rollback: restore the single-job `e2e-smoke` in `ci.yml` and `full-e2e` in `nightly.yml`, and keep the reusable workflow. That returns to one job and one worker with no product or data impact.

For a new comparison, dispatch `serial` and `shards-build` once each on the same commit. Include image pull, runner queue, setup, build and report completion in wall time. Record total runner minutes, retries and artifacts. Use a fresh dispatch or rerun all jobs; each attempt expects its own shard evidence and reports.

### 6.3 `release.yml` — on `v*` tags
Build → size report attached → GitHub Release with notes assembled from Conventional Commits since previous tag (ticket IDs render automatically).

### 6.4 Workflow Hardening (non-negotiable)
- Third-party actions pinned to **full commit SHA**, never `@master`/`@v4` tags.
- Least-privilege: `permissions: { contents: read }` default; write scopes granted per-job only.
- Secrets via environment-scoped secrets; never echoed; `.env*` untracked (§1).

### 6.5 Deferred Jobs — enable AT Sprint 08-T01, not before
Supabase migration apply on merge to `main` · CodeQL analysis · `gitleaks` secret scan · `dependency-review` on PRs.

### 6.6 Deployments
Do NOT hand-roll deploy workflows: hosting platforms' native Git integrations (Vercel/Netlify/Cloudflare Pages) provide per-PR preview deployments and production promotion. Actions only gates merges.

---

## 7. Container Stance

| Phase | Decision |
| :--- | :--- |
| Phase 1 | Deploy the static export directly to the CDN. The pinned Playwright image for the `sharded`, `serial` and `shards-build` browser modes, including the opt-in Issue #25 comparisons, is the only approved Phase 1 Docker use. See §6.2 for the reason and measurement record. |
| Kubernetes | **Permanently rejected** — single stateless SPA + managed Postgres is the anti-K8s shape. Revisit only if this becomes a multi-service platform. |
| Sprint 08 (local testing) | `supabase start` runs via Docker — this is the sanctioned use: real local Postgres for sync/RLS integration tests instead of mocks. |
| Sprint 08 (self-host optionality) | If S08-T01 selects a VPS host instead of Vercel, adopt a slim multi-stage Node image (`node:22-alpine` build → `standalone` output runtime). Record the decision as an ADR row either way. |

---

## 8. Security Development Checklist

### 8.1 Every-ticket gates
Secrets never hardcoded · inputs validated at boundary (valibot) · no new dependency without ADR · no `dangerouslySetInnerHTML` (ESLint-banned) · destructive actions require confirmation + undo where reversible.

### 8.2 Phase 1 hard requirements
| # | Requirement | Enforcement |
| :-- | :--- | :--- |
| P1-1 | Crypto randomness exclusively via `crypto.getRandomValues`/Web Crypto; `Math.random` banned in crypto paths | Code-review gate + grep in CI |
| P1-2 | **Empty network allowlist**: Phase 1 makes ZERO network calls even while online (privacy promise made testable) | Nightly instrumented assertion |
| P1-3 | CSV formula-injection defense: leading `= + - @` cells prefix-escaped in exporter | Golden-file tests (S06-T09) |
| P1-4 | Security headers at host: strict CSP (hash/nonce for the inline theme bootstrap), `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, restrictive `Permissions-Policy` | Host config checklist at first deploy |
| P1-5 | Receipt `objectURL`s revoked after use | S03-T10 leak check |
| P1-6 | Supply chain: lockfile committed, Dependabot on, `npm audit` in nightly, lockstep majors | CI + repo settings |
| P1-7 | Vault crypto exactly per TECH §16 (PBKDF2 ≥600k, random salt/IV, downgrade rejection); password never stored/logged | S06-T04 suite |

### 8.3 Phase 2 additions (activate S08)
RLS negative-policy tests mandatory on EVERY table (server code treated as untrusted convenience) · cookies `httpOnly; Secure; SameSite=Lax` · origin-check on `/api/sync` mutations (CSRF) · platform-level rate limiting on sync endpoint · `service_role` key confined to server env — grep-gated out of client graph · gitleaks + CodeQL enabled.

### 8.4 Incident response (lite)
Suspected secret leak ⇒ rotate the secret FIRST, then purge from history (filter/BFG), then open a post-mortem ticket tagged `security`. Suspected data-loss bug ⇒ freeze the affected build tag, reproduce from snapshot fixture, patch forward — tombstones make most "losses" recoverable (§9).

---

## 9. Data-Durability Posture (formal answer to "can my local data disappear?")

AuraSpend stores everything on-device. Durability is engineered in four independent layers:

| Layer | Mechanism | Covers |
| :--- | :--- | :--- |
| L1 — Storage engine | IndexedDB (via Dexie) has **no expiry**. Records persist indefinitely; nothing ages out. | Baseline |
| L2 — Eviction lock | `navigator.storage.persist()` requested at boot (I09). Granted ⇒ browser treats data as critical and will NOT evict under storage pressure — this is the direct counter to the iOS/WebKit "purge after 7 days of disuse" behavior. Denied ⇒ visible banner + 14-day snapshot reminders (S06-T08). | Browser-managed cleanup |
| L3 — Install guidance | Installed standalone PWA (home-screen app) receives materially stronger storage treatment than a Safari tab. First-run + Settings nudge users to "Add to Home Screen"; Android uses native prompt, iOS guided sheet (S07-T02). | Tab-vs-app gap |
| L4 — Recovery net | Encrypted AES-GCM snapshots exportable anytime + auto-snapshot reminder cadence; restore validated transactionally (FR-VLT-*). | Everything above failing |

**Accidental deletion (app-side) defenses:** soft-delete tombstones + 5-second undo toast on every delete · typed-`DELETE` confirmation for the unrecoverable wipe · no destructive path reachable in one tap.

**Residual risks (honesty table)** — cannot be prevented by any web technology, only mitigated by L4:
| Risk | Why unavoidable | Mitigation |
| :--- | :--- | :--- |
| OS-level app uninstall | Removing the PWA destroys its sandboxed storage | Snapshot habit + pre-uninstall warning copy in Settings About |
| User clears site data / browser history-with-data | Explicit user action at browser level | Same as above; banner explains stakes when persist denied |
| Device loss/theft | Physical | Snapshots are portable + password-encrypted (AES-GCM-256) |

Cross-references: PRD FR-VLT-01..05 · TECH §9.4, §16 · Sprints 06-T05/T06/T08, 07-T02/T04.

---
*v4.0-alpha — process companion. Append dated amendments below.*

---

## Amendment 2026-12-01 — GitHub Actions jobs run on Instabox

Every job in `ci.yml`, `e2e-comparison.yml` and `nightly.yml` now selects `runs-on: instabox-medium` instead of `ubuntu-latest`. Steps, conditions, timeouts, container images and check names are unchanged, so the `e2e-smoke` wrapper and any branch-protection rules still match. Merged as PR #51 (`6a9478c`), followed by a test-only focus-race repair in PR #52 (`bc69f5c`).

Evidence at the migration revision: on PR #52 all eight executed checks passed on Instabox (quality 43s, test 1m52s, build-budget 1m9s, a11y 5m7s, browser shards 5m59s and 13m9s, report 25s, e2e-smoke 4s). Main CI on `bc69f5c` passed in one attempt ([run 46507260418](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46507260418)). A manually dispatched Nightly passed every job on Instabox ([run 46508301815](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46508301815)): dependency-audit 27s, a11y 5m35s, browser shard 1 5m53s, shard 2 13m35s, report 26s. Browser `export` and `e2e-comparison` stayed skipped, as designed.

Operational notes:

- The free plan allows five sandboxes. When all five are in use, Instabox queues the job (`waiting: sandbox limit reached`) instead of failing it. In the Nightly run above, shard 2 spent about eight minutes waiting for a free sandbox and took 13m35s against shard 1's 5m53s, so wall time grows under contention. Delete idle sandboxes or upgrade the plan before adding more parallel jobs.
- The Playwright browser shards still run inside the pinned container image (§6.2); Instabox only supplies the runner.
- Rollback is reverting the `runs-on` lines to `ubuntu-latest`. Runner labels are the only difference in that diff.
