import { useUserPreferences } from "@/composables/userPreferences";
import {
  isBuiltinPlayer,
  isPlayerActive,
  playerVisible,
} from "@/helpers/players";
import { api } from "@/plugins/api";
import { PlaybackState, type Player } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import { computed, type MaybeRefOrGetter, toValue } from "vue";

export const SHOW_GROUPED_PLAYERS_PREFERENCE =
  "playerSelect.showGroupedPlayers";

interface OrderedPlayersOptions {
  allowNeedsSetup?: MaybeRefOrGetter<boolean>;
  allowSources?: boolean;
  selectedPlayerFirst?: MaybeRefOrGetter<boolean>;
  activePlayersFirst?: MaybeRefOrGetter<boolean>;
  includePausedAsActive?: boolean;
}

/**
 * Whether the user lists players that are synced to another player or are a
 * member of an active group player.
 */
export function useShowGroupedPlayers() {
  return useUserPreferences().getPreference<boolean>(
    SHOW_GROUPED_PLAYERS_PREFERENCE,
    false,
  );
}

export function useOrderedPlayers(opts?: OrderedPlayersOptions) {
  const showGroupedPlayers = useShowGroupedPlayers();
  return computed(() =>
    Object.values(api.players)
      .filter((player) =>
        playerVisible(
          player,
          showGroupedPlayers.value,
          toValue(opts?.allowNeedsSetup ?? false),
          opts?.allowSources ?? false,
        ),
      )
      .sort((left, right) => comparePlayers(left, right, opts)),
  );
}

function comparePlayers(
  left: Player,
  right: Player,
  opts?: OrderedPlayersOptions,
) {
  const priorityDifference =
    getPlayerPriority(left, opts) - getPlayerPriority(right, opts);
  if (priorityDifference !== 0) return priorityDifference;

  return left.name.localeCompare(right.name, undefined, {
    sensitivity: "base",
  });
}

function getPlayerPriority(player: Player, opts?: OrderedPlayersOptions) {
  if (
    toValue(opts?.selectedPlayerFirst ?? true) &&
    player.player_id === store.activePlayerId
  ) {
    return 0;
  }
  if (isBuiltinPlayer(player)) return 1;
  if (
    toValue(opts?.activePlayersFirst ?? true) &&
    isPrioritizedActivePlayer(player, opts)
  ) {
    return 2;
  }
  return 3;
}

function isPrioritizedActivePlayer(
  player: Player,
  opts?: OrderedPlayersOptions,
) {
  if (opts?.includePausedAsActive) return isPlayerActive(player);
  return player.playback_state === PlaybackState.PLAYING;
}
