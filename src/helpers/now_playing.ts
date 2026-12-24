// shared navigation for the item a player is playing, so the player bar, the
// full screen player and the move or join offer land in the same place
import { useCommandCenter } from "@/composables/useCommandCenter";
import { openExternalItem } from "@/helpers/open_external_item";
import api from "@/plugins/api";
import { isExternalItem, resolvePlayerQueue } from "@/plugins/api/helpers";
import { MediaType, type Player } from "@/plugins/api/interfaces";
import router from "@/plugins/router";
import { store } from "@/plugins/store";

const { open: openCommandCenter } = useCommandCenter();

// media types whose details route is named after the type
const DETAILS_MEDIA_TYPES = new Set<MediaType>([
  MediaType.TRACK,
  MediaType.AUDIOBOOK,
  MediaType.PODCAST_EPISODE,
]);

/** Opens the detail page of the item the active player is playing. */
export const openCurrentTrackDetails = function () {
  return openPlayerTrackDetails(store.activePlayer);
};

/** Opens the detail page of the artist the active player is playing. */
export const openCurrentArtistDetails = function () {
  return openPlayerArtistDetails(store.activePlayer);
};

/**
 * Opens the detail page of the track, audiobook or episode the player is
 * playing.
 *
 * A track the library does not hold - a radio stream, or a provider item played
 * straight through - is looked up by name first, and falls back to the command
 * center when the library has nothing matching it.
 */
export const openPlayerTrackDetails = async function (player?: Player) {
  const currentMedia = player?.current_media;
  if (!currentMedia) return;

  // Try to get the item from the full media item (for library items)
  const queue = resolvePlayerQueue(player);
  const mediaItem = queue?.active ? queue.current_item?.media_item : undefined;

  if (mediaItem && DETAILS_MEDIA_TYPES.has(mediaItem.media_type)) {
    // Navigate directly to the detail page
    store.showFullscreenPlayer = false;
    if (isExternalItem(mediaItem)) return openExternalItem(mediaItem);
    router.push({
      name: mediaItem.media_type,
      params: {
        itemId: mediaItem.item_id,
        provider: mediaItem.provider,
      },
    });
    return;
  }

  // Radio or non-library item - try to find in library first
  const searchTerm = currentMedia.artist
    ? `${currentMedia.artist} - ${currentMedia.title}`
    : currentMedia.title || "";

  try {
    const results = await api.getLibraryTracks(
      undefined, // favorite
      searchTerm, // search
      5, // limit - get a few results to find best match
      undefined,
      undefined,
      undefined,
      undefined, // provider
    );

    if (results.length > 0) {
      // Try to find best match by comparing artist and title
      let bestMatch = results[0];

      if (currentMedia.artist && currentMedia.title) {
        const exactMatch = results.find(
          (track) =>
            track.name.toLowerCase() === currentMedia.title!.toLowerCase() &&
            track.artists.some(
              (artist) =>
                artist.name.toLowerCase() ===
                currentMedia.artist!.toLowerCase(),
            ),
        );
        if (exactMatch) {
          bestMatch = exactMatch;
        }
      }

      // Found in library! Navigate to it
      store.showFullscreenPlayer = false;
      router.push({
        name: "track",
        params: {
          itemId: bestMatch.item_id,
          provider: bestMatch.provider,
        },
      });
      return;
    }
  } catch (error) {
    console.error("Error searching library for track:", error);
  }

  // Not found in library - hand the term to the command center
  store.showFullscreenPlayer = false;
  openCommandCenter({ query: searchTerm });
};

/**
 * Opens the detail page of the artist the player is playing, or of the podcast
 * of the episode it plays.
 *
 * An artist the library does not hold is looked up by name first, and falls
 * back to the command center when the library has nothing matching it.
 */
export const openPlayerArtistDetails = async function (player?: Player) {
  const currentMedia = player?.current_media;
  if (!currentMedia?.artist) return;

  // Try to get the artist from the full media item (for library items)
  const queue = resolvePlayerQueue(player);
  const mediaItem = queue?.active ? queue.current_item?.media_item : undefined;

  if (mediaItem && "podcast" in mediaItem) {
    store.showFullscreenPlayer = false;
    if (isExternalItem(mediaItem.podcast)) {
      return openExternalItem(mediaItem.podcast);
    }
    router.push({
      name: "podcast",
      params: {
        itemId: mediaItem.podcast.item_id,
        provider: mediaItem.podcast.provider,
      },
    });
  } else if (
    mediaItem &&
    "artists" in mediaItem &&
    mediaItem.artists &&
    mediaItem.artists.length > 0
  ) {
    // Navigate directly to artist detail page
    store.showFullscreenPlayer = false;
    if (isExternalItem(mediaItem.artists[0])) {
      return openExternalItem(mediaItem.artists[0]);
    }
    router.push({
      name: "artist",
      params: {
        itemId: mediaItem.artists[0].item_id,
        provider: mediaItem.artists[0].provider,
      },
    });
  } else {
    // Radio or non-library item - try to find in library first
    try {
      const results = await api.getLibraryArtists(
        undefined, // favorite
        currentMedia.artist, // search
        5, // limit
        undefined,
        undefined,
        undefined,
        undefined, // genre_ids
      );

      if (results.length > 0) {
        // Try to find exact match by name
        let bestMatch = results[0];

        const exactMatch = results.find(
          (artist) =>
            artist.name.toLowerCase() === currentMedia.artist!.toLowerCase(),
        );
        if (exactMatch) {
          bestMatch = exactMatch;
        }

        // Found in library! Navigate to it
        store.showFullscreenPlayer = false;
        router.push({
          name: "artist",
          params: {
            itemId: bestMatch.item_id,
            provider: bestMatch.provider,
          },
        });
        return;
      }
    } catch (error) {
      console.error("Error searching library for artist:", error);
    }

    // Not found in library - fall back to the command center
    store.showFullscreenPlayer = false;
    openCommandCenter({ query: currentMedia.artist });
  }
};
