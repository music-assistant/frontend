import api from "@/plugins/api";
import {
  MediaType,
  type Album,
  type Artist,
  type Playlist,
  type ProviderMapping,
  type Track,
} from "@/plugins/api/interfaces";
import { computed, onScopeDispose, ref, watch, type Ref } from "vue";

const PAGE_SIZE = 100;
const SEARCH_DELAY_MS = 300;

export type LibraryKind = "album" | "playlist" | "artist" | "track";
export type LibraryItem = Album | Artist | Playlist | Track;

/**
 * The left panel of the Creative Tonie view: the user's library, limited to
 * their own files, and what is inside an album, playlist or artist.
 *
 * @param sources The instances of the user's own files, as the server tells:
 *   only their items can go on a tonie.
 */
export function useTonieLibrary(sources: Readonly<Ref<string[]>>) {
  const kind = ref<LibraryKind>("album");
  const search = ref("");
  const parent = ref<LibraryItem | null>(null);
  const items = ref<LibraryItem[]>([]);
  const loading = ref(false);
  const loadingMore = ref(false);
  const hasMore = ref(false);
  let request = 0;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;

  // the playlists made in Music Assistant can hold own files as well
  const playlistSources = computed(() => [
    ...sources.value,
    ...Object.values(api.providers)
      .filter((provider) => provider.domain === "builtin")
      .map((provider) => provider.instance_id),
  ]);

  async function fetchPage(offset: number): Promise<LibraryItem[]> {
    const query = search.value || undefined;
    const own = sources.value;
    if (!own.length) return [];
    switch (kind.value) {
      case "album":
        return api.getLibraryAlbums(
          undefined,
          query,
          PAGE_SIZE,
          offset,
          undefined,
          undefined,
          undefined,
          own,
        );
      case "artist":
        return api.getLibraryArtists(
          undefined,
          query,
          PAGE_SIZE,
          offset,
          undefined,
          undefined,
          undefined,
          own,
        );
      case "track":
        return api.getLibraryTracks(
          undefined,
          query,
          PAGE_SIZE,
          offset,
          undefined,
          undefined,
          own,
        );
      case "playlist":
        return api.getLibraryPlaylists(
          undefined,
          query,
          PAGE_SIZE,
          offset,
          undefined,
          undefined,
          playlistSources.value,
        );
    }
  }

  /** Whether one of the own sources has the item, so it can go on a tonie. */
  function isOwn(item: { provider_mappings: ProviderMapping[] }): boolean {
    return item.provider_mappings.some(
      (mapping) =>
        mapping.available && sources.value.includes(mapping.provider_instance),
    );
  }

  async function fetchChildren(item: LibraryItem): Promise<LibraryItem[]> {
    // an album or artist of the own files may also have items of a streaming
    // service, and a playlist tracks of any source: those are left out
    switch (item.media_type) {
      case MediaType.ARTIST:
        return (await api.getArtistAlbums(item.item_id, item.provider)).filter(
          isOwn,
        );
      case MediaType.ALBUM:
        return (await api.getAlbumTracks(item.item_id, item.provider)).filter(
          isOwn,
        );
      case MediaType.PLAYLIST: {
        const tracks = await api.getPlaylistTracks(item.item_id, item.provider);
        return tracks.filter(
          (track): track is Track =>
            track.media_type === MediaType.TRACK && isOwn(track),
        );
      }
      default:
        return [];
    }
  }

  async function reload(): Promise<void> {
    const current = ++request;
    loading.value = true;
    try {
      const result = parent.value
        ? await fetchChildren(parent.value)
        : await fetchPage(0);
      if (current !== request) return;
      items.value = result;
      hasMore.value = !parent.value && result.length === PAGE_SIZE;
    } finally {
      if (current === request) loading.value = false;
    }
  }

  async function loadMore(): Promise<void> {
    // a second click would fetch the same page again
    if (loading.value || loadingMore.value) return;
    const current = request;
    loadingMore.value = true;
    try {
      const result = await fetchPage(items.value.length);
      if (current !== request) return;
      items.value = [...items.value, ...result];
      hasMore.value = result.length === PAGE_SIZE;
    } finally {
      loadingMore.value = false;
    }
  }

  /** Show what is inside an album, playlist or artist; a track has nothing inside. */
  function open(item: LibraryItem): void {
    if (item.media_type === MediaType.TRACK) return;
    parent.value = item;
  }

  /** Go back to the list of the kind; a change of `parent` reloads by itself. */
  function backToList(): void {
    if (parent.value) parent.value = null;
    else void reload();
  }

  // the sources as text: a new list with the same sources changes nothing
  watch([kind, () => sources.value.join("\n")], backToList);
  watch(parent, () => void reload());
  watch(search, () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(backToList, SEARCH_DELAY_MS);
  });

  onScopeDispose(() => clearTimeout(searchTimer));
  void reload();

  return {
    kind,
    search,
    parent,
    items,
    loading,
    loadingMore,
    hasMore,
    loadMore,
    open,
  };
}
