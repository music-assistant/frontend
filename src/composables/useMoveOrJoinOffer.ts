import { useUserPreferences } from "@/composables/userPreferences";
import {
  readDeviceSetting,
  saveDeviceSetting,
} from "@/helpers/device_settings";
import { canMoveMusicTo, getMoveOrJoinSource } from "@/helpers/move_or_join";
import {
  openPlayerArtistDetails,
  openPlayerTrackDetails,
} from "@/helpers/now_playing";
import { canAddGroupMember } from "@/helpers/player_group";
import { transferQueue } from "@/helpers/queue_transfer";
import { unlockAudioFor } from "@/helpers/web_player_audio";
import { api } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { resolvePlayerQueue } from "@/plugins/api/helpers";
import type { Player } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { toast } from "vue-sonner";

export const OFFER_MOVE_OR_JOIN_PREFERENCE = "playerSelect.offerMoveOrJoin";

// how often this device has shown the tooltip of the move here button by itself
const MOVE_HERE_HINT_COUNT_SETTING = "move_here_hint_count";
const MOVE_HERE_HINT_LIMIT = 3;
const MOVE_HERE_HINT_DURATION_MS = 2500;

// the player selected before the current one, for as long as the app runs
const previousPlayerId = ref<string>();
// whether the offer was closed, until another player is selected
const dismissed = ref(false);
watch(
  () => store.activePlayerId,
  (_, oldPlayerId) => {
    previousPlayerId.value = oldPlayerId;
    dismissed.value = false;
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

  // turning the offer on shows it again, also when it was closed before
  watch(enabled, (isEnabled) => {
    if (isEnabled) dismissed.value = false;
  });

  const source = computed(() =>
    getMoveOrJoinSource({
      enabled: enabled.value && !dismissed.value,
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

  /** Select the source player. */
  function selectSource() {
    if (source.value) store.activePlayerId = source.value.player_id;
  }

  /** Open the detail page of what the source plays. */
  function openSourceTrackDetails() {
    void openPlayerTrackDetails(source.value);
  }

  /** Open the detail page of the artist the source plays. */
  function openSourceArtistDetails() {
    void openPlayerArtistDetails(source.value);
  }

  /**
   * Hide the offer until another player is selected, with a way to stop
   * offering it at all.
   */
  function dismiss() {
    dismissed.value = true;
    toast($t("move_or_join.hidden_for_now"), {
      description: $t("move_or_join.hidden_for_now_description"),
      action: { label: $t("move_or_join.dont_show_again"), onClick: hide },
    });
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

  return {
    source,
    canJoin,
    join,
    moveHere,
    selectSource,
    openSourceTrackDetails,
    openSourceArtistDetails,
    dismiss,
  };
}

/**
 * Moving the music of the selected player to another player from the player
 * list, and the hint that shows a newcomer it can.
 */
export function useMoveMusicHere() {
  const enabled = useOfferMoveOrJoin();
  // the player whose move here button shows its tooltip by itself
  const hintPlayerId = ref<string>();
  let hintTimer: ReturnType<typeof setTimeout> | undefined;

  /** Whether the music of the selected player can be moved to the player. */
  function canMoveHere(player: Player) {
    return canMoveMusicTo(player, enabled.value, store.activePlayer);
  }

  /** Move the music of the selected player to the player, and select it. */
  function moveHere(player: Player) {
    const playerQueue = resolvePlayerQueue(store.activePlayer);
    if (!playerQueue) return;
    void transferQueue(playerQueue.queue_id, player);
  }

  /**
   * Briefly show the tooltip of the first of the players that offers to move
   * the music there, the first few times on this device.
   */
  function showHint(players: Player[]) {
    const player = players.find(canMoveHere);
    const shownCount = Number(readDeviceSetting(MOVE_HERE_HINT_COUNT_SETTING));
    if (!player || shownCount >= MOVE_HERE_HINT_LIMIT) return;
    try {
      saveDeviceSetting(MOVE_HERE_HINT_COUNT_SETTING, String(shownCount + 1));
    } catch {
      // without site data there is no counting, so it stays at the tooltip on hover
      return;
    }
    hideHint();
    hintPlayerId.value = player.player_id;
    hintTimer = setTimeout(hideHint, MOVE_HERE_HINT_DURATION_MS);
  }

  function hideHint() {
    clearTimeout(hintTimer);
    hintPlayerId.value = undefined;
  }

  onBeforeUnmount(hideHint);

  return { hintPlayerId, canMoveHere, moveHere, showHint, hideHint };
}
