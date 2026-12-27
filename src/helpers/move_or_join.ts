import {
  getGroupedWithPlayerId,
  isPlayerActive,
  playerVisible,
} from "@/helpers/players";
import { isQueueTransferTarget } from "@/helpers/queue_transfer";
import { resolvePlayerQueue } from "@/plugins/api/helpers";
import {
  PlaybackState,
  type Player,
  type PlayerQueue,
} from "@/plugins/api/interfaces";

export interface MoveOrJoinSourceOptions {
  /** Whether the user wants to be offered this at all. */
  enabled: boolean;
  /** The player the user controls. */
  selectedPlayer: Player | undefined;
  /** The player the user controlled before the selected one. */
  previousPlayerId: string | undefined;
  /** All players. */
  players: Player[];
}

/**
 * Return the player whose music the selected player is offered to take over or
 * join, or undefined when there is nothing to offer.
 *
 * That is only offered while the selected player is available, idle and not
 * grouped with another player. Another player qualifies when it is one the
 * player list shows and it plays a queue that can move to the selected player.
 * The previously selected player wins when it qualifies; otherwise a player is
 * only offered when it is the one that qualifies.
 */
export function getMoveOrJoinSource({
  enabled,
  selectedPlayer,
  previousPlayerId,
  players,
}: MoveOrJoinSourceOptions): Player | undefined {
  if (!enabled || !selectedPlayer?.available || isPlayerActive(selectedPlayer))
    return undefined;
  const sources = players.filter((player) =>
    isMusicSource(player, selectedPlayer),
  );
  return (
    sources.find((player) => player.player_id === previousPlayerId) ??
    (sources.length === 1 ? sources[0] : undefined)
  );
}

/**
 * Return whether the player list offers to move the music of the selected
 * player to the given player: an idle player, not grouped with another one,
 * that can take the queue the selected player plays.
 *
 * @param target - The player of a row in the list.
 * @param enabled - Whether the user wants to be offered this at all.
 * @param selectedPlayer - The player the user controls.
 */
export function canMoveMusicTo(
  target: Player,
  enabled: boolean,
  selectedPlayer: Player | undefined,
): boolean {
  if (
    !enabled ||
    !selectedPlayer ||
    target.player_id === selectedPlayer.player_id ||
    isPlayerActive(target)
  )
    return false;
  const playerQueue = resolvePlayerQueue(selectedPlayer);
  return (
    !!playerQueue?.active &&
    playerQueue.items > 0 &&
    isMusicTarget(target, selectedPlayer, playerQueue)
  );
}

function isMusicSource(player: Player, target: Player): boolean {
  // a player that plays along with another one plays that player's music
  if (getGroupedWithPlayerId(player)) return false;
  // music on a player the user does not find in the player list is not theirs
  // to take, such as the browser of another user
  if (!playerVisible(player)) return false;
  if (player.playback_state !== PlaybackState.PLAYING) return false;
  const playerQueue = resolvePlayerQueue(player);
  return (
    !!playerQueue?.active &&
    playerQueue.items > 0 &&
    isMusicTarget(target, player, playerQueue)
  );
}

function isMusicTarget(
  target: Player,
  player: Player,
  playerQueue: PlayerQueue,
): boolean {
  // a grouped player plays along with another one already, and moving music
  // to it would pull it out of its group
  return (
    !getGroupedWithPlayerId(target) &&
    isQueueTransferTarget(target, player, playerQueue)
  );
}
