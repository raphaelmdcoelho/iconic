export interface SvgParts {
  /** Root <svg> attributes worth keeping on a component; width, height and xmlns are the component's job. */
  attributes: [name: string, value: string][];
  /** Everything between <svg ...> and </svg>. */
  inner: string;
}

/** Splits a normalized Icon file into its root attributes and inner markup. */
export function splitSvg(svg: string): SvgParts {
  const match = svg.trim().match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>$/);
  if (!match) throw new Error("Icon is not a single <svg> element");
  const attributes = [...match[1].matchAll(/([^\s=]+)="([^"]*)"/g)]
    .map(([, name, value]) => [name, value] as [string, string])
    .filter(([name]) => !/^(xmlns(:.*)?|width|height)$/.test(name));
  return { attributes, inner: match[2] };
}
