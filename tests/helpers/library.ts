import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLI = join(import.meta.dirname, "../../packages/cli/src/index.ts");

export interface Manifest {
  icons: { name: string; set?: string; tags?: string[]; multicolor?: boolean }[];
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
  const sourceDir = mkdtempSync(join(tmpdir(), "iconic-source-"));
  return {
    dir,
    /** Writes a Source SVG outside the Library and returns its path. */
    source(svg: string, file = "source.svg"): string {
      const path = join(sourceDir, file);
      writeFileSync(path, svg);
      return path;
    },
    manifest: (): Manifest => JSON.parse(readFileSync(join(dir, "icons.json"), "utf8")),
    icon: (name: string): string => readFileSync(join(dir, "icons", `${name}.svg`), "utf8"),
    /** Runs the CLI against this Library and returns the result, whether it succeeded or not. */
    tryRun: (...args: string[]) => runCli(...args, "--library", dir),
    run(...args: string[]): string {
      const r = runCli(...args, "--library", dir);
      if (r.status !== 0) throw new Error(`iconic ${args.join(" ")} failed: ${r.stderr}`);
      return r.stdout;
    },
  };
}

const PACKAGE_JSON = join(import.meta.dirname, "../../packages/iconic/package.json");

/**
 * Builds the Package from a Library and lays it out as an installed dependency of a temporary
 * Consumer project, so `run` can import it by name exactly as a real Consumer would.
 */
export function buildPackage(lib: { dir: string }) {
  const consumer = mkdtempSync(join(tmpdir(), "iconic-consumer-"));
  const installed = join(consumer, "node_modules/@raphaelmdcoelho/iconic");
  mkdirSync(installed, { recursive: true });
  copyFileSync(PACKAGE_JSON, join(installed, "package.json"));
  return {
    build: runCli("build", "--library", lib.dir, "--out", join(installed, "dist")),
    /** Runs an ES module script inside the Consumer project. */
    run(script: string) {
      const r = spawnSync("node", ["--input-type=module", "-e", script], { cwd: consumer, encoding: "utf8" });
      return { status: r.status, stdout: r.stdout, stderr: r.stderr };
    },
  };
}
