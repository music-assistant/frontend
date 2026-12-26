import { isSelectablePlayer } from "@/helpers/players";
import api from "@/plugins/api";
import { resolvePlayerQueue } from "@/plugins/api/helpers";
import {
  EventType,
  type Player,
  PlaybackState,
  PlayerType,
} from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";

const PLAYBACK_TRANSFER_TIMEOUT = 10_000;

export async function togglePlayerPower(player: Player): Promise<void> {
  if (player.powered !== true) {
    return api.playerCommandPower(player.player_id, true);
  }
  const stopFollowing = canTransferGroupPlayback(player)
    ? followPlaybackTransfer(player)
    : undefined;
  try {
    await api.playerCommandPower(player.player_id, false);
  } catch (error) {
    stopFollowing?.();
    throw error;
  }
}

/**
 * Pass the selection on from a player that leaves the group it leads, when that
 * player is the selected one. It goes to a member that stays, and on to the
 * member the server hands the music to.
 */
export function passSelectionToRemainingMembers(player: Player): void {
  // unchecked in the member list, a leader also hands on a stopped queue
  if (canTransferGroupPlayback(player, { includeStoppedQueue: true })) {
    followPlaybackTransfer(player);
    return;
  }
  selectRemainingGroupMember(player);
}

// the first other member that can be selected takes over the selection
function selectRemainingGroupMember(player: Player): void {
  if (
    store.activePlayerId !== player.player_id ||
    player.type === PlayerType.GROUP ||
    player.synced_to !== null
  ) {
    return;
  }
  const memberId = player.group_members.find(
    (playerId) =>
      playerId !== player.player_id &&
      isSelectablePlayer(api.players[playerId]),
  );
  if (memberId) store.activePlayerId = memberId;
}

function canTransferGroupPlayback(
  player: Player,
  { includeStoppedQueue = false } = {},
): boolean {
  const queue = resolvePlayerQueue(player);
  return (
    player.type !== PlayerType.GROUP &&
    player.synced_to === null &&
    queue !== undefined &&
    (includeStoppedQueue || queue.state !== PlaybackState.IDLE) &&
    getAvailableGroupMembers(player).length > 0
  );
}

function followPlaybackTransfer(previousLeader: Player): () => void {
  if (store.activePlayerId !== previousLeader.player_id) return () => undefined;
  const memberIds = getAvailableGroupMembers(previousLeader);
  const transferredItemId =
    resolvePlayerQueue(previousLeader)?.current_item?.queue_item_id;
  selectRemainingGroupMember(previousLeader);
  if (!transferredItemId) return () => undefined;

  // the server may elect a different member than the one selected here
  const selectedPlayerId = store.activePlayerId;
  let unsubscribe: (() => void) | undefined;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const stopFollowing = () => {
    unsubscribe?.();
    unsubscribe = undefined;
    if (timeoutId) clearTimeout(timeoutId);
    timeoutId = undefined;
  };
  const scheduleStopFollowing = () => queueMicrotask(stopFollowing);
  const selectTransferredPlayer = () => {
    if (store.activePlayerId !== selectedPlayerId) {
      scheduleStopFollowing();
      return;
    }
    const newLeader = memberIds
      .map((playerId) => api.players[playerId])
      .find((player) => {
        if (!player || player.synced_to !== null) return false;
        return (
          api.queues[player.player_id]?.current_item?.queue_item_id ===
          transferredItemId
        );
      });
    if (!newLeader) return;

    store.activePlayerId = newLeader.player_id;
    scheduleStopFollowing();
  };

  unsubscribe = api.subscribe_multi(
    [EventType.PLAYER_UPDATED, EventType.QUEUE_UPDATED],
    selectTransferredPlayer,
  );
  timeoutId = setTimeout(stopFollowing, PLAYBACK_TRANSFER_TIMEOUT);
  queueMicrotask(selectTransferredPlayer);
  return stopFollowing;
}

function getAvailableGroupMembers(player: Player): string[] {
  return player.group_members.filter(
    (playerId) =>
      playerId !== player.player_id &&
      api.players[playerId]?.available === true,
  );
}
