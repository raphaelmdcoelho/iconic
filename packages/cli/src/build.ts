import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildAngular } from "./angular.ts";
import { deprecation, type LibraryIcon } from "./icon-svg.ts";
import { buildReact } from "./react.ts";
import { writeSubpath } from "./subpath.ts";
import { liveAliases } from "./version.ts";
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

export const TARGETS = ["svg", "angular", "react"] as const;
export type Target = (typeof TARGETS)[number];
export const isTarget = (value: string): value is Target => (TARGETS as readonly string[]).includes(value);

/**
 * Builds the Package's subpaths from a Library into outDir; `only` limits the build to one subpath.
 * Aliases still inside their minor cycle at `packageVersion` are built as deprecated copies of their Icon.
 */
export function buildPackage(libraryDir: string, outDir: string, only?: Target, packageVersion?: string | null): void {
  const manifest = readManifest(libraryDir);
  if (!packageVersion && manifest.icons.some((icon) => icon.aliases?.length)) {
    throw new Error("Cannot tell the Package version, which decides which Aliases are still live: pass --package-version, or build into a folder beside the Package's package.json");
  }
  const taken = new Map<string, string>();
  const claimExport = (name: string) => {
    // The Manifest is hand-editable, so names are re-checked before they reach a path or generated code.
    if (!KEBAB_CASE.test(name)) throw new Error(`Manifest name ${JSON.stringify(name)} must be kebab-case`);
    const identifier = exportName(name);
    const clash = taken.get(identifier);
    if (clash) throw new Error(`Icons "${clash}" and "${name}" would both export "${identifier}"`);
    taken.set(identifier, name);
    return identifier;
  };
  // Every Icon name, then every Alias name (live or not, so a build never depends on the version), must export something unique.
  const identifiers = manifest.icons.map(({ name }) => claimExport(name));
  manifest.icons.forEach((icon) => icon.aliases?.forEach((alias) => claimExport(alias.name)));
  const icons = manifest.icons.flatMap((icon, i) => {
    let svg: string;
    try {
      svg = readFileSync(join(libraryDir, "icons", `${icon.name}.svg`), "utf8");
    } catch {
      throw new Error(`Icon "${icon.name}" is in the Manifest but icons/${icon.name}.svg is missing`);
    }
    return [
      { name: icon.name, identifier: identifiers[i], svg },
      ...liveAliases(icon, packageVersion ?? "0.0.0").map((alias) => ({ name: alias.name, identifier: exportName(alias.name), svg, deprecatedFor: icon.name })),
    ];
  });
  // Angular first: it is the build that can fail on Icon content, and a failure must not leave /svg rewritten.
  if (only === undefined || only === "angular") buildAngular(icons, outDir);
  if (only === undefined || only === "react") buildReact(icons, outDir);
  if (only === undefined || only === "svg") buildSvg(icons, outDir);
}

function buildSvg(icons: (LibraryIcon & { identifier: string })[], outDir: string): void {
  const emit = (line: (icon: (typeof icons)[number]) => string) => icons.map(line).join("") || "export {};\n";
  writeSubpath(outDir, "svg", {
    "index.js": emit(({ identifier, svg }) => `export const ${identifier} = ${JSON.stringify(svg)};\n`),
    "index.d.ts": emit(({ identifier, deprecatedFor }) => `${deprecation(deprecatedFor, exportName)}export declare const ${identifier}: string;\n`),
  });
}
