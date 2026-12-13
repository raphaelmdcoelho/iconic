import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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

// A renamed Icon's old name keeps working, with a deprecation notice, until the first minor release after the rename ships.
function libraryWithRenamedIcon(renamedAt: string) {
  const lib = createLibrary({ icons: [] }, {}, renamedAt);
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up");
  lib.run("rename", "arrow-up", "arrow-top");
  return lib;
}

test("the /svg subpath exports an Alias next to its Icon and marks it deprecated", () => {
  const pkg = installBuiltPackage(libraryWithRenamedIcon("1.4.2"), { version: "2.0.0" });
  expect(pkg.build.status).toBe(0);

  const r = pkg.run('import { arrowUp, arrowTop } from "@raphaelmdcoelho/iconic/svg"; console.log(arrowUp === arrowTop);');
  expect(r.stdout.trim()).toBe("true");
  expect(readFileSync(join(pkg.distDir, "svg/index.d.ts"), "utf8")).toMatch(/@deprecated[^\n]*arrowTop[^\n]*\n[^\n]*arrowUp/);
});

test.each([
  ["1.9.0", true], // not yet released with the rename
  ["2.0.0", true],
  ["2.0.9", true],
  ["2.1.0-rc.1", true], // a release candidate of the minor that drops it is not that release yet
  ["2.1.0", false],
  ["3.0.0", false],
])("a build of Package version %s includes an Alias made at 1.4.2: %s", (version, included) => {
  const pkg = installBuiltPackage(libraryWithRenamedIcon("1.4.2"), { version });
  const names = pkg.run('import * as svg from "@raphaelmdcoelho/iconic/svg"; console.log(JSON.stringify(Object.keys(svg).sort()));').stdout.trim();

  expect(JSON.parse(names)).toEqual(included ? ["arrowTop", "arrowUp"] : ["arrowTop"]);
});

test("an Alias whose export name collides with another Icon fails the build clearly", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", "a-1");
  lib.run("rename", "a-1", "b");
  lib.run("add", lib.source(HOME), "--name", "a1");

  const { build } = installBuiltPackage(lib, { version: "1.0.0" });

  expect(build.status).toBe(1);
  expect(build.stderr).toContain("a-1");
  expect(build.stderr).toContain("a1");
});

test("an expired Alias still reserves its export name, so a build does not depend on the Package version", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(HOME), "--name", "a-1");
  lib.run("rename", "a-1", "b");
  lib.run("add", lib.source(HOME), "--name", "a1");

  const { build } = installBuiltPackage(lib, { version: "9.0.0" });

  expect(build.status).toBe(1);
  expect(build.stderr).toContain("a-1");
});

test("a build with Aliases but no way to tell the Package version fails instead of keeping them forever", () => {
  const lib = libraryWithRenamedIcon("1.0.0");
  const out = join(mkdtempSync(join(tmpdir(), "iconic-out-")), "dist");

  const without = lib.tryRun("build", "--out", out, "--only", "svg");
  const given = lib.tryRun("build", "--out", out, "--only", "svg", "--package-version", "2.1.0");

  expect(without.status).toBe(1);
  expect(without.stderr).toContain("--package-version");
  expect(given.status).toBe(0);
  expect(readFileSync(join(out, "svg/index.js"), "utf8")).not.toContain("arrowUp");
});

test("a Manifest with an Alias in the wrong shape is rejected with a clear message", () => {
  const lib = createLibrary({ icons: [{ name: "home", tags: [], aliases: ["old-home"] as never }] }, { home: HOME });

  const r = lib.tryRun("list");

  expect(r.status).toBe(1);
  expect(r.stderr).toContain('"home" has an invalid alias');
});
