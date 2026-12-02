import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const currentAttempt = Number(process.argv[2]);
assert(Number.isSafeInteger(currentAttempt) && currentAttempt > 0, "Provide the current run attempt");

const pages = JSON.parse(readFileSync(0, "utf8"));
const artifacts = pages.flatMap(({ artifacts }) => artifacts);
const candidates = [];
for (const { name, id, expired } of artifacts) {
  const match = /^e2e-comparison-([1-9]\d*)-shard-([12])$/.exec(name);
  if (!match) continue;
  const attempt = Number(match[1]);
  if (attempt <= currentAttempt) {
    candidates.push({ name, id, expired, attempt, shard: Number(match[2]) });
  }
}

const selection = [1, 2].map((shard) => {
  const matches = candidates.filter((candidate) => candidate.shard === shard);
  assert(matches.length > 0, `Missing shard ${shard} artifact in this workflow run`);
  const latestAttempt = Math.max(...matches.map(({ attempt }) => attempt));
  const latest = matches.filter(({ attempt }) => attempt === latestAttempt);
  assert.equal(latest.length, 1, `Multiple artifacts for shard ${shard} attempt ${latestAttempt}`);
  const [{ name, id, expired }] = latest;
  assert.equal(expired, false, `Shard ${shard} artifact ${name} is expired or unavailable`);
  assert(Number.isSafeInteger(id) && id > 0, `Invalid artifact ID for shard ${shard} attempt ${latestAttempt}`);
  return { shard, attempt: latestAttempt, id };
});

console.log(JSON.stringify(selection));
