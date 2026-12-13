import { existsSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseVersion } from "./version.ts";
import { aliasClash, type Manifest, type ManifestEntry, nameProblem, readManifest, writeManifest } from "./library.ts";

function findIcon(manifest: Manifest, name: string): ManifestEntry {
  const icon = manifest.icons.find((candidate) => candidate.name === name);
  if (icon) return icon;
  throw new Error(aliasClash(manifest, name) ?? `no Icon named "${name}"`);
}

/** Tags and Sets are free-form, but a blank one is never meant. */
function notBlank(value: string, what: string): string {
  if (value.trim() === "") throw new Error(`${what} must not be blank`);
  return value;
}

/** Reads the Manifest, lets `change` edit one Icon's entry, and writes the Manifest back. */
function editEntry(libraryDir: string, name: string, change: (icon: ManifestEntry) => void): void {
  const manifest = readManifest(libraryDir);
  change(findIcon(manifest, name));
  writeManifest(libraryDir, manifest);
}

export function addTags(libraryDir: string, name: string, tags: string[]): void {
  tags.forEach((tag) => notBlank(tag, "a tag"));
  editEntry(libraryDir, name, (icon) => {
    icon.tags = [...new Set([...(icon.tags ?? []), ...tags])];
  });
}

export function removeTags(libraryDir: string, name: string, tags: string[]): void {
  editEntry(libraryDir, name, (icon) => {
    const current = icon.tags ?? [];
    const missing = tags.find((tag) => !current.includes(tag));
    if (missing !== undefined) throw new Error(`"${name}" does not have the tag "${missing}"`);
    icon.tags = current.filter((tag) => !tags.includes(tag));
  });
}

/** Puts an Icon in a Set, or takes it out of its Set when `set` is undefined. */
export function assignSet(libraryDir: string, name: string, set: string | undefined): void {
  if (set !== undefined) notBlank(set, "a set");
  editEntry(libraryDir, name, (icon) => {
    if (set === undefined) delete icon.set;
    else icon.set = set;
  });
}

/** Renames an Icon and keeps its old name as an Alias, so Consumers on the old name keep working for now. */
export function renameIcon(libraryDir: string, name: string, newName: string, packageVersion: string): void {
  parseVersion(packageVersion);
  const manifest = readManifest(libraryDir);
  const icon = findIcon(manifest, name);
  if (newName === name) throw new Error(`"${name}" already has that name`);
  const problem = nameProblem(manifest, newName, icon);
  if (problem) throw new Error(problem);
  const from = join(libraryDir, "icons", `${name}.svg`);
  const to = join(libraryDir, "icons", `${newName}.svg`);
  if (!existsSync(from)) throw new Error(`Icon "${name}" is in the Manifest but icons/${name}.svg is missing`);
  if (existsSync(to)) throw new Error(`icons/${newName}.svg already exists and is not in the Manifest`);

  icon.name = newName;
  // taking back one of its own old names is not an Alias of itself
  icon.aliases = [...(icon.aliases ?? []).filter((alias) => alias.name !== newName), { name, since: packageVersion }];
  renameSync(from, to);
  try {
    writeManifest(libraryDir, manifest);
  } catch (error) {
    renameSync(to, from); // the Icon keeps the name the Manifest still has
    throw error;
  }
}

/** Removes an Icon, its file and its Aliases. */
export function removeIcon(libraryDir: string, name: string): void {
  const manifest = readManifest(libraryDir);
  const icon = findIcon(manifest, name);
  manifest.icons = manifest.icons.filter((other) => other !== icon);
  writeManifest(libraryDir, manifest); // Manifest first: a failure leaves the Icon fully intact
  rmSync(join(libraryDir, "icons", `${name}.svg`), { force: true });
}
