import { writeFileSync } from "node:fs";
import { readSizeGraphs, stageSizeFiles } from "./scripts/size-graphs.mjs";

const report = readSizeGraphs();
const staged = stageSizeFiles(report.routes.flatMap((route) => route.files));
writeFileSync(".next/size-attribution.json", `${JSON.stringify(report, null, 2)}\n`);

export default report.routes.map((route) => ({
  name: route.name,
  path: route.files.map((file) => staged.get(file)),
  limit: route.limit,
  gzip: true,
  running: false,
}));
