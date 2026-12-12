# Iconic

A personal icon library: icons are imported, organized, previewed and distributed as a versioned package consumed by the owner's own apps.

## Language

**Icon**:
A single 24x24 SVG image with a unique kebab-case name.
_Avoid_: Glyph, asset, image

**Source SVG**:
The SVG file as imported, typically generated in ChatGPT, before normalization.
_Avoid_: Original, raw icon

**Tag**:
A free-form label attached to an Icon to make it searchable.
_Avoid_: Category, keyword

**Set**:
A named group of Icons that share a visual style or purpose (for example "Outline" or "Brand").
_Avoid_: Collection, pack, folder

**Library**:
The full collection of Icons, Sets and Tags managed by this project.
_Avoid_: Catalog, repository

**Preview**:
The searchable view of the Library showing Icons at adjustable size and color, in light and dark, and in context.
_Avoid_: Gallery, showcase

**Package**:
The versioned, installable artifact that delivers the Library to consuming apps, containing raw SVGs plus React and Angular components.
_Avoid_: Bundle, release

**Consumer**:
An app of the owner that installs the Package and uses its Icons.
_Avoid_: Client, host app

**Multicolor**:
A flag on an Icon meaning it keeps its own literal colors instead of inheriting the text color.
_Avoid_: Colored, brand icon

**Alias**:
A deprecated former name of an Icon that still resolves for one minor cycle after a rename.
_Avoid_: Redirect, legacy name

**Manifest**:
The single `icons.json` file listing every Icon's name, Set, Tags, multicolor flag and Aliases.
_Avoid_: Index, registry
