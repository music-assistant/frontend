import { api } from "@/plugins/api";
import { isExternalItem } from "@/plugins/api/helpers";
import {
  MediaType,
  Scope,
  type MediaItem,
  type MediaItemTypeOrItemMapping,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";

/** Media types the server keeps a per-user star rating for (the favorites set). */
export const RATABLE_MEDIA_TYPES: ReadonlySet<MediaType> = new Set([
  MediaType.ALBUM,
  MediaType.ARTIST,
  MediaType.AUDIOBOOK,
  MediaType.GENRE,
  MediaType.PLAYLIST,
  MediaType.PODCAST,
  MediaType.RADIO,
  MediaType.TRACK,
]);

/** An item that can hold the signed-in user's own star rating. */
export type RatableItem = Extract<MediaItemTypeOrItemMapping, MediaItem> & {
  metadata: MediaItem["metadata"];
};

export type StarFill = "full" | "half" | "empty";

/** How one of the five stars renders for a rating: full, half or empty. */
export function starFill(
  index: number,
  rating: number | null | undefined,
): StarFill {
  if (!rating) return "empty";
  if (rating >= index + 1) return "full";
  if (rating >= index + 0.5) return "half";
  return "empty";
}

/** A name for the rating for assistive tech, e.g. "4.5 stars". */
export function starRatingLabel(rating: number | null | undefined): string {
  if (!rating) return "No rating";
  return rating % 1 === 0 ? `${rating} stars` : `${rating} stars`;
}

/**
 * The rating to show for an item: the signed-in user's own when they hold one,
 * else the rating the source holds for it.
 */
export function effectiveRating(
  item:
    | {
        metadata?: { rating?: number | null } | null;
        user_rating?: number | null;
      }
    | null
    | undefined,
): number | null {
  if (!item) return null;
  return item.user_rating ?? item.metadata?.rating ?? null;
}

/** Whether the item can hold (and therefore change) a star rating. */
export function canRateItem(
  item: MediaItemTypeOrItemMapping | undefined,
): item is RatableItem {
  return (
    !!item &&
    authManager.hasScope(Scope.LIBRARY_WRITE) &&
    RATABLE_MEDIA_TYPES.has(item.media_type) &&
    "provider_mappings" in item &&
    !isExternalItem(item)
  );
}

/**
 * Set the signed-in user's own star rating on an item, optimistically.
 * Null clears it, falling back to the source rating. Returns whether the
 * optimistic value was applied, so callers can roll back on failure.
 */
export async function setRating(
  item: MediaItemTypeOrItemMapping,
  rating: number | null,
): Promise<boolean> {
  if (!canRateItem(item)) return false;
  const previous = item.user_rating ?? null;
  item.user_rating = rating;
  try {
    await api.setItemRating(item, rating);
    return true;
  } catch {
    item.user_rating = previous;
    return false;
  }
}
