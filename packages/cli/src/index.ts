import { readFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const command = args[0];
const libIdx = args.indexOf("--library");
const library = libIdx >= 0 ? args[libIdx + 1] : process.cwd();

if (command === "list") {
  const manifest = JSON.parse(readFileSync(join(library, "icons.json"), "utf8"));
  for (const icon of manifest.icons) console.log(icon.name);
} else {
  console.error(`Unknown command: ${command ?? "(none)"}`);
  process.exit(1);
}
