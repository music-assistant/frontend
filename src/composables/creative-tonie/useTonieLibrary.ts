import { OWN_FILE_DOMAINS } from "@/helpers/creative_tonie";
import api from "@/plugins/api";
import {
  MediaType,
  type Album,
  type Artist,
  type Playlist,
  type ProviderMapping,
  type Track,
} from "@/plugins/api/interfaces";
import { computed, onScopeDispose, ref, watch } from "vue";

const PAGE_SIZE = 100;
const SEARCH_DELAY_MS = 300;

export type LibraryKind = "album" | "playlist" | "artist" | "track";
export type LibraryItem = Album | Artist | Playlist | Track;

/**
 * The left panel of the Creative Tonie view: the user's library, limited to
 * their own files, and what is inside an album, playlist or artist.
 */
export function useTonieLibrary() {
  const kind = ref<LibraryKind>("album");
  const search = ref("");
  const parent = ref<LibraryItem | null>(null);
  const items = ref<LibraryItem[]>([]);
  const loading = ref(false);
  const loadingMore = ref(false);
  const hasMore = ref(false);
  let request = 0;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;

  // the instances of the user's own files: only their items can go on a tonie
  const ownSources = computed(() =>
    Object.values(api.providers)
      .filter((provider) => OWN_FILE_DOMAINS.includes(provider.domain))
      .map((provider) => provider.instance_id),
  );

  async function fetchPage(offset: number): Promise<LibraryItem[]> {
    const query = search.value || undefined;
    const sources = ownSources.value;
    if (!sources.length) return [];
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
          sources,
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
          sources,
        );
      case "track":
        return api.getLibraryTracks(
          undefined,
          query,
          PAGE_SIZE,
          offset,
          undefined,
          undefined,
          sources,
        );
      case "playlist":
        return api.getLibraryPlaylists(
          undefined,
          query,
          PAGE_SIZE,
          offset,
          undefined,
          undefined,
          sources,
        );
    }
  }

  /** Whether one of the own sources has the item, so it can go on a tonie. */
  function isOwn(item: { provider_mappings: ProviderMapping[] }): boolean {
    return item.provider_mappings.some(
      (mapping) =>
        mapping.available &&
        ownSources.value.includes(mapping.provider_instance),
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

  watch([kind, ownSources], () => {
    parent.value = null;
    void reload();
  });
  watch(parent, () => void reload());
  watch(search, () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      parent.value = null;
      void reload();
    }, SEARCH_DELAY_MS);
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
