import { isRenamedTag } from "@/helpers/genre_sources";
import type { GenreTag, GenreTagGenre } from "@/plugins/api/interfaces";

const CABLE_MIN_WIDTH = 2.5;
const CABLE_WIDTH_RANGE = 6;
const SELECTED_WIDTH_BONUS = 1.5;
// dots, unlike the long dashes of a selected cable
export const REMOVED_CABLE_DASH = "2 8";
// counts below this never reach full width, so 2 items next to 1 stays a thin cable
const CABLE_FULL_WIDTH_COUNT = 100;
// the theme's chart hues plus four more, one above the cabled cap for a picked one, all at least 2.2:1 on white and 3:1 on the dark card
const TAG_PALETTE = [
  "var(--chart-1)",
  "var(--chart-5)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "#e91e63",
  "#009688",
  "#7986cb",
  "#a1887f",
];

// a flat socket, each jack adds its own border colour
export const JACK_CLASS = "size-4 rounded-full border-2 bg-card";
export const MUTED_JACK_CLASS = "border-[rgba(var(--v-theme-on-surface),0.4)]";
export const LIT_JACK_CLASS = "border-[rgb(var(--v-theme-primary))]";

// one size for every pill in the rotated bay, so both rows line up
export const VERTICAL_PILL_SIZE_CLASS = "h-44 w-10 shrink-0 overflow-hidden";

export interface FanOutGenre {
  genre: GenreTagGenre;
  // items of the shown tags that also resolve to this genre
  count: number;
  tagNames: string[];
}

/** Cable width, log-scaled so one huge tag does not drown the small ones. */
export const cableWidth = function (
  count: number,
  maxCount: number,
  selected = false,
): number {
  const scale = Math.max(maxCount, CABLE_FULL_WIDTH_COUNT);
  const share = Math.log(Math.max(count, 1)) / Math.log(scale);
  const width = CABLE_MIN_WIDTH + CABLE_WIDTH_RANGE * share;
  return selected ? width + SELECTED_WIDTH_BONUS : width;
};

/** The cable colour of the tag in a row, the same on every cable of that tag. */
export const tagColour = (row: number): string =>
  TAG_PALETTE[row % TAG_PALETTE.length];

/** An S-curve between two jacks, horizontal by default and vertical for the rotated bay. */
export const cablePath = function (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  vertical = false,
): string {
  if (vertical) {
    const midY = (y1 + y2) / 2;
    return `M${x1},${y1} C${x1},${midY} ${x2},${midY} ${x2},${y2}`;
  }
  const midX = (x1 + x2) / 2;
  return `M${x1},${y1} C${midX},${y1} ${midX},${y2} ${x2},${y2}`;
};

/**
 * The other genres the tags resolve to, ordered by the barycentre of their
 * tags so the cables cross as little as possible.
 */
export const fanOutGenres = function (
  tags: GenreTag[],
  genreId: number,
): FanOutGenre[] {
  const byGenre = new Map<number, FanOutGenre & { rows: number[] }>();
  tags.forEach((tag, row) => {
    for (const genre of tag.genres) {
      if (genre.genre_id === genreId) continue;
      const entry = byGenre.get(genre.genre_id) ?? {
        genre,
        count: 0,
        tagNames: [],
        rows: [],
      };
      entry.count += tag.count;
      entry.tagNames.push(tag.tag);
      entry.rows.push(row);
      byGenre.set(genre.genre_id, entry);
    }
  });
  const barycentre = (rows: number[]) =>
    rows.reduce((sum, row) => sum + row, 0) / rows.length;
  return [...byGenre.values()]
    .sort((a, b) => barycentre(a.rows) - barycentre(b.rows))
    .map(({ genre, count, tagNames }) => ({ genre, count, tagNames }));
};

export interface BayOverview {
  shown: number;
  byName: number;
  byAlias: number;
}

/**
 * Whether the tag reaches the genre by an alias. The server's `via` decides
 * where the tag lists the genre, the name comparison only stands in otherwise.
 */
export const isAliasTag = function (
  tag: GenreTag,
  genreId: number,
  genreName: string,
): boolean {
  const entry = tag.genres.find((genre) => genre.genre_id === genreId);
  return entry ? entry.via === "alias" : isRenamedTag(tag.tag, genreName);
};

/** False for a tag matching by name: the genre's own name always brings it back. */
export const canUnplug = function (tag: GenreTag, genreId: number): boolean {
  return tag.genres.find((genre) => genre.genre_id === genreId)?.via !== "name";
};

/** Whether the source genre is the name of a genre, so moving it would merge genres. */
export const isGenreName = function (tag: GenreTag): boolean {
  return tag.genres.some((genre) => genre.via === "name");
};

const excludedTotal = ({ excluded }: GenreTag): number =>
  excluded.track + excluded.album + excluded.artist;

/** The items carrying the source genre that are still in the requested genre. */
export const inGenreCount = (tag: GenreTag): number =>
  tag.count - excludedTotal(tag);

/** Whether every item carrying the source genre was removed from this genre. */
export const isRemovedTag = function (tag: GenreTag): boolean {
  return inGenreCount(tag) <= 0 && excludedTotal(tag) > 0;
};

/**
 * The source genres that get a pill of their own: the first `cap` and the pinned
 * one. A rest of one is shown too rather than folded away on its own.
 */
export const splitOverflow = function (
  tags: GenreTag[],
  cap: number,
  pinnedId: string | null,
  total = tags.length,
): { visible: GenreTag[]; hidden: number } {
  if (total <= cap + 1) return { visible: tags, hidden: 0 };
  const visible = tags.slice(0, cap);
  const pinned = tags.slice(cap).find((tag) => tag.tag === pinnedId);
  if (pinned) visible.push(pinned);
  const hidden = total - visible.length;
  return hidden === 1 ? { visible: tags, hidden: 0 } : { visible, hidden };
};

/** How many of the shown tags match the genre by name and by alias. */
export const bayOverview = function (
  tags: GenreTag[],
  genreId: number,
  genreName: string,
): BayOverview {
  const byAlias = tags.filter((tag) =>
    isAliasTag(tag, genreId, genreName),
  ).length;
  return { shown: tags.length, byName: tags.length - byAlias, byAlias };
};
