export interface LibraryIcon {
  name: string;
  svg: string;
  /** Set on an Alias: the name of the Icon it was renamed to. Its exports carry a deprecation notice. */
  deprecatedFor?: string;
}

export interface SvgParts {
  /** Root <svg> attributes worth keeping on a component; the component owns size, class and accessibility, and xmlns is implied. */
  attributes: [name: string, value: string][];
  /** Everything between <svg ...> and </svg>. */
  inner: string;
}

// The normalizer only ever writes double-quoted attributes with plain XML names, so anything else is a hand edit and is refused.
const ROOT = /^<svg((?:\s+[A-Za-z_][\w.:-]*="[^"]*")*)\s*>([\s\S]*)<\/svg>$/;
const OWNED_BY_COMPONENT = /^(xmlns(:.*)?|width|height|class|role|aria-.*)$/;

/** Splits a normalized Icon file into its root attributes and inner markup; throws on a root tag it cannot read safely. */
export function splitSvg(svg: string): SvgParts {
  const match = svg.trim().match(ROOT);
  if (!match) throw new Error(`Icon root ${svg.trim().match(/^<svg[^]*?>/)?.[0] ?? "tag"} is not a plain <svg> with double-quoted attributes`);
  const attributes = [...match[1].matchAll(/([^\s=]+)="([^"]*)"/g)]
    .map(([, name, value]) => [name, value] as [string, string])
    .filter(([name]) => !OWNED_BY_COMPONENT.test(name));
  const unsafe = attributes.find(([, value]) => /[{}@]/.test(value));
  if (unsafe) throw new Error(`Icon root attribute ${unsafe[0]} contains {, } or @, which template syntax could misread`);
  return { attributes, inner: match[2] };
}

/** "arrow-up" -> "IconArrowUp"; always prefixed, so digits and reserved words need no special case. */
export function componentName(iconName: string): string {
  return "Icon" + iconName.split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join("");
}

/** The JSDoc line that marks an Alias's export deprecated, or "" for an Icon; `identify` names the new Icon as the Consumer sees it. */
export function deprecation(deprecatedFor: string | undefined, identify: (iconName: string) => string): string {
  return deprecatedFor ? `/** @deprecated Renamed to ${identify(deprecatedFor)} */\n` : "";
}
