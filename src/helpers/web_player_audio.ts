// Playback that a click starts on this tab's web player: the tab's audio has to
// be unlocked within that click, or iOS keeps it silent.
import type { Player } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { isPlaybackMode, webPlayer } from "@/plugins/web_player";
import { toast } from "vue-sonner";

/**
 * Get this tab ready to play the audio of a player that is about to start
 * playing, telling the user when it could not. Call it straight from the click
 * that starts the playback, and only start it once this worked.
 *
 * @param player - The player that is about to start playing.
 * @returns Whether the playback can start.
 */
export async function unlockAudioFor(
  player: Pick<Player, "player_id" | "output_protocols">,
): Promise<boolean> {
  // the companion app and another tab's player play on their own
  if (!playsInThisTab(player) || (await webPlayer.unlockAudio())) return true;
  toast.error($t("transfer_queue_no_audio"));
  return false;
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
