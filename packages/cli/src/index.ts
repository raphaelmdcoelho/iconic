import { readFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const command = args[0];
const libraryFlag = args.indexOf("--library");
const libraryDir = libraryFlag >= 0 ? args[libraryFlag + 1] : process.cwd();
if (!libraryDir) {
  console.error("--library requires a directory");
  process.exit(1);
}

if (command === "list") {
  const manifest = JSON.parse(readFileSync(join(libraryDir, "icons.json"), "utf8"));
  for (const icon of manifest.icons) console.log(icon.name);
} else {
  console.error(`Unknown command: ${command ?? "(none)"}`);
  process.exit(1);
}
