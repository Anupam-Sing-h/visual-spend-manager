import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const selector = fileURLToPath(new URL("./select-e2e-shard-artifacts.mjs", import.meta.url));

function artifact(attempt, shard, id, expired = false) {
  return { name: `e2e-comparison-${attempt}-shard-${shard}`, id, expired };
}

function select(attempt, ...pages) {
  return spawnSync(process.execPath, [selector, String(attempt)], {
    input: JSON.stringify(pages.map((artifacts) => ({ artifacts }))),
    encoding: "utf8",
  });
}

function selected(result) {
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test("selects both shards on an initial or full rerun", () => {
  const result = select(2, [artifact(1, 2, 11), artifact(2, 2, 22), artifact(2, 1, 21)]);
  assert.deepEqual(selected(result), [
    { shard: 1, attempt: 2, id: 21 },
    { shard: 2, attempt: 2, id: 22 },
  ]);
});

test("selects the latest numeric attempt per shard across pages", () => {
  const result = select(10,
    [artifact(9, 1, 91), artifact(9, 2, 92)],
    [artifact(10, 1, 101), artifact(8, 2, 82)],
  );
  assert.deepEqual(selected(result), [
    { shard: 1, attempt: 10, id: 101 },
    { shard: 2, attempt: 9, id: 92 },
  ]);
});

test("reports a missing shard even when unrelated or future artifacts exist", () => {
  const result = select(2, [
    artifact(2, 1, 21),
    artifact(3, 2, 32),
    { name: "e2e-comparison-2-shard-2-extra", id: 22, expired: false },
    { name: "e2e-comparison-html-2", id: 23, expired: false },
  ]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing shard 2 artifact in this workflow run/);
});

test("fails when the latest artifact is expired and an older copy exists", () => {
  const result = select(2, [artifact(1, 1, 11), artifact(2, 1, 21, true), artifact(1, 2, 12)]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Shard 1 artifact e2e-comparison-2-shard-1 is expired/);
});

test("fails when two artifacts claim the same latest attempt and shard", () => {
  const result = select(2, [artifact(2, 1, 21), artifact(2, 1, 22), artifact(1, 2, 12)]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Multiple artifacts for shard 1 attempt 2/);
});
