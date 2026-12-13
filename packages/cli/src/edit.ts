import { renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { KEBAB_CASE, type Manifest, type ManifestEntry, readManifest, writeManifest } from "./library.ts";

/** The message for a name that cannot be used because another Icon already holds it as an Alias, or null. */
export function aliasClash(manifest: Manifest, name: string): string | null {
  const holder = manifest.icons.find((icon) => icon.aliases?.includes(name));
  return holder ? `"${name}" is an Alias of "${holder.name}"` : null;
}

function findIcon(manifest: Manifest, name: string): ManifestEntry {
  const icon = manifest.icons.find((candidate) => candidate.name === name);
  if (icon) return icon;
  throw new Error(aliasClash(manifest, name) ?? `no Icon named "${name}"`);
}

/** Reads the Manifest, lets `change` edit one Icon's entry, and writes the Manifest back. */
function editEntry(libraryDir: string, name: string, change: (icon: ManifestEntry) => void): void {
  const manifest = readManifest(libraryDir);
  change(findIcon(manifest, name));
  writeManifest(libraryDir, manifest);
}

export const addTags = (libraryDir: string, name: string, tags: string[]) =>
  editEntry(libraryDir, name, (icon) => void (icon.tags = [...new Set([...icon.tags, ...tags])]));

export function removeTags(libraryDir: string, name: string, tags: string[]): void {
  editEntry(libraryDir, name, (icon) => {
    const missing = tags.find((tag) => !icon.tags.includes(tag));
    if (missing !== undefined) throw new Error(`"${name}" does not have the tag "${missing}"`);
    icon.tags = icon.tags.filter((tag) => !tags.includes(tag));
  });
}

export function setSet(libraryDir: string, name: string, set: string | undefined): void {
  editEntry(libraryDir, name, (icon) => {
    if (set === undefined) delete icon.set;
    else icon.set = set;
  });
}

/** Renames an Icon and keeps its old name as an Alias, so Consumers on the old name keep working for now. */
export function renameIcon(libraryDir: string, name: string, newName: string): void {
  const manifest = readManifest(libraryDir);
  const icon = findIcon(manifest, name);
  if (!KEBAB_CASE.test(newName)) throw new Error(`name "${newName}" must be kebab-case (lowercase letters, digits, single hyphens)`);
  if (newName === name) throw new Error(`"${name}" already has that name`);
  if (manifest.icons.some((other) => other.name === newName)) throw new Error(`an Icon named "${newName}" already exists`);
  const holder = manifest.icons.find((other) => other !== icon && other.aliases?.includes(newName));
  if (holder) throw new Error(aliasClash(manifest, newName)!);

  icon.name = newName;
  // taking back one of its own old names is not an Alias of itself
  icon.aliases = [...(icon.aliases ?? []).filter((alias) => alias !== newName), name];
  const from = join(libraryDir, "icons", `${name}.svg`);
  const to = join(libraryDir, "icons", `${newName}.svg`);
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
