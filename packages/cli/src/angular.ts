import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { splitSvg } from "./icon-svg.ts";

export interface LibraryIcon {
  name: string;
  svg: string;
}

const PACKAGE_ROOT = join(import.meta.dirname, "..");

/** "arrow-up" -> "IconArrowUp"; always prefixed, so digits and reserved words need no special case. */
export function componentName(iconName: string): string {
  return "Icon" + iconName.split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join("");
}

// Angular template syntax treats @, { and } specially; as character references they are plain text. <style> and <script>
// are raw text, where references are not decoded, so they are left alone.
const escapeInner = (inner: string) =>
  inner.replace(/(<(style|script)\b[^>]*>[\s\S]*?<\/\2\s*>)|[@{}]/gi, (match, raw?: string) =>
    raw ? match : `&#${match.charCodeAt(0)};`,
  );

function componentSource({ name, svg }: LibraryIcon): string {
  const { attributes, inner } = splitSvg(svg);
  const rootAttributes = attributes.map(([n, v]) => `${n}="${v}"`).join(" ");
  const template =
    `<svg ${rootAttributes} [attr.width]="size" [attr.height]="size" [attr.class]="className || null" ` +
    `[attr.aria-hidden]="title ? null : 'true'" [attr.role]="title ? 'img' : null" [attr.aria-label]="title || null">` +
    `@if (title) {<title>{{ title }}</title>}<g ngNonBindable>${escapeInner(inner)}</g></svg>`;
  return `import { Component, Input } from "@angular/core";

@Component({
  selector: ${JSON.stringify(`iconic-${name}`)},
  standalone: true,
  template: ${JSON.stringify(template)},
  // the title input must not also stay on the host element as a tooltip-producing attribute
  host: { "[attr.title]": "null" },
})
export class ${componentName(name)} {
  @Input() size: number | string = 24;
  @Input() className?: string;
  @Input() title?: string;
}
`;
}

function ngPackagrBin(): string {
  const require = createRequire(import.meta.url);
  const dir = join(require.resolve("ng-packagr"), "..", "..");
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  return join(dir, typeof pkg.bin === "string" ? pkg.bin : pkg.bin["ng-packagr"]);
}

/** Compiles one standalone Angular component per Icon with ng-packagr and writes them to outDir/angular. */
export function buildAngular(icons: LibraryIcon[], outDir: string): void {
  // Built inside this package so @angular/* resolves from its node_modules, wherever outDir is. Not under
  // node_modules itself: ng-packagr's typings bundler treats every file below a node_modules path as external.
  const cache = join(PACKAGE_ROOT, ".angular-build");
  mkdirSync(cache, { recursive: true });
  const work = mkdtempSync(join(cache, "iconic-angular-"));
  try {
    mkdirSync(join(work, "src"));
    for (const icon of icons) writeFileSync(join(work, "src", `${icon.name}.ts`), componentSource(icon));
    writeFileSync(
      join(work, "src", "public-api.ts"),
      icons.map(({ name }) => `export { ${componentName(name)} } from "./${name}";\n`).join("") || "export {};\n",
    );
    const writeJson = (file: string, data: unknown) => writeFileSync(join(work, file), JSON.stringify(data, null, 2));
    writeJson("package.json", { name: "iconic-angular", version: "0.0.0", peerDependencies: { "@angular/core": ">=17" } });
    writeJson("ng-package.json", { dest: "dist", lib: { entryFile: "src/public-api.ts", flatModuleFile: "iconic-angular" } });
    writeJson("tsconfig.lib.json", {
      compilerOptions: {
        target: "ES2022",
        module: "ES2022",
        moduleResolution: "bundler",
        strict: true,
        declaration: true,
        experimentalDecorators: true,
        useDefineForClassFields: false,
        importHelpers: true,
        skipLibCheck: true,
      },
      angularCompilerOptions: { strictTemplates: true, compilationMode: "partial" },
    });

    const ngPackagr = spawnSync(process.execPath, [ngPackagrBin(), "-p", "ng-package.json", "-c", "tsconfig.lib.json"], { cwd: work, encoding: "utf8" });
    if (ngPackagr.status !== 0) throw new Error(`ng-packagr failed:\n${ngPackagr.stdout}${ngPackagr.stderr}`);

    const target = join(outDir, "angular");
    rmSync(target, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });
    cpSync(join(work, "dist"), target, { recursive: true });
    // ng-packagr adds its own package.json; the Package's root package.json and exports map are the only ones that count.
    rmSync(join(target, "package.json"));
    rmSync(join(target, ".npmignore"), { force: true });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
