import type { RecommendationFolder } from "@/plugins/api/interfaces";
import type { RouteLocationRaw } from "vue-router";

import { DISCOVER_BROWSE_SCHEME } from "@/helpers/discover_browse";

type RowRef = Pick<RecommendationFolder, "provider" | "item_id">;

// The filters of a Discover row, which its full listing keeps.
export interface RowFilters {
  // the provider instances to keep items of, all when left out
  providers?: string[];
  hidePlayed?: boolean;
  includeNextInCollection?: boolean;
}

export const rowBrowsePath = (
  folder: RowRef,
  filters: RowFilters = {},
): string => {
  const path = `${DISCOVER_BROWSE_SCHEME}://${folder.provider}/${folder.item_id}`;
  const params: string[] = [];
  if (filters.providers) {
    const ids = filters.providers.map((id) => encodeURIComponent(id));
    params.push(`providers=${ids.join(",")}`);
  }
  if (filters.hidePlayed) params.push("hide_played=true");
  if (filters.includeNextInCollection) {
    params.push("include_next_in_collection=true");
  }
  return params.length ? `${path}?${params.join("&")}` : path;
};

// The Browse page listing all items of a Discover row, filtered as the row is.
export const rowBrowseRoute = (
  folder: RowRef,
  filters: RowFilters = {},
): RouteLocationRaw => ({
  name: "browse",
  query: { path: rowBrowsePath(folder, filters) },
});

// A row's "View all" link: none while editing, nor once the row turned out
// empty, since its full listing would be empty too. A row still loading
// (`items` undefined) keeps its link.
export const rowViewAllRoute = (
  folder: RowRef,
  items: readonly unknown[] | undefined,
  filters: RowFilters,
  editMode: boolean,
): RouteLocationRaw | undefined =>
  editMode || items?.length === 0 ? undefined : rowBrowseRoute(folder, filters);

type NamedRow = Pick<RecommendationFolder, "uri" | "name">;

// Whether another of the given rows has the same title, so the title alone
// does not say which row a link opens.
export const rowTitleIsShared = (
  row: NamedRow,
  rows: readonly NamedRow[],
): boolean =>
  rows.some((other) => other.uri !== row.uri && other.name === row.name);
