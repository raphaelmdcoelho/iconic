// Builds the Preview: the Library is read once, rendered to static HTML and embedded for the client to hydrate.
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { build, createServer } from "vite";
// shortcut: reaches into the CLI's source for the Manifest reader; give the CLI an exported entry if a third consumer appears.
import { readManifest } from "../../packages/cli/src/library.ts";
import type { PreviewIcon } from "./src/app.tsx";

const root = import.meta.dirname;

function readLibrary(libraryDir: string): PreviewIcon[] {
  return readManifest(libraryDir).icons.map((icon) => {
    const file = join(libraryDir, "icons", `${icon.name}.svg`);
    if (!existsSync(file)) throw new Error(`Icon "${icon.name}" is in the Manifest but icons/${icon.name}.svg is missing`);
    return {
      name: icon.name,
      ...(icon.set && { set: icon.set }),
      tags: icon.tags ?? [],
      aliases: (icon.aliases ?? []).map((alias) => alias.name),
      ...(icon.multicolor && { multicolor: true }),
      svg: readFileSync(file, "utf8"),
    };
  });
}

try {
  const { values } = parseArgs({ options: { library: { type: "string", default: process.cwd() }, out: { type: "string" } } });
  if (!values.out) throw new Error("Usage: node build.ts --out <dir> [--library <dir>]");
  const icons = readLibrary(values.library);
  const out = resolve(values.out);
  // the output folder is emptied first, so it must not be the Library or anything that holds it
  const toLibrary = relative(out, resolve(values.library));
  if (!toLibrary.startsWith("..") && !toLibrary.startsWith("/")) throw new Error(`refusing to build into ${out}: it is, or contains, the Library`);

  // Built beside the target and swapped in last, so a failed build never leaves a half-written site.
  const staging = mkdtempSync(`${out}-building-`);
  try {
    await build({ root, base: "./", logLevel: "warn", build: { outDir: staging, emptyOutDir: true } });

    const server = await createServer({ root, appType: "custom", logLevel: "silent", server: { middlewareMode: true } });
    let markup: string;
    try {
      const { App } = await server.ssrLoadModule("/src/app.tsx");
      markup = renderToString(createElement(App, { icons }));
    } finally {
      await server.close();
    }

    // "<" is escaped so no SVG text can end the data script early
    const data = JSON.stringify(icons).replace(/</g, "\\u003c");
    const page = join(staging, "index.html");
    // one pass over the template, so text inside the injected markup is never mistaken for a placeholder;
    // replacer functions, because the markup may contain "$&" and friends
    writeFileSync(page, readFileSync(page, "utf8").replace(/<!--(app|library)-->/g, (_, slot: string) => (slot === "app" ? markup : data)));
    rmSync(out, { recursive: true, force: true });
    renameSync(staging, out);
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    throw error;
  }
  console.log(`Built Preview of ${icons.length} icons into ${out}`);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
