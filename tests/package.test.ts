import { chmodSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createLibrary, installBuiltPackage } from "./helpers/library.ts";
import { ARROW_UP, HOME, wrap } from "./helpers/svg.ts";

test("a Consumer can import every Icon by name from the /svg subpath of the built Package", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up");
  lib.run("add", lib.source(HOME), "--name", "home");

  const pkg = installBuiltPackage(lib);
  expect(pkg.build.status).toBe(0);
  const r = pkg.run('import { arrowUp, home } from "@raphaelmdcoelho/iconic/svg"; console.log(JSON.stringify({ arrowUp, home }));');

  expect(r.stderr).toBe("");
  expect(JSON.parse(r.stdout)).toEqual({ arrowUp: lib.icon("arrow-up"), home: lib.icon("home") });
});

test("the /svg subpath exposes exactly the Icons in the Manifest", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", "home");
  lib.run("add", lib.source(ARROW_UP), "--name", "3d-arrow");

  const pkg = installBuiltPackage(lib);
  const r = pkg.run('import * as svg from "@raphaelmdcoelho/iconic/svg"; console.log(JSON.stringify(Object.keys(svg).sort()));');

  expect(JSON.parse(r.stdout)).toEqual(["home", "icon3dArrow"]);
});

test("a multicolor Icon keeps its literal colors in the built Package", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(wrap('<path d="M0 0h12v12H0z" fill="#00ff00"/><path d="M12 12h12v12H12z" fill="rgb(255,0,0)"/>')), "--name", "logo", "--multicolor");

  const r = installBuiltPackage(lib).run('import { logo } from "@raphaelmdcoelho/iconic/svg"; console.log(logo);');

  expect(r.stdout).toContain('fill="#00ff00"');
  expect(r.stdout).toContain('fill="rgb(255,0,0)"');
  expect(r.stdout).not.toContain("currentColor");
});

test("the build fails clearly when two Icon names would export the same identifier", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", "a-1");
  lib.run("add", lib.source(HOME), "--name", "a1");

  const { build } = installBuiltPackage(lib);

  expect(build.status).toBe(1);
  expect(build.stderr).toContain("a-1");
  expect(build.stderr).toContain("a1");
});

test("the build fails clearly when the Manifest lists an Icon whose SVG file is missing", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", "home");
  rmSync(join(lib.dir, "icons", "home.svg"));

  const { build } = installBuiltPackage(lib);

  expect(build.status).toBe(1);
  expect(build.stderr).toContain("home");
  expect(build.stderr).not.toContain("node:internal");
});

test("the Package is named and configured for GitHub Packages", () => {
  const pkg = JSON.parse(readFileSync(join(import.meta.dirname, "../packages/iconic/package.json"), "utf8"));

  expect(pkg.name).toBe("@raphaelmdcoelho/iconic");
  expect(pkg.publishConfig.registry).toBe("https://npm.pkg.github.com");
});

test.each([
  ["class", "iconClass"],
  ["default", "iconDefault"],
  ["delete", "iconDelete"],
])("an Icon named after the reserved word %s is exported as %s and does not break the subpath", (name, exported) => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", name);
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up");

  const r = installBuiltPackage(lib).run('import * as svg from "@raphaelmdcoelho/iconic/svg"; console.log(JSON.stringify(Object.keys(svg).sort()));');

  expect(r.stderr).toBe("");
  expect(JSON.parse(r.stdout)).toEqual(["arrowUp", exported].sort());
});

test.each(["x;evil()", "../../x", "Has Space", "UPPER"])("the build rejects the hand-edited Manifest name %j", (name) => {
  const lib = createLibrary({ icons: [{ name }] });
  const { build, run } = installBuiltPackage(lib);

  expect(build.status).toBe(1);
  expect(build.stderr).toContain(name);
  expect(build.stderr).toContain("kebab-case");
  expect(run('import "@raphaelmdcoelho/iconic/svg";').status).not.toBe(0);
});

test.each([
  ["is not valid JSON", "{ nope"],
  ['has no "icons" array', '{"things": []}'],
  ["has an icon without a name", '{"icons": [{"set": "x"}]}'],
])("the build reports an icons.json that %s in one line", (_label, content) => {
  const lib = createLibrary();
  writeFileSync(join(lib.dir, "icons.json"), content);
  const { build } = installBuiltPackage(lib);

  expect(build.status).toBe(1);
  expect(build.stderr).toContain("icons.json");
  expect(build.stderr).not.toContain("node:internal");
});

test("an empty Library builds a Package whose /svg subpath exports nothing, and building twice is harmless", () => {
  const lib = createLibrary();
  const pkg = installBuiltPackage(lib);
  const again = pkg.rebuild();

  expect(pkg.build.status).toBe(0);
  expect(again.status).toBe(0);
  expect(pkg.run('import * as svg from "@raphaelmdcoelho/iconic/svg"; console.log(JSON.stringify(Object.keys(svg)));').stdout.trim()).toBe("[]");
});

test("a build that cannot write leaves the previously built Package working", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", "home");
  const pkg = installBuiltPackage(lib);
  expect(pkg.build.status).toBe(0);

  chmodSync(pkg.distDir, 0o555);
  try {
    expect(pkg.rebuild().status).toBe(1);
  } finally {
    chmodSync(pkg.distDir, 0o755);
  }

  expect(pkg.run('import { home } from "@raphaelmdcoelho/iconic/svg"; console.log(typeof home);').stdout.trim()).toBe("string");
});

test("an Icon the /angular build rejects leaves the previously built Package untouched, /svg included", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", "home");
  const pkg = installBuiltPackage(lib);
  const show = () => pkg.run('import { home } from "@raphaelmdcoelho/iconic/svg"; console.log(home);').stdout;
  const before = show();

  // a hand-edited Icon whose root tag could act as an Angular event binding
  writeFileSync(join(lib.dir, "icons", "home.svg"), '<svg viewBox="0 0 24 24" (click)="x()"><path d="M0 0"/></svg>');
  const r = lib.tryRun("build", "--out", pkg.distDir);

  expect(r.status).toBe(1);
  expect(r.stderr).toContain("(click)");
  expect(show()).toBe(before);
});

test("the /svg subpath ships type declarations for exactly the exported Icons", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up");
  const pkg = installBuiltPackage(lib);

  expect(pkg.typecheck('import { arrowUp } from "@raphaelmdcoelho/iconic/svg";\nconst svg: string = arrowUp;\nexport { svg };\n').status).toBe(0);
  const wrong = pkg.typecheck('import { nope } from "@raphaelmdcoelho/iconic/svg";\nexport { nope };\n');
  expect(wrong.status).not.toBe(0);
  expect(wrong.output).toContain("nope");
});
