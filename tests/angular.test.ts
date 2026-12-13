import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createLibrary, installBuiltPackage } from "./helpers/library.ts";
import { ARROW_UP, HOME } from "./helpers/svg.ts";

// A minimal Angular app: bootstraps a root component that uses the built Package's components and renders it to HTML.
const APP = `
import "@angular/compiler";
import { Component } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { renderApplication } from "@angular/platform-server";
import * as icons from "@raphaelmdcoelho/iconic/angular";

const App = Component({
  selector: "app-root",
  standalone: true,
  imports: [icons.IconArrowUp, icons.IconHome, icons.IconTricky, icons.IconRaw, icons.IconStar],
  template: '<iconic-arrow-up id="plain"></iconic-arrow-up>' +
    '<iconic-arrow-up id="full" [size]="32" className="big" title="Up"></iconic-arrow-up>' +
    '<iconic-home id="home"></iconic-home>' +
    '<iconic-tricky id="tricky"></iconic-tricky>' +
    '<iconic-raw id="raw"></iconic-raw>' +
    '<iconic-star id="old"></iconic-star>',
})(class App {});

const html = await renderApplication((context) => bootstrapApplication(App, {}, context), { document: "<app-root></app-root>" });
console.log("RESULT " + JSON.stringify({ exports: Object.keys(icons).sort(), html }));
`;

// Content that Angular's template syntax would misread: interpolation, block syntax, a <style> block, root attributes the component owns.
const TRICKY = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="own" role="presentation" aria-label="own">' +
  "<style>.a{fill:#00ff00}@media print{.a{fill:#0000ff}}</style>" +
  '<rect class="a" width="10" height="10"/><text x="1" y="20">{{x}} @ }</text></svg>';

const RAW = '<svg viewBox="0 0 24 24"><style>.b{fill:#123456}@media print{.b{fill:red}}</style><rect class="b" width="5" height="5"/></svg>';

let rendered: { exports: string[]; html: string };
let pkg: ReturnType<typeof installBuiltPackage>;

beforeAll(() => {
  // "raw" is hand-edited into the Library, so it keeps the <style> block the normalizer would have inlined
  const lib = createLibrary({ icons: [{ name: "raw" }] }, { raw: RAW });
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up");
  lib.run("add", lib.source(HOME), "--name", "home");
  lib.run("add", lib.source(TRICKY, "tricky.svg"), "--name", "tricky", "--multicolor");
  lib.run("add", lib.source(HOME, "star.svg"), "--name", "star");
  lib.run("rename", "star", "sparkle");
  pkg = installBuiltPackage(lib, { only: "angular", inRepo: true, version: "1.0.0" });
  if (pkg.build.status !== 0) throw new Error(`build failed: ${pkg.build.stderr}`);
  const r = pkg.run(APP);
  if (r.status !== 0) throw new Error(`render failed: ${r.stderr}`);
  rendered = JSON.parse(r.stdout.split("\n").find((line) => line.startsWith("RESULT "))!.slice("RESULT ".length));
}, 300_000);

afterAll(() => pkg?.cleanup());

const host = (id: string, tag: string) => rendered.html.match(new RegExp(`<${tag}[^>]*id="${id}"[^>]*>(.*?)</${tag}>`, "s"))?.[0] ?? "";

test("each Icon is its own standalone component export of the built Package", () => {
  expect(rendered.exports).toEqual(["IconArrowUp", "IconHome", "IconRaw", "IconSparkle", "IconStar", "IconTricky"]);
  expect(host("home", "iconic-home")).toContain("<svg");
  expect(host("home", "iconic-home")).toContain("<path");
});

test("an Icon renders decorative by default at 24px", () => {
  const svg = host("plain", "iconic-arrow-up");
  expect(svg).toContain('width="24"');
  expect(svg).toContain('height="24"');
  expect(svg).toContain('viewBox="0 0 24 24"');
  expect(svg).toContain('stroke="currentColor"');
  expect(svg).toContain('aria-hidden="true"');
  expect(svg).not.toContain("role=");
  expect(svg).not.toContain("<title");
});

test("size, className and title control the rendered Icon and make it accessible", () => {
  const full = host("full", "iconic-arrow-up");
  expect(full).toContain('width="32"');
  expect(full).toContain('height="32"');
  expect(full).toContain('class="big"');
  expect(full).toContain('role="img"');
  expect(full).toContain('aria-label="Up"');
  expect(full).toContain("<title>Up</title>");
  expect(full).not.toContain("aria-hidden");
  // the title input must not also leave a tooltip-producing title attribute on the host element
  expect(full.match(/^<iconic-arrow-up[^>]*>/)?.[0]).not.toMatch(/\stitle=/);
});

test("Icon content is never read as Angular template syntax, and the component owns the root attributes", () => {
  const tricky = host("tricky", "iconic-tricky");
  expect(tricky).toContain("{{x}} @ }");
  expect(tricky).toContain("fill: #0f0"); // the multicolor literal survives, inlined from the <style> by the normalizer
  expect(tricky).not.toContain('class="own"');
  expect(tricky).not.toContain("role=");
  expect(tricky).not.toContain("aria-label");
});

test("a <style> block in an Icon reaches the page as written", () => {
  const raw = host("raw", "iconic-raw");
  expect(raw).toContain("<style>.b{fill:#123456}@media print{.b{fill:red}}</style>");
});

test("a renamed Icon's old name still renders as a deprecated component", () => {
  expect(host("old", "iconic-star")).toContain("<path");
  const types = readFileSync(join(pkg.distDir, "angular/types/iconic-angular.d.ts"), "utf8");
  expect(types).toMatch(/@deprecated[^\n]*IconSparkle[\s\S]{0,200}class IconStar/);
});
