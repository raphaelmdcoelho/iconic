import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface ManifestEntry {
  name: string;
  set?: string;
  tags: string[];
  multicolor?: boolean;
}

export interface Manifest {
  icons: ManifestEntry[];
}

export function readManifest(libraryDir: string): Manifest {
  return JSON.parse(readFileSync(join(libraryDir, "icons.json"), "utf8"));
}

export function writeManifest(libraryDir: string, manifest: Manifest): void {
  writeFileSync(join(libraryDir, "icons.json"), JSON.stringify(manifest, null, 2) + "\n");
}

export function listIcons(libraryDir: string): string[] {
  return readManifest(libraryDir).icons.map((icon) => icon.name);
}
