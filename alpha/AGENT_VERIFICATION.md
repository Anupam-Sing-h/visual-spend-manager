# AuraSpend verification guidance

Read this before dispatching checks or changing test fixtures. It supplements the standing rules in [AGENTS.md](../AGENTS.md). Commands listed here do not grant permission to run them.

## Dispatch and execution

- Run all npm commands from `aura-spend/`. Use Node 22 and npm 11.
- Use PowerShell 5.1 syntax. Run commands separately, or condition a following command on the previous result. Do not use shell `&&`, Unix `head` or Unix `tail`. Quote `"@visual"`.
- Include exact commands in execution order, expected counts from the relevant baseline and the allowed scope. When counts are unknown, say so and report observed counts.
- Verification agents are read-only. They may produce normal test/build artifacts, but must not edit source, fix failures, commit, push or merge unless explicitly ordered.
- Report pass/fail per step, actual counts and the first lines of any failure. Let failing commands finish and capture assertions and stacks. Distinguish assertion failures from collection, sandbox and server-start failures.
- Run gates and builds sequentially. Never run a build while typecheck or another gate is using `.next`.

## Commands and gate order

Read `aura-spend/package.json` and CI configuration for the current scripts. Run authorized quality checks in this order, as separate commands:

```powershell
npm run typecheck
npm run lint
npm test -- --fileParallelism=false
```

| Purpose | Command or rule |
| --- | --- |
| One unit file | `npm test -- src/utils/money.test.ts` |
| Coverage gates | `npm run test:coverage -- --fileParallelism=false` |
| Static export | `npm run build`, writes `out/` |
| Analyzed build | `npm run analyze`, also runs a build |
| Bundle limits | `npm run size` |
| Browser smoke | `npm run e2e`, requires a fresh export |
| Existing export preview | `npm run serve` |

Use npm test scripts so the required `cross-env VITE_CONFIG_NATIVE_IGNORE_WARNING=true` prefix is applied. Avoid bare Vitest invocations. CI stages run quality, test with coverage, build-budget with analyze and size, then e2e-smoke. PR browser evidence and main-branch evidence are separate.

Run Dexie-backed files individually or within one serial suite using `--fileParallelism=false`; never dispatch parallel Dexie batches. A suspected flaky file gets one solo retry before classification. For a Windows exact-path filter that finds no tests, retry using a unique filename substring.

## Authorized build batch

Use one subagent job for the complete build-dependent sequence:

1. Clean the app's `.next` output and run one fresh build, using `npm run analyze` when bundle analysis is required. Resolve and verify the cleanup target before removing it.
2. Check that `.next/app-build-manifest.json` has at least 14 page entries. Windows builds have returned exit 0 with empty or truncated manifests. Do not accept that output as a valid build.
3. Run `npm run size` against that export.
4. Run the authorized e2e scope against the same export. Read back the test results and exercised behavior.

Avoid repeated builds. Unit-covered changes may defer browser proof to the next authorized batch; record the deferral in the handoff. Repeat a clean build only when evidence is needed or the export is corrupt. Playwright serves `out/` itself, but does not build it. A server that never becomes ready means browser acceptance is inconclusive, even if no test assertions ran.

Visual specs are `e2e/visual-baseline.spec.ts` and `e2e/greyscale.spec.ts`. Run their authorized scope with `--grep "@visual"`. Store visual artifacts and per-ticket manual device gate notes in gitignored `aura-spend/qa-evidence/` using [DEVICE_GATE_TEMPLATE.md](DEVICE_GATE_TEMPLATE.md) (`gate-<ticket>-<slug>.md`, using `PASS`/`FAIL`/`UNRUN`/`DEFERRED`/`N/A` per trigger with mandatory silent-mode and reduced-motion rows). Because `qa-evidence/` is gitignored and never travels with clones, record a redacted summary in the PR, handoff, or issue comment, and never invent missing observations or claim physical audio/haptics from browser emulation.

## Test and UI traps

- Dexie live updates can need 8–15 seconds. Use `waitFor` with at least 10 seconds where propagation is expected, rather than a one-second `findByTestId` assumption. Retry a load-related failure solo before changing behavior.
- Seed view preferences before mounting calendar month tests, otherwise hydration can switch the test to today's month.
- AudioContext constructor mocks must use a constructible `function`, not an arrow. Best-effort catches can hide a broken mock as silence.
- Assert save-triggered haptics after async completion, or poll the spy. For module singletons, share one stub per describe and clear its calls between tests.
- Select canvas layers by test IDs rather than `firstElementChild`, which can be a floating button. Tree zoom clamps the rendered scale product, uses parent-based widths and snaps nearest-step ties upward. Keep spotlight ancestors and over-budget descendants.
- In specs that navigate while offline, block spurious `online` events before the first navigation, unless the test waits for reload-on-online. Emulation can fire one mid-navigation, and Serwist's `reloadOnOnline` handler reloads the previous route, racing the test's `goto`. Register a listener that calls `stopImmediatePropagation` in `page.addInitScript`; init scripts run before app scripts, so it wins. The blocker also swallows app-level `online` handlers.
- Use forward slashes for paths containing `(shell)` with tools that mishandle Windows backslashes.
- Before changing ledger-editor locators, check whether both the shell and local editor mount on `/ledger`. Historical tests used `.first()` to disambiguate.
- Before adapting onboarding, category-save or budget fixtures, read the current implementation and the relevant handoff. Old onboarding step numbers, Save-button recipes and additive budget rollups in the history are historical evidence, not current acceptance rules.

## Reporting and closeout

Record commands, tested revision, counts, failures, retries and observed runtime behavior. State which results were read directly and which the owner reported. Keep scoped reruns separate from full-suite evidence. Do not rerun an already-green full suite unless later edits or unresolved failures justify it.

Read the [latest closeout handoff](HANDOFF_2026-12-10_ISSUES_20_23_DEP61_CLOSEOUT.md) for current CI, device-gate, and open PR #70 status, the [2026-12-04 issues and backlog audit closeout](HANDOFF_2026-12-04_ISSUES_17_26_27_CLOSEOUT.md) for earlier audit records, the [2026-12-02 CI and dependency closeout](HANDOFF_2026-12-02_CI_DEPS_CLOSEOUT.md) for sharding and dependency history, the [offline PR handoff](HANDOFF_2026-11-18_OFFLINE_PR.md) for hydration repair publication, and the [offline investigation](HANDOFF_2026-11-09_DEPLOYED_OFFLINE.md) for runtime proof and remaining limits. The [reliability closeout](HANDOFF_2026-11-08_RELIABILITY_CLOSEOUT.md) records earlier integration and dependency follow-up. The earlier [Issue 21](HANDOFF_2026-10-27_ISSUE_21_ACCEPTANCE.md) and [Issue 5](HANDOFF_2026-10-22_ISSUE_5_LOCAL.md) handoffs preserve historical acceptance. Verify live Git and CI state before continuing.
