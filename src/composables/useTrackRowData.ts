import { api } from "@/plugins/api";
import {
  loadSimilarTracks,
  loadTrackAlbums,
  loadTrackLyrics,
  loadTrackVersions,
} from "@/components/track/trackData";
import type { TrackRowId } from "@/components/track/trackRows";
import { mappingsIdentity, useRowRequests } from "@/composables/useRowRequests";
import type { Album, Track } from "@/plugins/api/interfaces";
import { ref, watch, type Ref } from "vue";

/**
 * What every row of the track page shows, loaded as the visible rows need it.
 *
 * Each returned list is undefined while its row is still loading, as are the
 * lyrics, which are null when nobody has any. Each is requested once per
 * track, and a response that arrives after the page moved on to another track
 * is dropped.
 */
export function useTrackRowData(
  track: Ref<Track | undefined>,
  visibleRows: Ref<TrackRowId[]>,
) {
  const lyrics = ref<string | null>();
  const appearsOnItems = ref<Album[]>();
  const versionItems = ref<Track[]>();
  const similarItems = ref<Track[]>();
  const artistBio = ref<{
    name: string;
    description?: string;
    route: import("vue-router").RouteLocationRaw;
  } | null>();

  // a new track, or new provider mappings, start from empty rows; anything
  // else (a favorite toggle, a metadata update) keeps what is already loaded
  const { fetchOnce } = useRowRequests(track, mappingsIdentity, () => {
    lyrics.value = undefined;
    appearsOnItems.value = undefined;
    versionItems.value = undefined;
    similarItems.value = undefined;
    artistBio.value = undefined;
    loadRowData();
  });

  // unhiding a row in the editor loads what it needs, without re-requesting
  // what the visible rows already have
  watch(visibleRows, () => loadRowData());

  /** Request what the visible rows need, skipping what is already on its way. */
  function loadRowData() {
    if (!track.value) return;
    const rows = visibleRows.value;
    if (rows.includes("lyrics")) {
      fetchOnce(
        "lyrics",
        async (track) => {
          const text = await loadTrackLyrics(track);
          return text ? [text] : [];
        },
        (items) => (lyrics.value = items[0] ?? null),
      );
    }
    if (rows.includes("appears_on")) {
      fetchOnce(
        "albums",
        loadTrackAlbums,
        (items) => (appearsOnItems.value = items),
      );
    }
    if (rows.includes("other_versions")) {
      fetchOnce(
        "versions",
        loadTrackVersions,
        (items) => (versionItems.value = items),
      );
    }
    if (rows.includes("artist_bio") && track.value?.artists?.length) {
      fetchOnce(
        "artist_bio",
        async (tr) => {
          const mainArtist = tr.artists[0];
          if (!mainArtist) return [];
          try {
            const fullArtist = await api.getArtist(
              mainArtist.item_id,
              mainArtist.provider,
            );
            return [
              {
                name: fullArtist.name,
                description: fullArtist.metadata?.description || undefined,
                route: {
                  name: "artist",
                  params: {
                    itemId: mainArtist.item_id,
                    provider: mainArtist.provider,
                  },
                },
              },
            ];
          } catch {
            return [];
          }
        },
        (items) => (artistBio.value = items[0] ?? null),
      );
    }
    if (rows.includes("similar_tracks")) {
      fetchOnce(
        "similar",
        loadSimilarTracks,
        (items) => (similarItems.value = items),
      );
    }
  }

  return { lyrics, appearsOnItems, versionItems, similarItems, artistBio };
}
