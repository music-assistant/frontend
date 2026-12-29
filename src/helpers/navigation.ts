import {
  AUDIOBOOK_ARTIST_LISTING_ROUTE,
  AUDIOBOOK_ARTIST_ROUTE,
} from "@/helpers/author_narrator";
import type { RouteLocationRaw, Router, RouterHistory } from "vue-router";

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

// lets a quick second Back land first: browsers can drop a step that is still
// under way when another one comes in
const HOLD_SETTLE_MS = 50;

/**
 * Makes Back and Forward do nothing while `isHeld`. The steps are undone without
 * the router hearing of them, so not even the leave guards of the page run.
 */
export function holdHistory(
  history: RouterHistory,
  isHeld: () => boolean,
): RouterHistory {
  const listen = history.listen;
  let offset = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  history.listen = (callback) =>
    listen((to, from, info) => {
      const { type, delta } = info;
      if (type !== "pop" || !delta || !(offset || isHeld())) {
        callback(to, from, info);
        return;
      }
      offset += delta;
      clearTimeout(timer);
      if (!offset) return;
      timer = setTimeout(() => {
        // a page opened in the meantime stays
        if (history.location === to) history.go(-offset);
        else offset = 0;
      }, HOLD_SETTLE_MS);
    });
  return history;
}

// Details route name -> the library listing it sits under. Collections are
// browsed from the audiobooks listing, which is where their route nests too.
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
  podcast: "podcasts",
  podcast_episode: "podcasts",
  radio: "radios",
  track: "tracks",
  tracklisting: "tracks",
};
