import { beforeAll, expect, test } from "vitest";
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
  imports: [icons.IconArrowUp, icons.IconHome],
  template: '<iconic-arrow-up id="plain"></iconic-arrow-up>' +
    '<iconic-arrow-up id="full" [size]="32" className="big" title="Up"></iconic-arrow-up>' +
    '<iconic-home id="home"></iconic-home>',
})(class App {});

const html = await renderApplication((context) => bootstrapApplication(App, {}, context), { document: "<app-root></app-root>" });
console.log("RESULT " + JSON.stringify({ exports: Object.keys(icons).sort(), html }));
`;

let rendered: { exports: string[]; html: string };

beforeAll(() => {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up");
  lib.run("add", lib.source(HOME), "--name", "home");
  const pkg = installBuiltPackage(lib, { only: "angular", inRepo: true });
  if (pkg.build.status !== 0) throw new Error(`build failed: ${pkg.build.stderr}`);
  const r = pkg.run(APP);
  if (r.status !== 0) throw new Error(`render failed: ${r.stderr}`);
  rendered = JSON.parse(r.stdout.split("\n").find((line) => line.startsWith("RESULT "))!.slice("RESULT ".length));
}, 300_000);

const host = (id: string, tag: string) => rendered.html.match(new RegExp(`<${tag}[^>]*id="${id}"[^>]*>(.*?)</${tag}>`, "s"))?.[0] ?? "";

test("each Icon is its own standalone component export of the built Package", () => {
  expect(rendered.exports).toEqual(["IconArrowUp", "IconHome"]);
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
