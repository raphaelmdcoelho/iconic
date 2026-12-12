import { writeSubpath } from "./subpath.ts";
import type { LibraryIcon } from "./angular.ts";
import { componentName, splitSvg } from "./icon-svg.ts";

// Shared by every component in the file; each Icon only contributes its root attributes and inner markup.
const RUNTIME = `import { createElement } from "react";

function createIcon(root, inner) {
  return function Icon({ size = 24, className, title }) {
    return createElement(
      "svg",
      { ...root, width: size, height: size, className, "aria-hidden": title ? undefined : "true", role: title ? "img" : undefined, "aria-label": title },
      title ? createElement("title", null, title) : null,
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

// SVG attribute names become React prop names: stroke-width -> strokeWidth, xml:space -> xmlSpace.
const reactProp = (name: string) => name.replace(/[-:]([a-z])/g, (_, c: string) => c.toUpperCase());

/** Writes one React component per Icon to outDir/react. */
export function buildReact(icons: LibraryIcon[], outDir: string): void {
  const components = icons.map(({ name, svg }) => {
    const { attributes, inner } = splitSvg(svg);
    const root = Object.fromEntries(attributes.map(([n, v]) => [reactProp(n), v]));
    return { id: componentName(name), root, inner };
  });
  writeSubpath(outDir, "react", {
    "index.js":
      RUNTIME +
      components.map(({ id, root, inner }) => `\nexport const ${id} = /*#__PURE__*/ createIcon(${JSON.stringify(root)}, ${JSON.stringify(inner)});\n`).join(""),
    "index.d.ts": DECLARATIONS + components.map(({ id }) => `export declare const ${id}: IconComponent;\n`).join(""),
  });
}
