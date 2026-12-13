import { existsSync, readFileSync } from "node:fs";

const parse = (version: string): [number, number, number] => {
  const match = version.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) throw new Error(`"${version}" is not a version like 1.2.3`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};

/**
 * An Alias lives for one minor cycle. A rename is a major bump, so an Alias made when the Package was at
 * major M ships through M+1.0.x and is gone from M+1.1.0.
 */
export function aliasIsLive(since: string, packageVersion: string): boolean {
  const [major, minor] = parse(packageVersion);
  const [sinceMajor] = parse(since);
  return major < sinceMajor + 1 || (major === sinceMajor + 1 && minor === 0);
}

/** The "version" of a package.json, or null when the file does not exist. */
export function readPackageVersion(packageJson: string): string | null {
  if (!existsSync(packageJson)) return null;
  const { version } = JSON.parse(readFileSync(packageJson, "utf8"));
  if (typeof version !== "string") throw new Error(`${packageJson} has no "version"`);
  parse(version);
  return version;
}
