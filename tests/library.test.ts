import { expect, test } from "vitest";
import { createLibrary } from "./helpers/library.ts";

test("the CLI lists the Icons recorded in a temporary Library's Manifest", () => {
  const lib = createLibrary({ icons: [{ name: "home" }, { name: "arrow-left" }] });
  expect(lib.run("list")).toBe("home\narrow-left\n");
});
