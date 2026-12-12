import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLI = join(import.meta.dirname, "../../packages/cli/src/index.ts");

export interface Manifest {
  icons: { name: string }[];
}

/** Runs the real CLI exactly as given, without touching the exit status. */
export function runCli(...args: string[]) {
  const r = spawnSync("node", [CLI, ...args], { encoding: "utf8" });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Creates a temporary Library (SVG files + Manifest) and runs the real CLI against it. */
export function createLibrary(manifest: Manifest = { icons: [] }, svgs: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "iconic-"));
  mkdirSync(join(dir, "icons"));
  writeFileSync(join(dir, "icons.json"), JSON.stringify(manifest));
  for (const [name, svg] of Object.entries(svgs)) writeFileSync(join(dir, "icons", `${name}.svg`), svg);
  return {
    dir,
    run(...args: string[]): string {
      const r = runCli(...args, "--library", dir);
      if (r.status !== 0) throw new Error(`iconic ${args.join(" ")} failed: ${r.stderr}`);
      return r.stdout;
    },
  };
}
