/**
 * The slice of an item the favorite date needs. Structural (rather than
 * MediaItem) because table rows carry the MediaItemType union, whose
 * BrowseFolder member has no favorite state.
 */
export interface FavoriteDateItem {
  favorite?: boolean | null;
  date_favorited?: string | null;
}

/**
 * A liked item's favorite date as a short locale date ("27 Nov 2026"), for
 * hero facts and the track table's favorite-date column. Undefined when the
 * item is not liked by the signed-in user or carries no date, which is how
 * provider items and unliked items read.
 */
export function favoriteDateLabel(
  item: FavoriteDateItem,
  locale?: string,
): string | undefined {
  if (item.favorite !== true) return undefined;
  return formatFavoriteDate(item.date_favorited, locale);
}

/** An ISO timestamp as a short locale date; undefined for missing/invalid input. */
export function formatFavoriteDate(
  value: string | null | undefined,
  locale?: string,
): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
