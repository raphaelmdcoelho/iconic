import { writeSubpath } from "./subpath.ts";
import { componentName, deprecation, type LibraryIcon, splitSvg } from "./icon-svg.ts";

// Shared by every component in the file; each Icon only contributes its root attributes and inner markup.
const RUNTIME = `import { createElement } from "react";

function createIcon(root, inner, notice) {
  let warned = false;
  return function Icon({ size = 24, className, title }) {
    if (notice && !warned) {
      warned = true;
      console.warn(notice);
    }
    return createElement(
      "svg",
      { ...root, width: size, height: size, className, "aria-hidden": title ? undefined : "true", role: title ? "img" : undefined, "aria-label": title },
      title ? createElement("title", null, title) : null,
      // a <g>, not children: React cannot set innerHTML on the <svg> itself while also rendering the <title>.
      // the markup is the Library's own, validated on import, and is never built from props
      createElement("g", { dangerouslySetInnerHTML: { __html: inner } }),
    );
  };
}
`;

const DECLARATIONS = `import type { ReactElement } from "react";

export interface IconProps {
  size?: number | string;
  className?: string;
  title?: string;
}
export type IconComponent = (props: IconProps) => ReactElement;
`;

const camel = (name: string) => name.replace(/[-:]([a-z])/g, (_, c: string) => c.toUpperCase());

// SVG attribute names become React prop names: stroke-width -> strokeWidth, xml:space -> xmlSpace; data-* stays as written.
const reactProp = (name: string) => (name.startsWith("data-") ? name : camel(name));

// React wants style as an object: "fill-opacity:.5;stroke-linecap:round" -> { fillOpacity: ".5", strokeLinecap: "round" }.
// shortcut: splits on ";" and the first ":", so a ";" inside url(data:...) would break it; use a CSS parser if that shows up.
const styleObject = (css: string) =>
  Object.fromEntries(
    css.split(";").filter((rule) => rule.includes(":")).map((rule) => {
      const [property, ...value] = rule.split(":");
      return [property.trim().startsWith("--") ? property.trim() : camel(property.trim().replace(/^-ms-/, "ms-")), value.join(":").trim()];
    }),
  );

/** Writes one React component per Icon to outDir/react. */
export function buildReact(icons: LibraryIcon[], outDir: string): void {
  const components = icons.map(({ name, svg, deprecatedFor }) => {
    const { attributes, inner } = splitSvg(svg);
    const root = Object.fromEntries(attributes.map(([n, v]) => (n === "style" ? ["style", styleObject(v)] : [reactProp(n), v])));
    const renamedTo = deprecatedFor && componentName(deprecatedFor);
    return { id: componentName(name), root, inner, notice: deprecation(deprecatedFor, componentName), warning: renamedTo && `${componentName(name)} is deprecated and will be removed; use ${renamedTo}` };
  });
  writeSubpath(outDir, "react", {
    "index.js":
      RUNTIME +
      components.map(({ id, root, inner, notice, warning }) => `\n${notice}export const ${id} = /*#__PURE__*/ createIcon(${JSON.stringify(root)}, ${JSON.stringify(inner)}${warning ? `, ${JSON.stringify(warning)}` : ""});\n`).join(""),
    "index.d.ts": DECLARATIONS + components.map(({ id, notice }) => `${notice}export declare const ${id}: IconComponent;\n`).join(""),
  });
}
