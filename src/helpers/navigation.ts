import {
  AUDIOBOOK_ARTIST_LISTING_ROUTE,
  AUDIOBOOK_ARTIST_ROUTE,
  PLAYLIST_FOLDER_ROUTE,
} from "@/helpers/author_narrator";
import type {
  RouteLocationNormalized,
  RouteLocationRaw,
  Router,
} from "vue-router";

/**
 * Whether there is an earlier in-app view to return to.
 *
 * False only on the view a session started at, reached by a deep link or in a
 * fresh tab. History state outlives a reload, so anything navigated to inside
 * the app keeps its way back.
 */
export function canGoBack(router: Router): boolean {
  return router.options.history.state.back != null;
}

/**
 * Returns to the previous view, or goes to `fallback` when the current view
 * was opened directly and a plain back would strand the user where they are.
 */
export function goBack(router: Router, fallback: RouteLocationRaw): void {
  if (canGoBack(router)) {
    router.back();
    return;
  }
  router.push(fallback);
}

/**
 * Leaves a media details view, back to where the user came from or, when the
 * details view was opened directly, up to the library listing it belongs to.
 */
export function backFromMediaDetails(router: Router): void {
  const routeName = router.currentRoute.value.name?.toString() ?? "";
  goBack(router, { name: LISTING_ROUTES[routeName] ?? "discover" });
}

/**
 * Whether the current view was reached by going back through history rather
 * than by a new navigation: going back lands on an entry that still has the
 * one that was left ahead of it, a new navigation starts one with nothing
 * ahead.
 */
export function returnedByHistory(router: Router): boolean {
  return router.options.history.state.forward != null;
}

/**
 * Whether a view about to open is the one the user came from, so that going
 * back shows it too.
 */
export function isPreviousView(
  router: Router,
  to: RouteLocationNormalized,
): boolean {
  return router.options.history.state.back === to.fullPath;
}

// Details route name -> the library listing it sits under. Audiobook series have
// the collection route, folders of playlists one of their own.
const LISTING_ROUTES: Record<string, string | undefined> = {
  album: "albums",
  artist: "artists",
  artistlisting: "artists",
  audiobook: "audiobooks",
  [AUDIOBOOK_ARTIST_ROUTE]: "audiobooks",
  [AUDIOBOOK_ARTIST_LISTING_ROUTE]: "audiobooks",
  collection: "audiobooks",
  genre: "genres",
  playlist: "playlists",
  [PLAYLIST_FOLDER_ROUTE]: "playlists",
  podcast: "podcasts",
  podcast_episode: "podcasts",
  radio: "radios",
  track: "tracks",
  tracklisting: "tracks",
};
