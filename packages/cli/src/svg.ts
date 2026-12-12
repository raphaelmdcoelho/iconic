import { optimize } from "svgo";

// shortcut: <style> blocks (@import, url()) are not inspected, only elements and attributes; add if generated SVGs start using them.
/** Returns every reason the Source SVG cannot become an Icon; empty means it is valid. */
export function validateSvg(svg: string): string[] {
  const failures: string[] = [];
  try {
    optimize(svg, {
      plugins: [
        {
          name: "iconic-validate",
          fn: () => ({
            element: {
              enter(node, parent) {
                if (node.name === "svg" && parent.type === "root" && node.attributes.viewBox !== "0 0 24 24") {
                  failures.push(`viewBox must be "0 0 24 24" (got ${JSON.stringify(node.attributes.viewBox ?? null)})`);
                }
                if (node.name === "script") failures.push("<script> elements are not allowed");
                for (const [attr, value] of Object.entries(node.attributes)) {
                  if (/^on/i.test(attr)) failures.push(`event handler attribute "${attr}" is not allowed`);
                  if (/(^|:)href$/.test(attr) && !value.startsWith("#")) {
                    failures.push(`external reference "${value}" is not allowed`);
                  }
                  for (const [, target] of value.matchAll(/url\(\s*['"]?([^)'"]*)/g)) {
                    if (!target.startsWith("#")) failures.push(`external reference "url(${target})" is not allowed`);
                  }
                }
              },
            },
          }),
        },
      ],
    });
  } catch (error) {
    failures.push(`not a valid SVG: ${(error as Error).message}`);
  }
  return failures;
}

const COLOR_ATTRIBUTES = ["fill", "stroke"];

/** Turns every fill/stroke into currentColor, but only when they all share one color. */
const singleColorToCurrentColor = {
  name: "iconic-current-color",
  fn: () => {
    const painted: Record<string, string>[] = [];
    return {
      element: {
        enter(node: { attributes: Record<string, string> }) {
          if (COLOR_ATTRIBUTES.some((attr) => isColor(node.attributes[attr]))) painted.push(node.attributes);
        },
      },
      root: {
        exit() {
          const colors = new Set(painted.flatMap((attrs) => COLOR_ATTRIBUTES.map((a) => attrs[a]).filter(isColor)));
          if (colors.size !== 1) return;
          for (const attrs of painted) {
            for (const attr of COLOR_ATTRIBUTES) if (isColor(attrs[attr])) attrs[attr] = "currentColor";
          }
        },
      },
    };
  },
};

function isColor(value: string | undefined): value is string {
  return value !== undefined && !/^(none|currentColor|inherit|transparent|url\()/i.test(value);
}

/** Optimizes a validated Source SVG into the canonical Icon file. */
export function normalizeSvg(svg: string): string {
  return optimize(svg, {
    plugins: [
      "preset-default",
      "removeDimensions",
      singleColorToCurrentColor,
    ],
  }).data;
}
