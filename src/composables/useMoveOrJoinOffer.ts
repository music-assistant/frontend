import { useUserPreferences } from "@/composables/userPreferences";
import { getMoveOrJoinSource } from "@/helpers/move_or_join";
import { canAddGroupMember } from "@/helpers/player_group";
import { transferQueue } from "@/helpers/queue_transfer";
import { unlockAudioFor } from "@/helpers/web_player_audio";
import { api } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { resolvePlayerQueue } from "@/plugins/api/helpers";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { computed, ref, watch } from "vue";
import { toast } from "vue-sonner";

export const OFFER_MOVE_OR_JOIN_PREFERENCE = "playerSelect.offerMoveOrJoin";

// the player selected before the current one, for as long as the app runs
const previousPlayerId = ref<string>();
watch(
  () => store.activePlayerId,
  (_, oldPlayerId) => {
    previousPlayerId.value = oldPlayerId;
  },
);

/**
 * Whether the user wants to be offered to move or join the music that plays on
 * another player.
 */
export function useOfferMoveOrJoin() {
  return useUserPreferences().getPreference<boolean>(
    OFFER_MOVE_OR_JOIN_PREFERENCE,
    true,
  );
}

/**
 * The player whose music the selected player is offered to take over or join,
 * and the actions that do so.
 */
export function useMoveOrJoinOffer() {
  const { setPreference } = useUserPreferences();
  const enabled = useOfferMoveOrJoin();

  const source = computed(() =>
    getMoveOrJoinSource({
      enabled: enabled.value,
      selectedPlayer: store.activePlayer,
      previousPlayerId: previousPlayerId.value,
      players: Object.values(api.players),
    }),
  );

  const canJoin = computed(
    () =>
      !!source.value &&
      !!store.activePlayer &&
      canAddGroupMember(source.value, store.activePlayer),
  );

  /** Have the selected player play along with the source, and control them both. */
  async function join() {
    const sourcePlayer = source.value;
    const selectedPlayer = store.activePlayer;
    if (!sourcePlayer || !selectedPlayer) return;
    // the selected player starts to play once it joined
    if (!(await unlockAudioFor(selectedPlayer))) return;
    try {
      await api.playerCommandSetMembers(sourcePlayer.player_id, [
        selectedPlayer.player_id,
      ]);
    } catch (error) {
      // the api reports an error of the server by itself
      if (!(error instanceof ApiCommandError)) {
        toast.error($t("error_generic"));
      }
      return;
    }
    store.activePlayerId = sourcePlayer.player_id;
  }

  /** Move the music of the source to the selected player. */
  async function moveHere() {
    const sourceQueue = resolvePlayerQueue(source.value);
    const selectedPlayer = store.activePlayer;
    if (!sourceQueue || !selectedPlayer) return;
    await transferQueue(sourceQueue.queue_id, selectedPlayer);
  }

  /** Stop offering this, with a way to undo it. */
  function hide() {
    void setPreference(OFFER_MOVE_OR_JOIN_PREFERENCE, false);
    toast.success($t("move_or_join.hidden"), {
      description: $t("move_or_join.hidden_description"),
      action: {
        label: $t("move_or_join.undo"),
        onClick: () => void setPreference(OFFER_MOVE_OR_JOIN_PREFERENCE, true),
      },
    });
  }

  return { source, canJoin, join, moveHere, hide };
}
