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
export const SHOW_SELECTED_PLAYER_FIRST_PREFERENCE =
  "playerSelect.showSelectedPlayerFirst";
export const SHOW_ACTIVE_PLAYERS_FIRST_PREFERENCE =
  "playerSelect.showActivePlayersFirst";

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

/**
 * Whether the user lists the selected player first.
 */
export function useShowSelectedPlayerFirst() {
  return useUserPreferences().getPreference<boolean>(
    SHOW_SELECTED_PLAYER_FIRST_PREFERENCE,
    true,
  );
}

/**
 * Whether the user lists active players before idle ones.
 */
export function useShowActivePlayersFirst() {
  return useUserPreferences().getPreference<boolean>(
    SHOW_ACTIVE_PLAYERS_FIRST_PREFERENCE,
    true,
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

export type PlayerSection = "active" | "idle";

// the priorities below the players kept on top of the list
const PLAYER_SECTION_BY_PRIORITY: Partial<Record<number, PlayerSection>> = {
  2: "active",
  3: "idle",
};

/**
 * Return the section of the ordered players the player is listed in while
 * active players come first: "active" or "idle", or undefined for a player that
 * is listed on top of both and when active players do not come first.
 */
export function getPlayerSection(
  player: Player,
  opts?: OrderedPlayersOptions,
): PlayerSection | undefined {
  if (!toValue(opts?.activePlayersFirst ?? true)) return undefined;
  return PLAYER_SECTION_BY_PRIORITY[getPlayerPriority(player, opts)];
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
