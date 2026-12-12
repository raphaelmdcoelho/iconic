import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readManifest, writeManifest } from "./library.ts";

export interface AddOptions {
  name: string;
  set?: string;
  tags: string[];
}

export type AddResult = { ok: true } | { ok: false; errors: string[] };

export function addIcon(libraryDir: string, sourceFile: string, options: AddOptions): AddResult {
  const svg = readFileSync(sourceFile, "utf8");
  writeFileSync(join(libraryDir, "icons", `${options.name}.svg`), svg);
  const manifest = readManifest(libraryDir);
  manifest.icons.push({ name: options.name, ...(options.set && { set: options.set }), tags: options.tags });
  writeManifest(libraryDir, manifest);
  return { ok: true };
}
