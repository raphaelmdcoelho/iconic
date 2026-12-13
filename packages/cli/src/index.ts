import { parseArgs } from "node:util";
import { addIcon } from "./add.ts";
import { addTags, assignSet, removeIcon, removeTags, renameIcon } from "./edit.ts";
import { buildPackage, isTarget, TARGETS } from "./build.ts";
import { listIcons } from "./library.ts";
import { readPackageVersion } from "./version.ts";
import { join } from "node:path";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

let parsed;
try {
  parsed = parseArgs({
    allowPositionals: true,
    options: {
      library: { type: "string", default: process.cwd() },
      name: { type: "string" },
      set: { type: "string" },
      multicolor: { type: "boolean" },
      out: { type: "string" },
      only: { type: "string" },
      "package-version": { type: "string" },
      tag: { type: "string", multiple: true },
    },
  });
} catch (error) {
  fail((error as Error).message);
}

const { values, positionals } = parsed;
const [command, target, ...rest] = positionals;

try {
  if (command === "list") {
    for (const name of listIcons(values.library)) console.log(name);
  } else if (command === "add") {
    if (!target || !values.name) fail("Usage: iconic add <file.svg> --name <name> [--set <set>] [--tag <tag>]... [--multicolor]");
    const result = addIcon(values.library, target, { name: values.name, set: values.set, tags: values.tag ?? [], multicolor: values.multicolor });
    if (!result.ok) fail(result.errors.join("\n"));
    console.log(`Added ${values.name}`);
  } else if (command === "tag" || command === "untag") {
    if (!target || rest.length === 0) fail(`Usage: iconic ${command} <name> <tag>...`);
    (command === "tag" ? addTags : removeTags)(values.library, target, rest);
    console.log(`${command === "tag" ? "Tagged" : "Untagged"} ${target}: ${rest.join(", ")}`);
  } else if (command === "set") {
    if (!target || rest.length !== 1) fail("Usage: iconic set <name> <set>");
    assignSet(values.library, target, rest[0]);
    console.log(`Put ${target} in set ${rest[0]}`);
  } else if (command === "unset") {
    if (!target || rest.length > 0) fail("Usage: iconic unset <name>");
    assignSet(values.library, target, undefined);
    console.log(`Took ${target} out of its set`);
  } else if (command === "rename") {
    if (!target || rest.length !== 1) fail("Usage: iconic rename <name> <new-name>");
    const version = values["package-version"] ?? readPackageVersion(join(values.library, "packages/iconic/package.json"));
    if (version === null) fail("Cannot tell the Package version: pass --package-version, or run rename in a Library with packages/iconic/package.json");
    renameIcon(values.library, target, rest[0], version);
    console.log(`Renamed ${target} to ${rest[0]}; "${target}" is now an Alias`);
  } else if (command === "remove") {
    if (!target || rest.length > 0) fail("Usage: iconic remove <name>");
    removeIcon(values.library, target);
    console.log(`Removed ${target}`);
  } else if (command === "build") {
    if (!values.out) fail(`Usage: iconic build --out <dir> [--library <dir>] [--only ${TARGETS.join("|")}] [--package-version <x.y.z>]`);
    if (values.only !== undefined && !isTarget(values.only)) fail(`--only must be one of ${TARGETS.join(", ")}`);
    // the Package version is --package-version, else the one in the package.json that owns the output folder
    buildPackage(values.library, values.out, values.only, values["package-version"] ?? readPackageVersion(join(values.out, "..", "package.json")));
    console.log(`Built Package into ${values.out}`);
  } else {
    fail(`Unknown command: ${command ?? "(none)"}`);
  }
} catch (error) {
  fail((error as Error).message);
}
