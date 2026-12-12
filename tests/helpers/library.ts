import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLI = join(import.meta.dirname, "../../packages/cli/src/index.ts");

export interface Manifest {
  icons: { name: string }[];
}

/** Creates a temporary Library (SVG files + Manifest) and runs the real CLI against it. */
export function createLibrary(manifest: Manifest = { icons: [] }) {
  const dir = mkdtempSync(join(tmpdir(), "iconic-"));
  mkdirSync(join(dir, "icons"));
  writeFileSync(join(dir, "icons.json"), JSON.stringify(manifest));
  return {
    dir,
    run(...args: string[]): string {
      return execFileSync("node", [CLI, ...args, "--library", dir], { encoding: "utf8" });
    },
  };
}
