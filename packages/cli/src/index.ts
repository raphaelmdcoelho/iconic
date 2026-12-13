import { parseArgs } from "node:util";
import { addIcon } from "./add.ts";
import { addTags, removeIcon, removeTags, renameIcon, setSet } from "./edit.ts";
import { buildPackage, isTarget, TARGETS } from "./build.ts";
import { listIcons } from "./library.ts";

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
      tag: { type: "string", multiple: true },
    },
  });
} catch (error) {
  fail((error as Error).message);
}

const { values, positionals } = parsed;
const [command, file, ...rest] = positionals;

try {
  if (command === "list") {
    for (const name of listIcons(values.library)) console.log(name);
  } else if (command === "add") {
    if (!file || !values.name) fail("Usage: iconic add <file.svg> --name <name> [--set <set>] [--tag <tag>]... [--multicolor]");
    const result = addIcon(values.library, file, { name: values.name, set: values.set, tags: values.tag ?? [], multicolor: values.multicolor });
    if (!result.ok) fail(result.errors.join("\n"));
    console.log(`Added ${values.name}`);
  } else if (command === "tag" || command === "untag") {
    if (!file || rest.length === 0) fail(`Usage: iconic ${command} <name> <tag>...`);
    (command === "tag" ? addTags : removeTags)(values.library, file, rest);
  } else if (command === "set") {
    if (!file || rest.length !== 1) fail("Usage: iconic set <name> <set>");
    setSet(values.library, file, rest[0]);
  } else if (command === "unset") {
    if (!file || rest.length > 0) fail("Usage: iconic unset <name>");
    setSet(values.library, file, undefined);
  } else if (command === "rename") {
    if (!file || rest.length !== 1) fail("Usage: iconic rename <name> <new-name>");
    renameIcon(values.library, file, rest[0]);
    console.log(`Renamed ${file} to ${rest[0]}; "${file}" is now an Alias`);
  } else if (command === "remove") {
    if (!file || rest.length > 0) fail("Usage: iconic remove <name>");
    removeIcon(values.library, file);
    console.log(`Removed ${file}`);
  } else if (command === "build") {
    if (!values.out) fail(`Usage: iconic build --out <dir> [--library <dir>] [--only ${TARGETS.join("|")}]`);
    if (values.only !== undefined && !isTarget(values.only)) fail(`--only must be one of ${TARGETS.join(", ")}`);
    buildPackage(values.library, values.out, values.only);
    console.log(`Built Package into ${values.out}`);
  } else {
    fail(`Unknown command: ${command ?? "(none)"}`);
  }
} catch (error) {
  fail((error as Error).message);
}
