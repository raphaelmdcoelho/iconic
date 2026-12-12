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
