import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Target } from "../../packages/cli/src/build.ts";

const CLI = join(import.meta.dirname, "../../packages/cli/src/index.ts");

export interface Manifest {
  icons: { name: string; set?: string; tags?: string[]; multicolor?: boolean; aliases?: { name: string; since: string }[] }[];
}

/** Runs the real CLI exactly as given, without touching the exit status. */
export function runCli(...args: string[]) {
  const r = spawnSync("node", [CLI, ...args], { encoding: "utf8" });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Creates a temporary Library (SVG files + Manifest) and runs the real CLI against it. */
export function createLibrary(manifest: Manifest = { icons: [] }, svgs: Record<string, string> = {}, packageVersion = "1.0.0") {
  const dir = mkdtempSync(join(tmpdir(), "iconic-"));
  mkdirSync(join(dir, "icons"));
  writeFileSync(join(dir, "icons.json"), JSON.stringify(manifest));
  for (const [name, svg] of Object.entries(svgs)) writeFileSync(join(dir, "icons", `${name}.svg`), svg);
  // like the real repo, the Library records the Package's version in packages/iconic/package.json
  mkdirSync(join(dir, "packages/iconic"), { recursive: true });
  writeFileSync(join(dir, "packages/iconic/package.json"), JSON.stringify({ version: packageVersion }));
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

const TSC = join(import.meta.dirname, "../../node_modules/typescript/bin/tsc");
const PACKAGE_JSON = join(import.meta.dirname, "../../packages/iconic/package.json");

/**
 * Builds the Package from a Library and lays it out as an installed dependency of a temporary
 * Consumer project, so `run` can import it by name exactly as a real Consumer would.
 */
export function installBuiltPackage(lib: { dir: string }, options: { only?: Target; inRepo?: boolean; version?: string } = {}) {
  // A Consumer inside the repo resolves @angular/* from the repo's node_modules, like an app with Angular installed.
  const parent = options.inRepo ? join(import.meta.dirname, "../../.tmp-consumers") : tmpdir();
  mkdirSync(parent, { recursive: true });
  const consumer = mkdtempSync(join(parent, "iconic-consumer-"));
  const installed = join(consumer, "node_modules/@raphaelmdcoelho/iconic");
  mkdirSync(installed, { recursive: true });
  const manifest = JSON.parse(readFileSync(PACKAGE_JSON, "utf8"));
  writeFileSync(join(installed, "package.json"), JSON.stringify({ ...manifest, version: options.version ?? manifest.version }));
  const distDir = join(installed, "dist");
  const rebuild = () => runCli("build", "--library", lib.dir, "--out", distDir, "--only", options.only ?? "svg");
  return {
    distDir,
    cleanup: () => rmSync(consumer, { recursive: true, force: true }),
    rebuild,
    build: rebuild(),
    /** Typechecks a TypeScript file inside the Consumer project, as a TypeScript Consumer would. */
    typecheck(source: string) {
      writeFileSync(join(consumer, "check.ts"), source);
      writeFileSync(
        join(consumer, "tsconfig.json"),
        JSON.stringify({ compilerOptions: { module: "NodeNext", moduleResolution: "NodeNext", strict: true, noEmit: true, skipLibCheck: false }, files: ["check.ts"] }),
      );
      const r = spawnSync("node", [TSC, "-p", consumer], { encoding: "utf8" });
      return { status: r.status, output: r.stdout + r.stderr };
    },
    /** Runs an ES module script inside the Consumer project. */
    run(script: string) {
      const r = spawnSync("node", ["--input-type=module", "-e", script], { cwd: consumer, encoding: "utf8" });
      return { status: r.status, stdout: r.stdout, stderr: r.stderr };
    },
  };
}
