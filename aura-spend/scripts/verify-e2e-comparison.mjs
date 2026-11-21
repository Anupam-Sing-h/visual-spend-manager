import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function* testsIn(suites, parentTitles = []) {
  for (const suite of suites) {
    const titles = [...parentTitles, suite.title];
    for (const spec of suite.specs) {
      for (const test of spec.tests) {
        const id = JSON.stringify([
          test.projectId, spec.file, spec.line, spec.column, ...titles, spec.title,
        ]);
        const label = `${test.projectName} ${spec.file}:${spec.line} ${spec.title}`;
        yield [id, { ...test, label }];
      }
    }
    yield* testsIn(suite.suites ?? [], titles);
  }
}

function readTests(path) {
  const report = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(report.errors.length, 0, `${path} contains Playwright runner errors`);
  const tests = new Map();
  for (const [id, test] of testsIn(report.suites)) {
    assert(!tests.has(id), `Duplicate test in ${path}: ${test.label}`);
    tests.set(id, test);
  }
  assert(tests.size > 0, `No tests in ${path}`);
  return tests;
}

const [inventoryPath, ...resultPaths] = process.argv.slice(2);
assert(inventoryPath && resultPaths.length, "Provide the suite inventory and at least one result report");
const expected = readTests(inventoryPath);
const assigned = new Set();
let unexpected = 0;

for (const [index, path] of resultPaths.entries()) {
  const tests = readTests(path);
  const counts = { expected: 0, flaky: 0, unexpected: 0, skipped: 0 };
  let retryAttempts = 0;
  for (const [id, test] of tests) {
    const planned = expected.get(id);
    assert(planned, `Unlisted test: ${test.label}`);
    assert(!assigned.has(id), `Test appears in multiple reports: ${test.label}`);
    assert(Object.hasOwn(counts, test.status), `Unknown test status: ${test.label}`);
    if (planned.expectedStatus === "skipped") {
      assert.equal(test.status, "skipped", `Skip status changed: ${test.label}`);
    } else {
      const last = test.results.at(-1);
      assert(last && ["passed", "failed", "timedOut"].includes(last.status) && test.status !== "skipped",
        `Test did not complete: ${test.label}`);
    }
    assigned.add(id);
    counts[test.status]++;
    retryAttempts += test.results.filter(({ retry }) => retry > 0).length;
  }
  unexpected += counts.unexpected;
  console.log(`Job ${index + 1}: ${tests.size} selected, ${counts.expected} expected outcomes, ` +
    `${counts.flaky} flaky, ${counts.unexpected} failed, ${counts.skipped} skipped, ${retryAttempts} retry attempts`);
}

const missing = [...expected].filter(([id]) => !assigned.has(id)).map(([, test]) => test.label);
assert.equal(missing.length, 0, `Tests missing from reports:\n${missing.join("\n")}`);
assert.equal(unexpected, 0, "Playwright reported unexpected outcomes");
console.log(`Verified ${assigned.size} tests against the unsharded inventory.`);
