import {
  DISCOVER_BROWSE_SCHEME,
  DISCOVER_ROW_FILTERS_SUFFIX,
} from "./discover_browse";
import type { RouteLocationRaw } from "vue-router";

/**
 * A browse path without the filters a Discover row path may end in, as in
 * `discover://recs/recently_added_albums?providers=a,b`: the path the server
 * lists the row's folder under.
 *
 * @param path - A browse path.
 */
export function browsePathWithoutFilters(path: string): string {
  if (!path.startsWith(`${DISCOVER_BROWSE_SCHEME}://`)) return path;
  return path.replace(DISCOVER_ROW_FILTERS_SUFFIX, "");
}

/**
 * The browse path of a folder's parent: the provider's root for a top-level folder,
 * and `root` (the list of providers) for a provider's root itself.
 *
 * A Discover row is a single level under its provider, so its parent is the
 * provider's level even when the row id carries slashes of its own.
 *
 * @param path - A browse path, e.g. `filesystem_local--abc://Rock/Classic`.
 */
export function parentBrowsePath(path: string): string {
  path = browsePathWithoutFilters(path);
  const separatorIndex = path.indexOf("://");
  const prefixLength = separatorIndex < 0 ? 0 : separatorIndex + 3;
  const subPath = path.slice(prefixLength);
  // a provider's own level is listed at the browse root
  if (!subPath) return "root";
  if (path.slice(0, separatorIndex) === DISCOVER_BROWSE_SCHEME) {
    const { rowProvider, rowId } = splitDiscoverPath(subPath);
    if (!rowProvider) return "root";
    return path.slice(0, prefixLength) + (rowId ? rowProvider : "");
  }
  return (
    path.slice(0, prefixLength) + subPath.split("/").slice(0, -1).join("/")
  );
}

/**
 * The route that lists a browse path. The root, which the server names `root`,
 * is the browse view itself.
 *
 * @param path - A browse path.
 */
export function browseRoute(path: string): RouteLocationRaw {
  return path === "root"
    ? { name: "browse" }
    : { name: "browse", query: { path } };
}

/** What a breadcrumb level of a browse path stands for. */
export type BrowsePathLevelKind = "scheme" | "provider" | "folder" | "row";

/** One breadcrumb level of a browse path. */
export interface BrowsePathLevel {
  /** What the level stands for: the scheme, a provider, a folder or a Discover row. */
  kind: BrowsePathLevelKind;
  /** The browse path that lists this level. */
  path: string;
  /** The folder name, provider instance id or row id the level stands for. */
  segment: string;
  /** The provider part of the path, empty when the path carries none. */
  provider: string;
}

/**
 * Split a browse path into the levels its breadcrumb shows.
 *
 * A regular path reads as `<provider>://<folder>/<folder>`, one level per folder.
 * A Discover path reads as `discover://<provider>/<row id>`, where everything after
 * the provider is the row id, slashes and all.
 *
 * @param path - The browse path, e.g. `deezer--abc://albums` or `discover://recs/row`.
 * @returns The levels, outermost first; empty for a path without a provider.
 */
export const browsePathLevels = (path: string): BrowsePathLevel[] => {
  path = browsePathWithoutFilters(path);
  // only the first delimiter ends the provider, a Discover row id may carry one too
  const separatorIndex = path.indexOf("://");
  const provider = separatorIndex < 0 ? "" : path.slice(0, separatorIndex);
  const folderPart = separatorIndex < 0 ? path : path.slice(separatorIndex + 3);
  if (!provider) {
    // a path without a provider reads as a plain folder tree
    const segments = folderPart.split("/").filter(Boolean);
    return segments.map((segment, index) => ({
      kind: "folder" as const,
      path: segments.slice(0, index + 1).join("/"),
      segment,
      provider,
    }));
  }

  const prefix = `${provider}://`;
  if (provider === DISCOVER_BROWSE_SCHEME) {
    const levels: BrowsePathLevel[] = [
      { kind: "scheme", path: prefix, segment: provider, provider },
    ];
    const { rowProvider, rowId } = splitDiscoverPath(folderPart);
    if (!rowProvider) return levels;
    levels.push({
      kind: "provider",
      path: `${prefix}${rowProvider}`,
      segment: rowProvider,
      provider,
    });
    if (rowId) {
      levels.push({
        kind: "row",
        path: `${prefix}${rowProvider}/${rowId}`,
        segment: rowId,
        provider,
      });
    }
    return levels;
  }

  const levels: BrowsePathLevel[] = [
    { kind: "provider", path: prefix, segment: provider, provider },
  ];
  const folders = folderPart.split("/").filter(Boolean);
  folders.forEach((segment, index) => {
    levels.push({
      kind: "folder",
      path: prefix + folders.slice(0, index + 1).join("/"),
      segment,
      provider,
    });
  });
  return levels;
};

/**
 * Split the part of a Discover path after `discover://` into its provider and row id.
 *
 * Only the first slash ends the provider: the row id is everything after it, verbatim,
 * so it matches the id the server lists the row under.
 *
 * @param subPath - The path after the scheme, e.g. `ytmusic--abc/mixes/for you`.
 */
function splitDiscoverPath(subPath: string): {
  rowProvider: string;
  rowId: string;
} {
  const slashIndex = subPath.indexOf("/");
  if (slashIndex < 0) return { rowProvider: subPath, rowId: "" };
  return {
    rowProvider: subPath.slice(0, slashIndex),
    rowId: subPath.slice(slashIndex + 1),
  };
}

/** How a breadcrumb level looks up its name. */
export interface BrowseLevelNames {
  /** The name of the Discover scheme level. */
  discover: string;
  /** The name of a folder the server listed under this browse path, if known. */
  folderName: (path: string) => string | undefined;
  /** The name of a provider instance, or the id itself for an unknown provider. */
  providerName: (providerId: string) => string;
}

/**
 * The name a breadcrumb shows for a level of a browse path.
 *
 * A provider level shows the provider's name. A level that stands for no
 * provider, such as `live_sources://`, is named as the server listed its folder.
 * Any other level shows the path segment it came from.
 *
 * @param level - The level, from {@link browsePathLevels}.
 * @param names - Where the names come from.
 */
export function browseLevelTitle(
  level: BrowsePathLevel,
  names: BrowseLevelNames,
): string {
  if (level.kind === "scheme") return names.discover;
  if (level.kind === "provider") {
    const providerName = names.providerName(level.segment);
    // an unknown provider id comes back unchanged
    if (providerName !== level.segment) return providerName;
    return names.folderName(level.path) ?? providerName;
  }
  if (level.kind === "row")
    return names.folderName(level.path) ?? level.segment;
  return level.segment;
}
