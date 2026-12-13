import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { JSDOM } from "jsdom";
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

  test("an Icon whose drawing contains a placeholder-looking comment cannot break the embedded data", () => {
    const tricky = createLibrary({ icons: [{ name: "x", tags: [] }] }, { x: '<svg viewBox="0 0 24 24"><!--library--><path d="M0 0"/></svg>' });
    const built = buildSite(tricky.dir);
    expect(built.status, built.stderr).toBe(0);
    const data = built.html().match(/<script id="iconic-library" type="application\/json">([^]*?)<\/script>/)?.[1];
    expect(JSON.parse(data!)).toHaveLength(1);
    expect(built.html()).not.toContain("<!--app-->");
  });

  test.each([["the Library itself", (dir: string) => dir], ["a folder that contains the Library", (dir: string) => join(dir, "..")]])(
    "refuses to build into %s, which would wipe it",
    (_, outFor) => {
      const keep = createLibrary();
      const r = spawnSync("node", [BUILD, "--library", keep.dir, "--out", outFor(keep.dir)], { encoding: "utf8" });
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("refusing to build");
      expect(existsSync(join(keep.dir, "icons.json"))).toBe(true);
    },
  );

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

  test("every in-page link of the nav sample leads to an element", () => {
    const html = render();
    const targets = [...html.matchAll(/<a[^>]*href="#([^"]+)"/g)].map((match) => match[1]);
    expect(targets.length).toBeGreaterThan(0);
    for (const id of targets) expect(html).toContain(`id="${id}"`);
  });

  test("controls and decorative Icons are accessible", () => {
    const html = render({ theme: "dark" });
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>[^<]*[Dd]ark/);
    expect(html).toMatch(/<nav[^>]*aria-label="[^"]+"/);
    expect(html).toMatch(/role="group"[^>]*aria-label="[^"]+"/);
    expect(html).not.toMatch(/<span class="glyph"(?![^>]*aria-hidden="true")/);
  });

  test("size and color reach the in-context samples, which stay when a search matches nothing", () => {
    const html = render({ size: 48, color: "#ff0000", query: "zzz" });
    const samples = html.slice(html.indexOf('aria-label="In context"'));
    expect(samples).toContain("width:48px;height:48px");
    expect(samples).toContain("color:#ff0000");
    expect(samples).toMatch(/data-sample="nav"[^]*?<svg/);
  });

  test("a tile found through an Alias says which old name matched, and a multicolor tile says it keeps its colors", () => {
    const tile = (html: string, name: string) => html.match(new RegExp(`<li[^>]*data-icon="${name}"[^]*?</li>`))?.[0] ?? "";
    expect(tile(render({ query: "home" }), "house")).toContain("was home");
    expect(tile(render({ query: "house" }), "house")).not.toContain("was ");
    expect(tile(render(), "logo")).toContain("own colors");
    expect(tile(render(), "house")).not.toContain("own colors");
  });

  test("is read-only: nothing uploads or edits an Icon", () => {
    expect(render()).not.toMatch(/type="file"|contenteditable|<textarea/);
  });
});

describe("the built site in a browser-like page", () => {
  // jsdom cannot run <script type="module">, so the single built bundle is evaluated as a classic script.
  async function openSite() {
    const lib = libraryWithIcons();
    const site = buildSite(lib.dir);
    expect(site.status, site.stderr).toBe(0);
    const html = site.html();
    const bundle = readFileSync(join(site.out, html.match(/src="\.\/(assets\/[^"]+\.js)"/)![1]), "utf8");
    const dom = new JSDOM(html.replace(/<script[^>]*type="module"[^>]*><\/script>/, ""), { runScripts: "outside-only" });
    dom.window.eval(bundle);
    await new Promise((resolve) => setTimeout(resolve, 50));
    return dom.window;
  }
  const names = (window: Awaited<ReturnType<typeof openSite>>) => [...window.document.querySelectorAll("li[data-icon]")].map((li) => li.getAttribute("data-icon"));
  const type = (window: Awaited<ReturnType<typeof openSite>>, input: HTMLInputElement, value: string) => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
    return new Promise((resolve) => setTimeout(resolve, 50));
  };

  test("typing in the search box, picking a Tag and toggling the theme work on the hydrated page", async () => {
    const window = await openSite();
    const { document } = window;
    expect(names(window)).toEqual(["arrow-up", "house", "logo"]);

    await type(window, document.querySelector('input[type="search"]')!, "arrow");
    expect(names(window)).toEqual(["arrow-up"]);

    await type(window, document.querySelector('input[type="search"]')!, "");
    (document.querySelector('[data-tag="building"]') as HTMLElement).click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(names(window)).toEqual(["house"]);

    expect(document.querySelector(".app")!.getAttribute("data-theme")).toBe("light");
    (document.querySelector("button[aria-pressed][data-theme-toggle]") as HTMLElement).click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.querySelector(".app")!.getAttribute("data-theme")).toBe("dark");
  });

  test("moving the size slider resizes every Icon", async () => {
    const window = await openSite();
    await type(window, window.document.querySelector('input[type="range"]')!, "64");
    expect(window.document.querySelector(".grid .glyph")!.getAttribute("style")).toContain("width: 64px");
  });
});
