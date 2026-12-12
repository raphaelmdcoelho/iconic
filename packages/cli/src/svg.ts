import { optimize } from "svgo";

const ANIMATIONS = new Set(["set", "animate"]);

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
                if (ANIMATIONS.has(node.name) && /^((xlink:)?href|on.*)$/i.test(node.attributes.attributeName ?? "")) {
                  failures.push(`<${node.name}> must not animate "${node.attributes.attributeName}"`);
                }
                for (const [attr, value] of Object.entries(node.attributes)) {
                  if (/^on/i.test(attr)) failures.push(`event handler attribute "${attr}" is not allowed`);
                  if (/(^|:)href$/.test(attr) && !value.startsWith("#")) {
                    failures.push(`external reference "${value}" is not allowed`);
                  }
                  for (const [, target] of value.matchAll(/url\(\s*['"]?([^)'"]*)/gi)) {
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
const COLOR_ONLY_ATTRIBUTES = ["color", "stop-color", "flood-color", "lighting-color"];
const COLOR_IN_STYLE = /(^|[;\s{])(fill|stroke|color|stop-color|flood-color|lighting-color)\s*:/i;
const SHAPES = new Set(["path", "circle", "ellipse", "rect", "line", "polygon", "polyline", "text"]);
const IMPLICIT_BLACK = "(implicit default)";

/**
 * Turns the Icon's fills and strokes into currentColor, but only when every painted shape,
 * after inheritance, uses the same literal color. Anything murkier (styles, gradients, an
 * implicit default next to an explicit color) is left untouched.
 */
const singleColorToCurrentColor = {
  name: "iconic-current-color",
  fn: () => {
    const inherited = [{ fill: IMPLICIT_BLACK, stroke: "none" }];
    const colors = new Set<string>();
    const elements: Record<string, string>[] = [];
    let ambiguous = false;
    const resolve = (own: string | undefined, fromParent: string) => (own === undefined || own === "inherit" ? fromParent : own);
    return {
      element: {
        enter(node: { name: string; attributes: Record<string, string> }) {
          const attrs = node.attributes;
          if (node.name === "style" || (attrs.style && COLOR_IN_STYLE.test(attrs.style)) || COLOR_ONLY_ATTRIBUTES.some((a) => a in attrs)) {
            ambiguous = true;
          }
          const parent = inherited[inherited.length - 1];
          const own = { fill: resolve(attrs.fill, parent.fill), stroke: resolve(attrs.stroke, parent.stroke) };
          inherited.push(own);
          elements.push(attrs);
          if (SHAPES.has(node.name)) for (const color of [own.fill, own.stroke]) if (color !== "none") colors.add(color.toLowerCase());
        },
        exit() {
          inherited.pop();
        },
      },
      root: {
        exit() {
          const [only] = colors;
          if (ambiguous || colors.size !== 1 || !isLiteralColor(only)) return;
          for (const attrs of elements) {
            for (const attr of COLOR_ATTRIBUTES) if (attrs[attr]?.toLowerCase() === only) attrs[attr] = "currentColor";
          }
        },
      },
    };
  },
};

function isLiteralColor(value: string): boolean {
  return value !== IMPLICIT_BLACK && !/^(none|currentColor|inherit|transparent|url\()/i.test(value);
}

/** Optimizes a validated Source SVG into the canonical Icon file. */
export function normalizeSvg(svg: string, { multicolor = false } = {}): string {
  return optimize(svg, {
    plugins: [
      // multicolor Icons keep their literal color values, so SVGO may not rewrite them
      { name: "preset-default", params: { overrides: { convertColors: multicolor ? false : undefined } } },
      "removeDimensions",
      ...(multicolor ? [] : [singleColorToCurrentColor]),
    ],
  }).data;
}
