import { getCustomImage } from "@/helpers/customImage";
import { getMediaTypeIcon } from "@/helpers/media_type_icon";
import { getImageThumbForItem } from "@/helpers/utils";
import {
  ImageType,
  type ItemMapping,
  type MediaItemType,
  MediaType,
} from "@/plugins/api/interfaces";
import type { Component } from "vue";

type AnyItem = MediaItemType | ItemMapping;

// Items without artwork (and genres, whose images are icons) use the MA
// banner artwork as background (matches the "Browse by genre" tiles on the
// home screen). Exported so non-media cards (e.g. AI Radio shows) can use
// the same fallback treatment.
export const bannerArtwork = new URL(
  "@/assets/logo/banner-no-logo.webp",
  import.meta.url,
).href;

export const bannerBackground = `url("${bannerArtwork}") center / cover no-repeat`;

/** Flat tile background for art that should not sit on the banner. */
export const placeholderBackground =
  "color-mix(in srgb, var(--foreground) 8%, transparent)";

/**
 * Resolve the real cover-art URL for a media item, falling back to the MA
 * banner artwork when no artwork is available.
 */
export function itemArtwork(
  item: AnyItem,
  size = 320,
  preferFanart = false,
): {
  image: string | undefined;
  gradient: string;
  placeholderIcon?: Component;
} {
  // When requested, prefer wide fanart for the background and fall back to the
  // regular thumbnail art (which itself falls back to landscape) when none.
  const image = preferFanart
    ? (getImageThumbForItem(item, ImageType.FANART, size) ??
      getImageThumbForItem(item, ImageType.THUMB, size))
    : getImageThumbForItem(item, ImageType.THUMB, size);
  if (!image) return placeholderArtwork(item);

  return {
    image,
    gradient: usesGenreIconTreatment(item)
      ? bannerBackground
      : placeholderBackground,
  };
}

/**
 * Whether an item is a genre shown as an icon over the banner. Genres
 * normally are (their images are icons), unless the user uploaded a custom
 * image, which is real cover art.
 */
export function usesGenreIconTreatment(item: AnyItem): boolean {
  return (
    item.media_type === MediaType.GENRE &&
    !("metadata" in item && getCustomImage(item))
  );
}

/**
 * The look of an item whose artwork can not be shown: the banner background,
 * with the menu icon of its media type over it. Use it when the real
 * artwork turns out to be unloadable.
 */
export function placeholderArtwork(item: AnyItem): {
  image: undefined;
  gradient: string;
  placeholderIcon?: Component;
} {
  return {
    image: undefined,
    gradient: bannerBackground,
    placeholderIcon: getMediaTypeIcon(item.media_type),
  };
}
