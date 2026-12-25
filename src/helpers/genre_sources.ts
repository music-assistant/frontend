import type {
  Genre,
  GenreSource,
  GenreTagMediaCounts,
} from "@/plugins/api/interfaces";
import { MediaType } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";

const SOURCE_SEPARATOR = " · ";
const COUNT_SEPARATOR = ", ";

export const COUNT_LABEL_KEYS: Record<keyof GenreTagMediaCounts, string> = {
  track: "n_tracks",
  album: "genre_manage.n_albums",
  artist: "genre_manage.n_artists",
};

const DERIVED_LABEL_KEYS: Partial<Record<MediaType, string>> = {
  [MediaType.TRACK]: "genre_manage.source_from_album",
  [MediaType.ALBUM]: "genre_manage.source_from_tracks",
};
const DERIVED_LABEL_FALLBACK_KEY = "genre_manage.source_from_items";

// close to the server's create_safe_string: "Hip-Hop" names the genre "hip hop"
const normaliseTag = (tag: string) =>
  tag.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Whether a tag only reaches the genre through renaming, not by its own name. */
export const isRenamedTag = (tag: string, genreName: string): boolean =>
  normaliseTag(tag) !== normaliseTag(genreName);

/** The source of a genre on one item, or undefined when the server named none. */
export const findGenreSource = function (
  sources: GenreSource[],
  genre: Genre,
): GenreSource | undefined {
  return sources.find((source) => String(source.genre_id) === genre.item_id);
};

/** The tags of a source that map to the genre as an alias, not by its own name. */
export const aliasTagsOfSource = function (
  source: GenreSource | undefined,
  genre: Genre,
): string[] {
  const genreName = normaliseTag(genre.name);
  return (source?.tags ?? []).filter((tag) => normaliseTag(tag) !== genreName);
};

/** One line saying why an item carries a genre, empty when unknown. */
export const genreSourceText = function (
  source: GenreSource | undefined,
  mediaType: MediaType,
): string {
  if (!source) return "";
  const parts: string[] = [];
  if (source.tags.length)
    parts.push(
      $t(
        "genre_manage.source_tags",
        { tags: source.tags.join(COUNT_SEPARATOR), count: source.tags.length },
        source.tags.length,
      ),
    );
  if (source.is_manual) parts.push($t("genre_manage.source_manual"));
  if (source.is_derived)
    parts.push($t(DERIVED_LABEL_KEYS[mediaType] ?? DERIVED_LABEL_FALLBACK_KEY));
  return parts.join(SOURCE_SEPARATOR);
};

/** "2 tracks, 1 album": the non-zero counts of a media counts record. */
export const formatMediaCounts = function (
  counts: GenreTagMediaCounts,
): string {
  return (Object.keys(COUNT_LABEL_KEYS) as (keyof GenreTagMediaCounts)[])
    .filter((key) => counts[key] > 0)
    .map((key) =>
      $t(COUNT_LABEL_KEYS[key], { count: counts[key] }, counts[key]),
    )
    .join(COUNT_SEPARATOR);
};
