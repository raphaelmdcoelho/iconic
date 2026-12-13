import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { App, type PreviewIcon } from "../apps/preview/src/app.tsx";
import { createLibrary } from "./helpers/library.ts";
import { ARROW_UP, HOME, wrap } from "./helpers/svg.ts";

const BUILD = join(import.meta.dirname, "../apps/preview/build.ts");

function buildSite(libraryDir: string) {
  const out = join(mkdtempSync(join(tmpdir(), "iconic-site-")), "site");
  const r = spawnSync("node", [BUILD, "--library", libraryDir, "--out", out], { encoding: "utf8" });
  return { out, status: r.status, stderr: r.stderr, stdout: r.stdout, html: () => readFileSync(join(out, "index.html"), "utf8") };
}

function libraryWithIcons() {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up", "--set", "arrows", "--tag", "nav", "--tag", "direction");
  lib.run("add", lib.source(HOME), "--name", "home", "--tag", "building");
  lib.run("add", lib.source(wrap('<path d="M0 0h12v12H0z" fill="#00ff00"/><path d="M12 12h12v12H12z" fill="#ff0000"/>'), "logo.svg"), "--name", "logo", "--multicolor", "--set", "brand");
  lib.run("rename", "home", "house");
  return lib;
}

describe("the built site", () => {
  const lib = libraryWithIcons();
  const site = buildSite(lib.dir);

  test("is static HTML in which every Manifest Icon appears, with its drawing", () => {
    expect(site.status, site.stderr).toBe(0);
    const html = site.html();
    for (const { name } of lib.manifest().icons) expect(html).toContain(`data-icon="${name}"`);
    expect(html).toContain(lib.icon("arrow-up")); // the Icon's own drawing, as the Library holds it
  });

  test("ships its script and styles with relative URLs, so it works from a GitHub Pages subpath", () => {
    const html = site.html();
    expect(html).toMatch(/<script[^>]+src="\.\/assets\/[^"]+\.js"/);
    expect(html).toMatch(/<link[^>]+href="\.\/assets\/[^"]+\.css"/);
    expect(readdirSync(join(site.out, "assets")).some((file) => file.endsWith(".js"))).toBe(true);
  });

  test("a Library with no Icons builds a site that says so", () => {
    const empty = buildSite(createLibrary().dir);
    expect(empty.status, empty.stderr).toBe(0);
    expect(empty.html()).toContain("No icons yet");
  });

  test("an unreadable Manifest fails the build in one line and writes no site", () => {
    const bad = createLibrary();
    writeFileSync(join(bad.dir, "icons.json"), "{");
    const r = buildSite(bad.dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("icons.json cannot be read");
    expect(existsSync(r.out)).toBe(false);
  });
});

const svg = (path: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="${path}"/></svg>`;
const ICONS: PreviewIcon[] = [
  { name: "arrow-up", set: "arrows", tags: ["nav", "direction"], aliases: ["up-arrow"], svg: svg("M1 1") },
  { name: "arrow-down", set: "arrows", tags: ["direction"], aliases: [], svg: svg("M2 2") },
  { name: "house", tags: ["building", "nav"], aliases: ["home"], svg: svg("M3 3") },
  { name: "logo", set: "brand", tags: [], aliases: [], multicolor: true, svg: svg("M4 4") },
];

const render = (initial: Parameters<typeof App>[0]["initial"] = {}) => renderToString(createElement(App, { icons: ICONS, initial }));
const shown = (html: string) => [...html.matchAll(/<li[^>]*data-icon="([^"]+)"/g)].map((match) => match[1]);

describe("the Preview app", () => {
  test("shows every Icon by default", () => {
    expect(shown(render())).toEqual(["arrow-up", "arrow-down", "house", "logo"]);
  });

  test.each([
    ["a name", "arrow", ["arrow-up", "arrow-down"]],
    ["a Tag", "building", ["house"]],
    ["an Alias", "home", ["house"]],
    ["any letter case", "ARROW-UP", ["arrow-up"]],
  ])("search finds an Icon by %s", (_, query, names) => {
    expect(shown(render({ query }))).toEqual(names);
  });

  test("filters by Set and by Tag, and the two combine", () => {
    expect(shown(render({ set: "arrows" }))).toEqual(["arrow-up", "arrow-down"]);
    expect(shown(render({ tag: "nav" }))).toEqual(["arrow-up", "house"]);
    expect(shown(render({ set: "arrows", tag: "nav" }))).toEqual(["arrow-up"]);
  });

  test("offers every Set and Tag of the Library as a choice", () => {
    const html = render();
    for (const set of ["arrows", "brand"]) expect(html).toContain(`<option value="${set}"`);
    for (const tag of ["nav", "direction", "building"]) expect(html).toContain(`data-tag="${tag}"`);
  });

  test("says so when nothing matches", () => {
    const html = render({ query: "zzz" });
    expect(shown(html)).toEqual([]);
    expect(html).toContain("No icons match");
  });

  test("size and color control how every Icon is drawn, except a multicolor Icon's own colors", () => {
    const html = render({ size: 48, color: "#ff0000" });
    expect(html).toContain("width:48px;height:48px;color:#ff0000");
    expect(html).toMatch(/data-icon="logo"[^]*?data-multicolor="true"/);
  });

  test("light and dark themes", () => {
    expect(render()).toContain('data-theme="light"');
    expect(render({ theme: "dark" })).toContain('data-theme="dark"');
  });

  test("in-context samples of a button and a nav item render with Icons", () => {
    const html = render();
    expect(html).toMatch(/data-sample="button"[^]*?<svg/);
    expect(html).toMatch(/data-sample="nav"[^]*?<svg/);
  });

  test("is read-only: nothing uploads or edits an Icon", () => {
    expect(render()).not.toMatch(/type="file"|contenteditable|<textarea/);
  });
});
