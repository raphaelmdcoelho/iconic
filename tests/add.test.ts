import { readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { createLibrary } from "./helpers/library.ts";

const ARROW_UP =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';

test("add imports a Source SVG as an Icon with its Manifest entry and keeps no copy of the source", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up", "--set", "outline", "--tag", "nav", "--tag", "direction");

  expect(lib.manifest()).toEqual({ icons: [{ name: "arrow-up", set: "outline", tags: ["nav", "direction"] }] });
  expect(readdirSync(lib.dir).sort()).toEqual(["icons", "icons.json"]);
  expect(readdirSync(`${lib.dir}/icons`)).toEqual(["arrow-up.svg"]);
});

test("add rejects a Source SVG whose viewBox is not 0 0 24 24 and writes nothing", () => {
  const lib = createLibrary();
  const small = ARROW_UP.replace('viewBox="0 0 24 24"', 'viewBox="0 0 16 16"');
  const r = lib.tryRun("add", lib.source(small), "--name", "arrow-up");

  expect(r.status).toBe(1);
  expect(r.stderr).toContain("viewBox");
  expect(lib.manifest()).toEqual({ icons: [] });
  expect(readdirSync(`${lib.dir}/icons`)).toEqual([]);
});

test("add lists every failure at once for an unsafe Source SVG", () => {
  const lib = createLibrary();
  const unsafe =
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 16 16" onload="steal()">' +
    "<script>alert(1)</script>" +
    '<image xlink:href="https://evil.example/x.png"/>' +
    '<use href="//evil.example/sprite.svg#a"/>' +
    '<path d="M0 0" fill="url(https://evil.example/p)"/></svg>';
  const r = lib.tryRun("add", lib.source(unsafe), "--name", "unsafe");

  expect(r.status).toBe(1);
  for (const expected of ["viewBox", "<script>", 'onload', "https://evil.example/x.png", "//evil.example/sprite.svg#a", "url(https://evil.example/p)"]) {
    expect(r.stderr).toContain(expected);
  }
  expect(lib.manifest()).toEqual({ icons: [] });
});

test("add accepts internal references such as a gradient fill", () => {
  const lib = createLibrary();
  const gradient =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><path d="M0 0h24v24H0z" fill="url(#g)"/></svg>';
  expect(lib.tryRun("add", lib.source(gradient), "--name", "gradient").status).toBe(0);
});

test("add strips width and height, optimizes, and converts a single-color Icon to currentColor", () => {
  const lib = createLibrary();
  const messy = ARROW_UP.replace("<path", "<!-- drawn in ChatGPT --><path");
  lib.run("add", lib.source(messy), "--name", "arrow-up");

  const icon = lib.icon("arrow-up");
  expect(icon).toContain('viewBox="0 0 24 24"');
  expect(icon).toContain('stroke="currentColor"');
  expect(icon).toContain('fill="none"');
  expect(icon).not.toMatch(/\s(width|height)=/);
  expect(icon).not.toContain("<!--");
  expect(icon).not.toContain("#000");
});

test("add keeps the colors of a Source SVG that has several different colors", () => {
  const lib = createLibrary();
  const twoColors =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h12v12H0z" fill="#f00"/><path d="M12 12h12v12H12z" fill="#00f"/></svg>';
  lib.run("add", lib.source(twoColors), "--name", "two-colors");

  const icon = lib.icon("two-colors");
  expect(icon).not.toContain("currentColor");
  expect(icon).toContain('fill="#00f"');
  expect(icon).toMatch(/fill="(red|#f00)"/);
});

test.each(["Arrow_Up", "arrow up", "-arrow", "arrow--up", "../evil", ""])("add rejects the non-kebab-case name %j", (name) => {
  const lib = createLibrary();
  const r = lib.tryRun("add", lib.source(ARROW_UP), "--name", name);

  expect(r.status).toBe(1);
  expect(lib.manifest()).toEqual({ icons: [] });
  expect(readdirSync(`${lib.dir}/icons`)).toEqual([]);
});

test("add rejects a duplicate name and leaves the existing Icon untouched", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up", "--tag", "nav");
  const before = lib.icon("arrow-up");
  const r = lib.tryRun("add", lib.source(ARROW_UP.replace("M12 19", "M1 1")), "--name", "arrow-up");

  expect(r.status).toBe(1);
  expect(r.stderr).toContain("already exists");
  expect(lib.icon("arrow-up")).toBe(before);
  expect(lib.manifest().icons).toHaveLength(1);
});

test("add reports a missing Source SVG file without a stack trace", () => {
  const lib = createLibrary();
  const r = lib.tryRun("add", "/nonexistent/icon.svg", "--name", "ghost");

  expect(r.status).toBe(1);
  expect(r.stderr).toContain("/nonexistent/icon.svg");
  expect(r.stderr).not.toContain("node:internal");
});
