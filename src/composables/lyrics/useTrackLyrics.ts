import { ref } from "vue";
import api from "@/plugins/api";
import type { MediaItemLyrics, Track } from "@/plugins/api/interfaces";

export interface TrackLyrics {
  plain: string | null;
  synced: string | null;
  words: MediaItemLyrics[] | null;
}

const emptyLyrics = (): TrackLyrics => ({
  plain: null,
  synced: null,
  words: null,
});

async function fetchWordLyrics(track: Track) {
  try {
    return await api.getTrackWordLyrics(track);
  } catch (error) {
    console.error("Failed to fetch word lyrics:", error);
    return null;
  }
}

/**
 * Load plain, line-synced and word-level lyrics for a track.
 *
 * Existing lyrics are shown immediately and missing word timings are still
 * requested. A newer load or a reset makes older responses stale.
 */
export function useTrackLyrics() {
  const lyrics = ref<TrackLyrics>(emptyLyrics());
  const loading = ref(false);
  let loadGeneration = 0;

  const reset = () => {
    loadGeneration++;
    loading.value = false;
    lyrics.value = emptyLyrics();
  };

  const load = async (track: Track) => {
    const generation = ++loadGeneration;
    loading.value = true;
    lyrics.value = emptyLyrics();

    const existingPlain = track.metadata.lyrics?.trim() || null;
    const existingSynced = track.metadata.lrc_lyrics?.trim() || null;
    const existingWords = track.metadata.word_lyrics ?? null;

    if (existingPlain || existingSynced || existingWords?.length) {
      lyrics.value = {
        plain: existingPlain,
        synced: existingSynced,
        words: existingWords,
      };
      loading.value = false;
      if (existingWords?.length) return;

      const wordLyrics = await fetchWordLyrics(track);
      if (generation !== loadGeneration) return;
      if (wordLyrics?.length) {
        lyrics.value = { ...lyrics.value, words: wordLyrics };
        track.metadata = { ...track.metadata, word_lyrics: wordLyrics };
      }
      return;
    }

    try {
      const [plain, synced] = await api.getTrackLyrics(track);
      // asked second, so the server answers it from what the first lookup cached
      const words = await fetchWordLyrics(track);
      if (generation !== loadGeneration) return;
      lyrics.value = { plain, synced, words };
      if (plain || synced || words?.length) {
        track.metadata = {
          ...track.metadata,
          ...(plain && { lyrics: plain }),
          ...(synced && { lrc_lyrics: synced }),
          ...(words?.length && { word_lyrics: words }),
        };
      }
    } catch (error) {
      if (generation !== loadGeneration) return;
      console.error("Failed to fetch track lyrics:", error);
    } finally {
      if (generation === loadGeneration) loading.value = false;
    }
  };

  return { lyrics, loading, load, reset };
}
