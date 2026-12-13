import { useState } from "react";

export interface PreviewIcon {
  name: string;
  set?: string;
  tags: string[];
  aliases: string[];
  multicolor?: boolean;
  /** The Icon's normalized SVG file, exactly as the Library holds it. */
  svg: string;
}

export interface Controls {
  query: string;
  set: string;
  tag: string;
  size: number;
  color: string;
  theme: "light" | "dark";
}

const DEFAULTS: Controls = { query: "", set: "", tag: "", size: 32, color: "#1f2937", theme: "light" };

/** The Icons that match a search (name, Tag or Alias, any letter case) and the Set and Tag filters. */
/** The Alias a search matched when the search matched no current name or Tag, so a tile can explain itself. */
export function matchedAlias(icon: PreviewIcon, query: string): string | undefined {
  const needle = query.trim().toLowerCase();
  if (!needle || [icon.name, ...icon.tags].some((text) => text.toLowerCase().includes(needle))) return undefined;
  return icon.aliases.find((alias) => alias.toLowerCase().includes(needle));
}

export function filterIcons(icons: PreviewIcon[], { query, set, tag }: Pick<Controls, "query" | "set" | "tag">): PreviewIcon[] {
  const needle = query.trim().toLowerCase();
  return icons.filter(
    (icon) =>
      (!set || icon.set === set) &&
      (!tag || icon.tags.includes(tag)) &&
      (!needle || [icon.name, ...icon.tags, ...icon.aliases].some((text) => text.toLowerCase().includes(needle))),
  );
}

const unique = (values: (string | undefined)[]) => [...new Set(values.filter((value): value is string => !!value))].sort();

function Glyph({ icon, size, color }: { icon: PreviewIcon; size: number; color: string }) {
  return (
    <span
      className="glyph"
      aria-hidden="true"
      data-multicolor={icon.multicolor ? "true" : undefined}
      style={{ width: `${size}px`, height: `${size}px`, color }}
      // the Library's own SVG, validated when it was imported and never built from user input
      dangerouslySetInnerHTML={{ __html: icon.svg }}
    />
  );
}

export function App({ icons, initial = {} }: { icons: PreviewIcon[]; initial?: Partial<Controls> }) {
  const [controls, setControls] = useState<Controls>({ ...DEFAULTS, ...initial });
  const change = (patch: Partial<Controls>) => setControls((current) => ({ ...current, ...patch }));
  const { query, set, tag, size, color, theme } = controls;
  const visible = filterIcons(icons, controls);
  const sets = unique(icons.map((icon) => icon.set));
  const tags = unique(icons.flatMap((icon) => icon.tags));
  // the samples show the Library in use, so they stay put while a filter narrows the grid
  const featured = icons[0];

  return (
    <div className="app" data-theme={theme}>
      <header>
        <h1>Iconic</h1>
        <button type="button" data-theme-toggle aria-pressed={theme === "dark"} onClick={() => change({ theme: theme === "light" ? "dark" : "light" })}>
          Dark theme
        </button>
      </header>

      {icons.length === 0 ? (
        <p className="empty">No icons yet. Add one with <code>iconic add</code>.</p>
      ) : (
        <>
          <div className="controls">
            <input type="search" aria-label="Search icons" placeholder="Search by name or tag" value={query} onChange={(e) => change({ query: e.target.value })} />
            <select aria-label="Set" value={set} onChange={(e) => change({ set: e.target.value })}>
              <option value="">All sets</option>
              {sets.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            <label>
              Size
              <input type="range" min={16} max={96} value={size} onChange={(e) => change({ size: Number(e.target.value) })} />
              {size}px
            </label>
            <label>
              Color
              <input type="color" value={color} onChange={(e) => change({ color: e.target.value })} />
            </label>
          </div>

          <div className="tags" role="group" aria-label="Filter by tag">
            {tags.map((name) => (
              <button key={name} type="button" data-tag={name} aria-pressed={tag === name} onClick={() => change({ tag: tag === name ? "" : name })}>
                {name}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <p className="empty">No icons match.</p>
          ) : (
            <ul className="grid">
              {visible.map((icon) => (
                <li key={icon.name} id={icon.name} data-icon={icon.name}>
                  <Glyph icon={icon} size={size} color={color} />
                  <span className="name">{icon.name}</span>
                  {icon.set && <span className="note">{icon.set}</span>}
                  {icon.multicolor && <span className="note">own colors</span>}
                  {matchedAlias(icon, query) && <span className="note">{`was ${matchedAlias(icon, query)}`}</span>}
                </li>
              ))}
            </ul>
          )}

          {featured && (
            <section aria-label="In context" className="samples" style={{ color }}>
              <h2>In context</h2>
              <button type="button" className="sample-button" data-sample="button">
                <Glyph icon={featured} size={size} color="currentColor" />
                {featured.name}
              </button>
              <nav data-sample="nav" aria-label="Sample navigation">
                {icons.slice(0, 4).map((icon) => (
                  <a key={icon.name} href={`#${icon.name}`}>
                    <Glyph icon={icon} size={size} color="currentColor" />
                    {icon.name}
                  </a>
                ))}
              </nav>
            </section>
          )}
        </>
      )}
    </div>
  );
}
