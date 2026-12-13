import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface Alias {
  name: string;
  /** The Package version current when the Icon was renamed; decides when the Alias expires. */
  since: string;
}

export interface ManifestEntry {
  name: string;
  set?: string;
  tags: string[];
  multicolor?: boolean;
  /** Former names, kept so Consumers using them keep working for a while. */
  aliases?: Alias[];
}

export interface Manifest {
  icons: ManifestEntry[];
}

/** Lowercase letters and digits in hyphen-separated words; the only shape an Icon name may have. */
export const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The message for a name that cannot be used because another Icon already holds it as an Alias, or null. */
export function aliasClash(manifest: Manifest, name: string, except?: ManifestEntry): string | null {
  const holder = manifest.icons.find((icon) => icon !== except && icon.aliases?.some((alias) => alias.name === name));
  return holder ? `"${name}" is an Alias of "${holder.name}"` : null;
}

/** Why `name` cannot be given to an Icon (a new one, or `renaming` to it), or null when it is free. */
export function nameProblem(manifest: Manifest, name: string, renaming?: ManifestEntry): string | null {
  if (!KEBAB_CASE.test(name)) return `name "${name}" must be kebab-case (lowercase letters, digits, single hyphens)`;
  if (manifest.icons.some((icon) => icon.name === name)) return `an Icon named "${name}" already exists`;
  return aliasClash(manifest, name, renaming);
}

const VERSION_LIKE = /^\d+\.\d+\.\d+/;

export function readManifest(libraryDir: string): Manifest {
  let data: Manifest;
  try {
    data = JSON.parse(readFileSync(join(libraryDir, "icons.json"), "utf8"));
  } catch (error) {
    throw new Error(`icons.json cannot be read: ${(error as Error).message}`);
  }
  if (!Array.isArray(data?.icons) || data.icons.some((icon) => typeof icon?.name !== "string")) {
    throw new Error('icons.json must look like {"icons": [{"name": "..."}]}');
  }
  for (const icon of data.icons) {
    const valid = (icon.aliases ?? []).every((alias) => typeof alias?.name === "string" && typeof alias.since === "string" && VERSION_LIKE.test(alias.since));
    if (!valid) throw new Error(`icons.json: "${icon.name}" has an invalid alias; aliases look like {"name": "old-name", "since": "1.2.3"}`);
  }
  return data;
}

export function writeManifest(libraryDir: string, manifest: Manifest): void {
  writeFileSync(join(libraryDir, "icons.json"), JSON.stringify(manifest, null, 2) + "\n");
}

export function listIcons(libraryDir: string): string[] {
  return readManifest(libraryDir).icons.map((icon) => icon.name);
}
