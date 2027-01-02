import api from "@/plugins/api";
import type { Player } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import { computed } from "vue";

/**
 * Whether a play action of a player is still running, so a play button can wait
 * for it. A grouped or synced player's play request runs on its own queue or on
 * the queue it plays from, so both count. The queues are looked up directly,
 * since activePlayerQueue is undefined while an external source is active.
 *
 * @param getPlayer - The player to check, by default the active one.
 */
export function usePlayActionInProgress(
  getPlayer: () => Player | undefined = () => store.activePlayer,
) {
  return computed(() => {
    const player = getPlayer();
    if (!player) return false;
    return [player.player_id, player.active_source].some(
      (queueId) =>
        !!queueId &&
        api.queues[queueId]?.extra_attributes?.play_action_in_progress === true,
    );
  });
}
