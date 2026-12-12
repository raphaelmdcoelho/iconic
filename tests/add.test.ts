import { chmodSync, readdirSync, rmSync } from "node:fs";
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

const wrap = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${inner}</svg>`;

test.each([
  ["a CSS url() in uppercase with a space", '<path d="M0 0" style="fill:URL( \'http://e.com/x\')"/>'],
  ["a SMIL <set> that rewrites href", '<a href="#x"><path d="M0 0"/><set attributeName="href" to="javascript:alert(1)"/></a>'],
  ["a SMIL <animate> that targets an event handler", '<path d="M0 0"><animate attributeName="onclick" to="alert(1)"/></path>'],
])("add rejects %s", (_label, inner) => {
  const lib = createLibrary();
  const r = lib.tryRun("add", lib.source(wrap(inner)), "--name", "sneaky");

  expect(r.status).toBe(1);
  expect(lib.manifest()).toEqual({ icons: [] });
});

test.each([
  ["a path with an explicit color next to one with the implicit default", '<path d="M0 0h8v8H0z" fill="#00f"/><path d="M8 8h8v8H8z"/>'],
  ["a color declared in a style attribute", '<path d="M0 0h8v8H0z" fill="#00f"/><path d="M8 8h8v8H8z" style="fill:red"/>'],
  [
    "a gradient next to a solid color",
    '<defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#0f0"/></linearGradient></defs><path d="M0 0h8v8H0z" fill="url(#g)"/><path d="M8 8h8v8H8z" fill="#00f"/>',
  ],
])("add does not convert to currentColor when the Icon has %s", (_label, inner) => {
  const lib = createLibrary();
  lib.run("add", lib.source(wrap(inner)), "--name", "mixed");

  expect(lib.icon("mixed")).not.toContain("currentColor");
});

test("add inherits a color set on a group and converts it when it is the only color", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(wrap('<g fill="#00f"><path d="M0 0h8v8H0z"/><path d="M8 8h8v8H8z"/></g>')), "--name", "grouped");

  expect(lib.icon("grouped")).toContain('fill="currentColor"');
  expect(lib.icon("grouped")).not.toContain("#00f");
});

test("add leaves no orphan SVG behind when the Manifest cannot be written", () => {
  const lib = createLibrary();
  chmodSync(`${lib.dir}/icons.json`, 0o444);
  const r = lib.tryRun("add", lib.source(ARROW_UP), "--name", "arrow-up");

  expect(r.status).toBe(1);
  expect(r.stderr).not.toContain("node:internal");
  expect(readdirSync(`${lib.dir}/icons`)).toEqual([]);
});

test("add reports a Library without a Manifest in one line, with no stack trace", () => {
  const lib = createLibrary();
  rmSync(`${lib.dir}/icons.json`);
  const r = lib.tryRun("add", lib.source(ARROW_UP), "--name", "arrow-up");

  expect(r.status).toBe(1);
  expect(r.stderr).toContain("icons.json");
  expect(r.stderr).not.toContain("node:internal");
});

test("add records each tag once", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up", "--tag", "nav", "--tag", "nav", "--tag", "direction");

  expect(lib.manifest().icons[0].tags).toEqual(["nav", "direction"]);
});

test("add --multicolor keeps every color untouched and records the flag in the Manifest", () => {
  const lib = createLibrary();
  const twoColors = wrap('<path d="M0 0h12v12H0z" fill="#00f"/><path d="M12 12h12v12H12z" fill="#00f"/><path d="M0 12h12v12H0z" fill="#f00"/>');
  lib.run("add", lib.source(twoColors), "--name", "logo", "--multicolor");

  expect(lib.manifest().icons).toEqual([{ name: "logo", tags: [], multicolor: true }]);
  expect(lib.icon("logo")).not.toContain("currentColor");
  expect(lib.icon("logo")).toContain('fill="#00f"');
});

test("add --multicolor keeps even a single color instead of converting it to currentColor", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "brand-arrow", "--multicolor");

  expect(lib.icon("brand-arrow")).not.toContain("currentColor");
  expect(lib.icon("brand-arrow")).toContain('stroke="#000000"');
});

test("add --multicolor keeps the literal color values instead of shortening them", () => {
  const lib = createLibrary();
  lib.run("add", lib.source(wrap('<path d="M0 0h12v12H0z" fill="#00ff00"/><path d="M12 12h12v12H12z" fill="rgb(255,0,0)"/>')), "--name", "literal", "--multicolor");

  expect(lib.icon("literal")).toContain('fill="#00ff00"');
  expect(lib.icon("literal")).toContain('fill="rgb(255,0,0)"');
});

test("add --multicolor still rejects an unsafe Source SVG and a duplicate name", () => {
  const lib = createLibrary();
  expect(lib.tryRun("add", lib.source(wrap("<script>1</script>")), "--name", "bad", "--multicolor").status).toBe(1);
  lib.run("add", lib.source(ARROW_UP), "--name", "dup", "--multicolor");
  expect(lib.tryRun("add", lib.source(ARROW_UP), "--name", "dup", "--multicolor").status).toBe(1);
  expect(lib.manifest().icons).toHaveLength(1);
});
