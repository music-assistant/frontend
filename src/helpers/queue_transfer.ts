// Moving a queue to another player: which players can take it, and the move itself.
import { isBuiltinPlayer, isSelectablePlayer } from "@/helpers/players";
import api from "@/plugins/api";
import type { Player, PlayerQueue } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { isPlaybackMode, webPlayer } from "@/plugins/web_player";
import { toast } from "vue-sonner";

/**
 * Return whether the queue playing on a player can be moved to the target player.
 *
 * @param target - The player to move the queue to.
 * @param player - The player the queue plays on.
 * @param playerQueue - The queue playing on that player.
 */
export function isQueueTransferTarget(
  target: Player,
  player: Player,
  playerQueue: PlayerQueue,
): boolean {
  return (
    target.player_id != playerQueue.queue_id &&
    // this device may pull the queue of the group it is shown in
    (target.player_id != player.player_id || isBuiltinPlayer(target)) &&
    isSelectablePlayer(target) &&
    // the server ungroups a synced target before it moves the queue, so
    // this device may take the queue of the group it plays in
    (!target.synced_to || isBuiltinPlayer(target)) &&
    (!target.hide_in_ui || isBuiltinPlayer(target))
  );
}

/**
 * Move the queue to the target player and select that player, telling the user
 * when it could not be moved. Call it straight from the click that asks for it.
 *
 * @param queueId - The id of the queue to move.
 * @param target - The player to move it to.
 */
export async function transferQueue(
  queueId: string,
  target: Player,
): Promise<void> {
  // Playback on this tab's web player starts after the transfer, so
  // start unlocking its audio within this click (iOS keeps it silent
  // otherwise) and only move the queue once that worked. The
  // companion app and another tab's player play on their own.
  if (playsInThisTab(target) && !(await webPlayer.unlockAudio())) {
    toast.error($t("transfer_queue_no_audio"));
    return;
  }
  try {
    api.queueCommandTransfer(queueId, target.player_id);
    store.activePlayerId = target.player_id;
  } catch {
    toast.error($t("error_generic"));
  }
}

/** Whether the player is (or streams to) the web player this tab plays audio on. */
function playsInThisTab(
  player: Pick<Player, "player_id" | "output_protocols">,
): boolean {
  const id = webPlayer.player_id;
  if (!id || !isPlaybackMode(webPlayer.tabMode)) return false;
  return (
    player.player_id === id ||
    player.output_protocols.some((x) => x.output_protocol_id === id)
  );
}
