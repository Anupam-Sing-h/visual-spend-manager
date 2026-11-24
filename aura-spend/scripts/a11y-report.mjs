import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(process.cwd(), "..", "qa-evidence", "a11y");
if (!fs.existsSync(dir)) {
  console.error(`No audit directory at ${dir}. Run the a11y specs first.`);
  process.exit(1);
}

const read = (prefix) =>
  fs
    .readdirSync(dir)
    .filter((file) => file.startsWith(prefix) && file.endsWith(".json"))
    .map((file) => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")));

const axe = read("axe-");
const targets = read("targets-");
const motion = read("motion-");

const violations = axe.flatMap((run) =>
  (run.violations ?? []).map((violation) => ({
    ...violation,
    route: run.route,
  })),
);
const unexcepted = axe.flatMap((run) => run.unexcepted ?? []);
const stale = axe.flatMap((run) => run.stale ?? []);

const countBy = (items, key) => {
  const map = new Map();
  for (const item of items) {
    const value = typeof key === "function" ? key(item) : item[key];
    map.set(value, (map.get(value) ?? 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
};

const topRules = countBy(violations, "rule").slice(0, 20);
const byRoute = countBy(violations, "route");
const byImpact = countBy(violations, (violation) => violation.impact ?? "unknown");

const targetChecks = targets.flatMap((run) =>
  (run.routes ?? []).flatMap((route) =>
    route.targets.map((target) => ({
      width: run.width,
      route: route.route,
      ...target,
    })),
  ),
);
const targetFailures = targetChecks.filter((target) => !target.pass);

const motionFindings = motion.filter(
  (sample) =>
    (sample.running?.length ?? 0) > 0 || (sample.slow?.length ?? 0) > 0,
);

const lines = [
  "# Issue #24 accessibility audit",
  "",
  `Generated: ${new Date().toISOString()}`,
  "",
  "## Axe routes",
  "",
  `- Routes audited: ${axe.length}`,
  `- Total violations: ${violations.length}`,
  `- Unexcepted: ${unexcepted.length}`,
  `- Stale exceptions: ${stale.length}`,
  "",
  "### By impact",
  "",
  "| Impact | Count |",
  "| --- | --- |",
  ...byImpact.map(([impact, count]) => `| ${impact} | ${count} |`),
  "",
  "### By route",
  "",
  "| Route | Count |",
  "| --- | --- |",
  ...byRoute.map(([route, count]) => `| ${route} | ${count} |`),
  "",
  "### Top rules",
  "",
  "| Rule | Count |",
  "| --- | --- |",
  ...topRules.map(([rule, count]) => `| ${rule} | ${count} |`),
  "",
  "## 44pt targets",
  "",
  `- Viewports: ${targets.length}`,
  `- Checks: ${targetChecks.length}`,
  `- Failures: ${targetFailures.length}`,
  "",
  ...(targetFailures.length > 0
    ? [
        "| Width | Route | Selector | Box | Probe | Name |",
        "| --- | --- | --- | --- | --- | --- |",
        ...targetFailures
          .slice(0, 80)
          .map(
            (failure) =>
              `| ${failure.width} | ${failure.route} | ${failure.selector} | ${failure.box.width}x${failure.box.height} | ${failure.probe} | ${failure.name || "(none)"} |`,
          ),
        targetFailures.length > 80
          ? `\n_Showing 80 of ${targetFailures.length} failures._`
          : "",
      ]
    : ["No failures."]),
  "",
  "## Reduced motion",
  "",
  `- Surfaces: ${motion.length}`,
  `- Surfaces with findings: ${motionFindings.length}`,
  "",
  ...motionFindings.map(
    (sample) =>
      `- ${sample.surface}: ${sample.running?.length ?? 0} running, ${sample.slow?.length ?? 0} slow`,
  ),
  "",
];

fs.writeFileSync(path.join(dir, "summary.md"), lines.join("\n"));
console.log(`Wrote ${path.join(dir, "summary.md")}`);
