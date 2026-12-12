import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createLibrary, runCli } from "./helpers/library.ts";

test("the CLI lists the Icons recorded in a temporary Library's Manifest", () => {
  const lib = createLibrary({ icons: [{ name: "home" }, { name: "arrow-left" }] });
  expect(lib.run("list")).toBe("home\narrow-left\n");
});

test("a temporary Library can be seeded with Icon SVG files", () => {
  const lib = createLibrary({ icons: [{ name: "home" }] }, { home: '<svg viewBox="0 0 24 24"/>' });
  expect(existsSync(join(lib.dir, "icons", "home.svg"))).toBe(true);
});

test("the CLI reports a missing --library value instead of crashing", () => {
  const r = runCli("list", "--library");
  expect(r.status).toBe(1);
  expect(r.stderr).toContain("--library requires a directory");
});
