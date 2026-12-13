import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createLibrary, installBuiltPackage } from "./helpers/library.ts";
import { ARROW_UP, HOME, wrap } from "./helpers/svg.ts";

// A Consumer that renders the built Package's components to static HTML with react-dom/server.
const APP = `
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "@raphaelmdcoelho/iconic/react";

const warnings = [];
console.warn = (message) => warnings.push(message);
const html = (element) => renderToStaticMarkup(element);
html(createElement(icons.IconStar));
html(createElement(icons.IconStar));
html(createElement(icons.IconSparkle));
console.log("RESULT " + JSON.stringify({
  exports: Object.keys(icons).sort(),
  warnings,
  plain: html(createElement(icons.IconArrowUp)),
  full: html(createElement(icons.IconArrowUp, { size: 32, className: "big", title: "Up" })),
  home: html(createElement(icons.IconHome)),
  logo: html(createElement(icons.IconLogo)),
  styled: html(createElement(icons.IconStyled)),
  withAttrs: html(createElement(icons.IconLogo, { size: "2em" })),
}));
`;

let out: Record<string, any>;
let pkg: ReturnType<typeof installBuiltPackage>;

beforeAll(() => {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up");
  lib.run("add", lib.source(HOME), "--name", "home");
  lib.run("add", lib.source(wrap('<path d="M0 0h12v12H0z" fill="#00ff00" stroke-width="2"/>'), "logo.svg"), "--name", "logo", "--multicolor");
  lib.run("add", lib.source('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" style="fill-opacity:.5;stroke-linecap:round" data-set="x"><path d="M0 0h5v5H0z" fill="none" stroke="#000"/></svg>', "styled.svg"), "--name", "styled");
  lib.run("add", lib.source(HOME, "star.svg"), "--name", "star");
  lib.run("rename", "star", "sparkle");
  pkg = installBuiltPackage(lib, { only: "react", inRepo: true, version: "1.0.0" });
  if (pkg.build.status !== 0) throw new Error(`build failed: ${pkg.build.stderr}`);
  const r = pkg.run(APP);
  if (r.status !== 0) throw new Error(`render failed: ${r.stderr}`);
  out = JSON.parse(r.stdout.split("\n").find((line) => line.startsWith("RESULT "))!.slice("RESULT ".length));
}, 120_000);

afterAll(() => pkg?.cleanup());

test("each Icon is its own named component export of the /react subpath", () => {
  expect(out.exports).toEqual(["IconArrowUp", "IconHome", "IconLogo", "IconSparkle", "IconStar", "IconStyled"]);
  expect(out.home).toContain("<svg");
  expect(out.home).toContain("<path");
});

test("an Icon renders decorative by default at 24px with currentColor", () => {
  expect(out.plain).toContain('width="24"');
  expect(out.plain).toContain('height="24"');
  expect(out.plain).toContain('viewBox="0 0 24 24"');
  expect(out.plain).toContain('stroke="currentColor"');
  expect(out.plain).toContain('aria-hidden="true"');
  expect(out.plain).not.toContain("role=");
  expect(out.plain).not.toContain("<title");
});

test("size, className and title control the rendered Icon and make it accessible", () => {
  expect(out.full).toContain('width="32"');
  expect(out.full).toContain('height="32"');
  expect(out.full).toContain('class="big"');
  expect(out.full).toContain('role="img"');
  expect(out.full).toContain('aria-label="Up"');
  expect(out.full).toContain("<title>Up</title>");
  expect(out.full).not.toContain("aria-hidden");
});

test("a multicolor Icon keeps its own colors and string sizes are passed through", () => {
  expect(out.logo).toContain("#00ff00");
  expect(out.logo).not.toContain("currentColor");
  expect(out.withAttrs).toContain('width="2em"');
});

test("root style and data-* attributes of an Icon render as written", () => {
  expect(out.styled).toContain("fill-opacity:.5");
  expect(out.styled).toContain("stroke-linecap:round");
  expect(out.styled).toContain('data-set="x"');
});

test("the /react subpath ships type declarations for exactly the exported Icons", () => {
  const ok = pkg.typecheck(
    'import { IconArrowUp } from "@raphaelmdcoelho/iconic/react";\nexport const el = IconArrowUp({ size: 16, title: "x" });\n',
  );
  expect(ok.output).toBe("");
  const bad = pkg.typecheck('import { IconNope } from "@raphaelmdcoelho/iconic/react";\nexport { IconNope };\n');
  expect(bad.status).not.toBe(0);
  const wrongProp = pkg.typecheck('import { IconHome } from "@raphaelmdcoelho/iconic/react";\nexport const el = IconHome({ colour: "red" });\n');
  expect(wrongProp.status).not.toBe(0);
});

test("a renamed Icon's old name is still exported as a deprecated component", () => {
  expect(out.exports).toContain("IconStar");
  expect(readFileSync(join(pkg.distDir, "react/index.d.ts"), "utf8")).toMatch(/@deprecated[^\n]*IconSparkle[^\n]*\n[^\n]*IconStar/);
});

test("rendering a deprecated Alias warns once, naming the Icon to use instead; an Icon itself never warns", () => {
  expect(out.warnings).toHaveLength(1);
  expect(out.warnings[0]).toContain("IconStar");
  expect(out.warnings[0]).toContain("IconSparkle");
});
