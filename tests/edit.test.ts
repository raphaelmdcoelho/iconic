import { chmodSync, existsSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { createLibrary } from "./helpers/library.ts";
import { ARROW_UP, HOME } from "./helpers/svg.ts";

function libraryWithTwoIcons() {
  const lib = createLibrary();
  lib.run("add", lib.source(ARROW_UP), "--name", "arrow-up", "--tag", "nav", "--set", "arrows");
  lib.run("add", lib.source(HOME), "--name", "home");
  return lib;
}
const entry = (lib: ReturnType<typeof createLibrary>, name: string) => lib.manifest().icons.find((icon) => icon.name === name);

test("tag adds Tags once each and untag removes them", () => {
  const lib = libraryWithTwoIcons();

  lib.run("tag", "arrow-up", "direction", "nav", "direction");
  expect(entry(lib, "arrow-up")?.tags).toEqual(["nav", "direction"]);

  lib.run("untag", "arrow-up", "nav");
  expect(entry(lib, "arrow-up")?.tags).toEqual(["direction"]);
});

test("untag rejects a Tag the Icon does not have and changes nothing", () => {
  const lib = libraryWithTwoIcons();
  const r = lib.tryRun("untag", "arrow-up", "nope");

  expect(r.status).toBe(1);
  expect(r.stderr).toContain('"arrow-up" does not have the tag "nope"');
  expect(entry(lib, "arrow-up")?.tags).toEqual(["nav"]);
});

test("set assigns an Icon to a Set and unset removes it", () => {
  const lib = libraryWithTwoIcons();

  lib.run("set", "home", "buildings");
  expect(entry(lib, "home")?.set).toBe("buildings");
  lib.run("set", "arrow-up", "motion");
  expect(entry(lib, "arrow-up")?.set).toBe("motion");

  lib.run("unset", "home");
  expect(entry(lib, "home")).not.toHaveProperty("set");
});

test.each([["tag", "ghost", "x"], ["untag", "ghost", "x"], ["set", "ghost", "x"], ["unset", "ghost"], ["rename", "ghost", "other"], ["remove", "ghost"]])(
  "%s rejects an unknown Icon name with a clear message",
  (...args) => {
    const lib = libraryWithTwoIcons();
    const r = lib.tryRun(...args);

    expect(r.status).toBe(1);
    expect(r.stderr).toContain('no Icon named "ghost"');
    expect(r.stderr).not.toContain("node:internal");
  },
);

test("rename moves the Icon file, keeps its Tags and Set, and records an Alias for the old name", () => {
  const lib = libraryWithTwoIcons();
  const before = lib.icon("arrow-up");

  lib.run("rename", "arrow-up", "arrow-top");

  expect(existsSync(`${lib.dir}/icons/arrow-up.svg`)).toBe(false);
  expect(lib.icon("arrow-top")).toBe(before);
  expect(entry(lib, "arrow-top")).toEqual({ name: "arrow-top", set: "arrows", tags: ["nav"], aliases: ["arrow-up"] });
  expect(entry(lib, "arrow-up")).toBeUndefined();
});

test("renaming twice keeps every old name as an Alias, and renaming back drops that Alias", () => {
  const lib = libraryWithTwoIcons();

  lib.run("rename", "arrow-up", "arrow-top");
  lib.run("rename", "arrow-top", "arrow-north");
  expect(entry(lib, "arrow-north")?.aliases).toEqual(["arrow-up", "arrow-top"]);

  lib.run("rename", "arrow-north", "arrow-up");
  expect(entry(lib, "arrow-up")?.aliases).toEqual(["arrow-top", "arrow-north"]);
});

test.each([
  ["an existing Icon name", ["rename", "arrow-up", "home"], 'an Icon named "home" already exists'],
  ["a non-kebab-case name", ["rename", "arrow-up", "Arrow_Up"], "must be kebab-case"],
  ["the same name", ["rename", "home", "home"], "already has that name"],
])("rename rejects %s and changes nothing", (_, args, message) => {
  const lib = libraryWithTwoIcons();
  const before = lib.manifest();
  const r = lib.tryRun(...args);

  expect(r.status).toBe(1);
  expect(r.stderr).toContain(message);
  expect(lib.manifest()).toEqual(before);
  expect(readdirSync(`${lib.dir}/icons`).sort()).toEqual(["arrow-up.svg", "home.svg"]);
});

test("a name that is another Icon's Alias cannot be taken by rename or add", () => {
  const lib = libraryWithTwoIcons();
  lib.run("rename", "arrow-up", "arrow-top");

  const renamed = lib.tryRun("rename", "home", "arrow-up");
  const added = lib.tryRun("add", lib.source(HOME, "again.svg"), "--name", "arrow-up");

  for (const r of [renamed, added]) {
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('"arrow-up" is an Alias of "arrow-top"');
  }
});

test("an Alias is not an Icon name: edit commands name the real Icon in their message", () => {
  const lib = libraryWithTwoIcons();
  lib.run("rename", "arrow-up", "arrow-top");

  const r = lib.tryRun("tag", "arrow-up", "x");

  expect(r.status).toBe(1);
  expect(r.stderr).toContain('"arrow-up" is an Alias of "arrow-top"');
});

test("rename leaves the Icon under its old name when the Manifest cannot be written", () => {
  const lib = libraryWithTwoIcons();
  chmodSync(`${lib.dir}/icons.json`, 0o444);

  const r = lib.tryRun("rename", "arrow-up", "arrow-top");

  expect(r.status).toBe(1);
  expect(readdirSync(`${lib.dir}/icons`).sort()).toEqual(["arrow-up.svg", "home.svg"]);
});

test("remove deletes the Icon file and its Manifest entry, Aliases included", () => {
  const lib = libraryWithTwoIcons();
  lib.run("rename", "arrow-up", "arrow-top");

  lib.run("remove", "arrow-top");

  expect(readdirSync(`${lib.dir}/icons`)).toEqual(["home.svg"]);
  expect(lib.manifest().icons.map((icon) => icon.name)).toEqual(["home"]);
  // the freed names can be used again
  lib.run("add", lib.source(ARROW_UP, "again.svg"), "--name", "arrow-up");
});

test("remove of a Manifest entry whose file is already gone still cleans the Manifest", () => {
  const lib = libraryWithTwoIcons();
  lib.run("remove", "home");
  expect(lib.manifest().icons.map((icon) => icon.name)).toEqual(["arrow-up"]);
});

test("a missing name argument prints usage", () => {
  const r = createLibrary().tryRun("rename", "only-one");
  expect(r.status).toBe(1);
  expect(r.stderr).toContain("Usage: iconic rename <name> <new-name>");
});
