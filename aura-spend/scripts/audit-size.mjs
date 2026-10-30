import { writeFileSync } from "node:fs";
import { readSizeGraphs } from "./size-graphs.mjs";

const report = readSizeGraphs();
writeFileSync(".next/size-attribution.json", `${JSON.stringify(report, null, 2)}\n`);
console.log(`Validated ${report.pageCount} manifest entries and exported initial script graphs.`);
console.table(report.routes.map(({ key, legacyGzipBytes, gzipBytes }) => ({ route: key, pageOnlyGzipBytes: legacyGzipBytes, correctedGzipBytes: gzipBytes })));
