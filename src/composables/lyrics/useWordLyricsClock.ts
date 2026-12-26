import { computed, type Ref } from "vue";
import { hasPlayerClock } from "@/helpers/playerClock";
import { hasWordTimings } from "@/helpers/wordLyrics";
import { PlayerFeature, type MediaItemLyrics } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";

/**
 * Whether the active player and the current lyrics can drive word mode.
 *
 * The player must advertise ACCURATE_TIME, this client must have a clock
 * registered for it, and the lyrics must carry word timings. Views and
 * LyricsViewer share this check, so word mode cannot run on the queue clock.
 */
export function useWordLyricsClock(
  wordLyrics: Ref<MediaItemLyrics[] | null | undefined>,
) {
  const accurateTime = computed(
    () =>
      hasWordTimings(wordLyrics.value) &&
      hasPlayerClock(store.activePlayer?.player_id) &&
      (store.activePlayer?.supported_features?.includes(
        PlayerFeature.ACCURATE_TIME,
      ) ??
        false),
  );
  // The elapsed-time composable reads this switch.
  const usePlayerClock = accurateTime;
  return { accurateTime, usePlayerClock };
}
