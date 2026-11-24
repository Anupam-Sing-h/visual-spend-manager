import fs from "node:fs";
import path from "node:path";

/** Clear the previous run's evidence once, before any a11y spec writes. */
export default function globalSetup(): void {
  const dir = path.join(process.cwd(), "..", "qa-evidence", "a11y");
  if (!fs.existsSync(dir)) return;
  for (const file of fs.readdirSync(dir)) {
    if (file === "summary.md" || file.endsWith(".json")) {
      fs.unlinkSync(path.join(dir, file));
    }
  }
}
