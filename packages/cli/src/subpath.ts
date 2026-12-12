import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Writes a subpath's files to staging and swaps them in last, so a failed build never leaves a half-written subpath. */
export function writeSubpath(outDir: string, subpath: string, files: Record<string, string>): void {
  // shortcut: rm then rename is not one atomic step; fine for a single-owner build, use a symlink swap if that ever matters.
  const target = join(outDir, subpath);
  const staging = join(outDir, `.${subpath}-staging`);
  try {
    rmSync(staging, { recursive: true, force: true });
    mkdirSync(staging, { recursive: true });
    for (const [file, content] of Object.entries(files)) writeFileSync(join(staging, file), content);
    rmSync(target, { recursive: true, force: true });
    renameSync(staging, target);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
