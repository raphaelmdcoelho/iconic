import { existsSync, readFileSync } from "node:fs";
import type { ManifestEntry } from "./library.ts";

const VERSION = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/;

/** Throws unless `version` looks like 1.2.3 (a -rc.1 style suffix is allowed). */
export function parseVersion(version: string): { major: number; minor: number; patch: number; prerelease: boolean } {
  const match = version.match(VERSION);
  if (!match) throw new Error(`"${version}" is not a version like 1.2.3`);
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), prerelease: match[4] !== undefined };
}

/**
 * An Alias lives for one minor cycle. A rename is a major bump, so an Alias made when the Package was at
 * major M ships through M+1.0.x and is gone from M+1.1.0 (a release candidate of M+1.1.0 still has it).
 */
export function aliasIsLive(since: string, packageVersion: string): boolean {
  const { major, minor, patch, prerelease } = parseVersion(packageVersion);
  const cutoffMajor = parseVersion(since).major + 1;
  return major < cutoffMajor || (major === cutoffMajor && (minor === 0 || (minor === 1 && patch === 0 && prerelease)));
}

/** The Aliases of an Icon that the Package built at `packageVersion` still exports. */
export const liveAliases = (icon: ManifestEntry, packageVersion: string) =>
  (icon.aliases ?? []).filter(({ since }) => aliasIsLive(since, packageVersion));

/** The "version" of a package.json, or null when the file does not exist. */
export function readPackageVersion(packageJson: string): string | null {
  if (!existsSync(packageJson)) return null;
  const { version } = JSON.parse(readFileSync(packageJson, "utf8"));
  if (typeof version !== "string") throw new Error(`${packageJson} has no "version"`);
  parseVersion(version);
  return version;
}
