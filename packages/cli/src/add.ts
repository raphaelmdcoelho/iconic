import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readManifest, writeManifest } from "./library.ts";
import { normalizeSvg, validateSvg } from "./svg.ts";

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface AddOptions {
  name: string;
  set?: string;
  tags: string[];
  multicolor?: boolean;
}

export type AddResult = { ok: true } | { ok: false; errors: string[] };

export function addIcon(libraryDir: string, sourceFile: string, options: AddOptions): AddResult {
  let svg: string;
  try {
    svg = readFileSync(sourceFile, "utf8");
  } catch {
    return { ok: false, errors: [`cannot read Source SVG "${sourceFile}"`] };
  }
  const manifest = readManifest(libraryDir);
  const errors = validateSvg(svg);
  if (!KEBAB_CASE.test(options.name)) errors.unshift(`name "${options.name}" must be kebab-case (lowercase letters, digits, single hyphens)`);
  else if (manifest.icons.some((icon) => icon.name === options.name)) errors.unshift(`an Icon named "${options.name}" already exists`);
  if (errors.length > 0) return { ok: false, errors };
  const iconFile = join(libraryDir, "icons", `${options.name}.svg`);
  writeFileSync(iconFile, normalizeSvg(svg, { keepColors: options.multicolor }));
  manifest.icons.push({ name: options.name, ...(options.set && { set: options.set }), tags: [...new Set(options.tags)], ...(options.multicolor && { multicolor: true }) });
  try {
    writeManifest(libraryDir, manifest);
  } catch (error) {
    rmSync(iconFile, { force: true }); // no orphan Icon file without a Manifest entry
    throw error;
  }
  return { ok: true };
}
