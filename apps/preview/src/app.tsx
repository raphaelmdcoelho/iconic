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
  const sample = visible[0] ?? icons[0];

  return (
    <div className="app" data-theme={theme}>
      <header>
        <h1>Iconic</h1>
        <button type="button" aria-label="Toggle theme" onClick={() => change({ theme: theme === "light" ? "dark" : "light" })}>
          {theme === "light" ? "Dark" : "Light"}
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
              <input type="range" aria-label="Size" min={16} max={96} value={size} onChange={(e) => change({ size: Number(e.target.value) })} />
              {size}px
            </label>
            <label>
              Color
              <input type="color" aria-label="Color" value={color} onChange={(e) => change({ color: e.target.value })} />
            </label>
          </div>

          <div className="tags">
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
                <li key={icon.name} data-icon={icon.name}>
                  <Glyph icon={icon} size={size} color={color} />
                  <span className="name">{icon.name}</span>
                  {icon.set && <span className="set">{icon.set}</span>}
                </li>
              ))}
            </ul>
          )}

          {sample && (
            <section aria-label="In context" className="samples">
              <h2>In context</h2>
              <button type="button" className="sample-button" data-sample="button">
                <Glyph icon={sample} size={16} color="currentColor" />
                {sample.name}
              </button>
              <nav data-sample="nav">
                {visible.slice(0, 4).map((icon) => (
                  <a key={icon.name} href={`#${icon.name}`}>
                    <Glyph icon={icon} size={20} color="currentColor" />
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
