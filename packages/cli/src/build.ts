import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildAngular, type LibraryIcon } from "./angular.ts";
import { KEBAB_CASE, readManifest } from "./library.ts";

// Names that cannot be a module-scope binding; an Icon with one of these names gets the "icon" prefix.
const RESERVED = new Set(
  ("arguments await break case catch class const continue debugger default delete do else enum eval export extends " +
    "false finally for function if implements import in instanceof interface let new null package private protected " +
    "public return static super switch this throw true try typeof var void while with yield").split(" "),
);

/** "arrow-up" -> "arrowUp"; a leading digit or a reserved word gets an "icon" prefix ("class" -> "iconClass"). */
export function exportName(iconName: string): string {
  const camel = iconName.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
  return /^\d/.test(camel) || RESERVED.has(camel) ? `icon${camel[0].toUpperCase()}${camel.slice(1)}` : camel;
}

export const TARGETS = ["svg", "angular"] as const;
export type Target = (typeof TARGETS)[number];
export const isTarget = (value: string): value is Target => (TARGETS as readonly string[]).includes(value);

/** Builds the Package's subpaths from a Library into outDir; `only` limits the build to one subpath. */
export function buildPackage(libraryDir: string, outDir: string, only?: Target): void {
  const taken = new Map<string, string>();
  const icons = readManifest(libraryDir).icons.map(({ name }) => {
    // The Manifest is hand-editable, so its names are re-checked before they reach a path or generated code.
    if (!KEBAB_CASE.test(name)) throw new Error(`Manifest name ${JSON.stringify(name)} must be kebab-case`);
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
    return { name, identifier, svg };
  });
  // Angular first: it is the build that can fail on Icon content, and a failure must not leave /svg rewritten.
  if (only !== "svg") buildAngular(icons, outDir);
  if (only !== "angular") buildSvg(icons, outDir);
}

function buildSvg(icons: (LibraryIcon & { identifier: string })[], outDir: string): void {
  const emit = (line: (icon: (typeof icons)[number]) => string) => icons.map(line).join("") || "export {};\n";

  // Stage the new output and swap it in last, so a failed build never leaves a half-written subpath.
  // shortcut: rm then rename is not one atomic step; fine for a single-owner build, use a symlink swap if that ever matters.
  const svgDir = join(outDir, "svg");
  const staging = join(outDir, ".svg-staging");
  try {
    rmSync(staging, { recursive: true, force: true });
    mkdirSync(staging, { recursive: true });
    writeFileSync(join(staging, "index.js"), emit(({ identifier, svg }) => `export const ${identifier} = ${JSON.stringify(svg)};\n`));
    writeFileSync(join(staging, "index.d.ts"), emit(({ identifier }) => `export declare const ${identifier}: string;\n`));
    rmSync(svgDir, { recursive: true, force: true });
    renameSync(staging, svgDir);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
