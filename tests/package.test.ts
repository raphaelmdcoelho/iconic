import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { buildPackage, createLibrary } from "./helpers/library.ts";
import { ARROW_UP, HOME, wrap } from "./helpers/svg.ts";

test("a Consumer can import every Icon by name from the /svg subpath of the built Package", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up");
  lib.run("add", lib.source(HOME), "--name", "home");

  const pkg = buildPackage(lib);
  expect(pkg.build.status).toBe(0);
  const r = pkg.run('import { arrowUp, home } from "@raphaelmdcoelho/iconic/svg"; console.log(JSON.stringify({ arrowUp, home }));');

  expect(r.stderr).toBe("");
  expect(JSON.parse(r.stdout)).toEqual({ arrowUp: lib.icon("arrow-up"), home: lib.icon("home") });
});

test("the /svg subpath exposes exactly the Icons in the Manifest", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", "home");
  lib.run("add", lib.source(ARROW_UP), "--name", "3d-arrow");

  const pkg = buildPackage(lib);
  const r = pkg.run('import * as svg from "@raphaelmdcoelho/iconic/svg"; console.log(JSON.stringify(Object.keys(svg).sort()));');

  expect(JSON.parse(r.stdout)).toEqual(["home", "icon3dArrow"]);
});

test("a multicolor Icon keeps its literal colors in the built Package", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(wrap('<path d="M0 0h12v12H0z" fill="#00ff00"/><path d="M12 12h12v12H12z" fill="rgb(255,0,0)"/>')), "--name", "logo", "--multicolor");

  const r = buildPackage(lib).run('import { logo } from "@raphaelmdcoelho/iconic/svg"; console.log(logo);');

  expect(r.stdout).toContain('fill="#00ff00"');
  expect(r.stdout).toContain('fill="rgb(255,0,0)"');
  expect(r.stdout).not.toContain("currentColor");
});

test("the build fails clearly when two Icon names would export the same identifier", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", "a-1");
  lib.run("add", lib.source(HOME), "--name", "a1");

  const { build } = buildPackage(lib);

  expect(build.status).toBe(1);
  expect(build.stderr).toContain("a-1");
  expect(build.stderr).toContain("a1");
});

test("the build fails clearly when the Manifest lists an Icon whose SVG file is missing", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", "home");
  rmSync(join(lib.dir, "icons", "home.svg"));

  const { build } = buildPackage(lib);

  expect(build.status).toBe(1);
  expect(build.stderr).toContain("home");
  expect(build.stderr).not.toContain("node:internal");
});

test("the Package is named and configured for GitHub Packages", () => {
  const pkg = JSON.parse(readFileSync(join(import.meta.dirname, "../packages/iconic/package.json"), "utf8"));

  expect(pkg.name).toBe("@raphaelmdcoelho/iconic");
  expect(pkg.publishConfig.registry).toBe("https://npm.pkg.github.com");
});
