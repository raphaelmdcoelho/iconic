import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readManifest } from "./library.ts";

/** "arrow-up" -> "arrowUp"; a leading digit gets an "icon" prefix so it stays a valid identifier. */
export function exportName(iconName: string): string {
  const camel = iconName.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
  return /^\d/.test(camel) ? `icon${camel[0]}${camel.slice(1)}` : camel;
}

/** Builds the Package's files (currently the /svg subpath) from a Library into outDir. */
export function buildPackage(libraryDir: string, outDir: string): void {
  const taken = new Map<string, string>();
  const icons = readManifest(libraryDir).icons.map(({ name }) => {
    const identifier = exportName(name);
    const clash = taken.get(identifier);
    if (clash) throw new Error(`Icons "${clash}" and "${name}" would both export "${identifier}"`);
    taken.set(identifier, name);
    let svg: string;
    try {
      svg = readFileSync(join(libraryDir, "icons", `${name}.svg`), "utf8");
    } catch {
      throw new Error(`Icon "${name}" is in the Manifest but icons/${name}.svg is missing`);
    }
    return { identifier, svg };
  });

  const svgDir = join(outDir, "svg");
  rmSync(svgDir, { recursive: true, force: true });
  mkdirSync(svgDir, { recursive: true });
  writeFileSync(
    join(svgDir, "index.js"),
    icons.map(({ identifier, svg }) => `export const ${identifier} = ${JSON.stringify(svg)};\n`).join("") || "export {};\n",
  );
  writeFileSync(
    join(svgDir, "index.d.ts"),
    icons.map(({ identifier }) => `export declare const ${identifier}: string;\n`).join("") || "export {};\n",
  );
}
