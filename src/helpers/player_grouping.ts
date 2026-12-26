import {
  type Player,
  PLAYER_CONTROL_NONE,
  PlayerFeature,
  PlayerType,
} from "@/plugins/api/interfaces";

export const isPlayerGrouped = function (player: Player): boolean {
  return player.type === PlayerType.GROUP
    ? player.group_members.length > 0
    : player.group_members.some((playerId) => playerId !== player.player_id);
};

/**
 * Return whether the group volume of a player can be changed.
 *
 * @param player - The group player, or the player that leads the group.
 * @param players - All players, by player id.
 */
export const groupSupportsVolume = function (
  player: Player,
  players: Record<string, Player>,
): boolean {
  return (
    player.supported_features.includes(PlayerFeature.VOLUME_SET) ||
    // a leader without a volume of its own still sets that of its members
    player.group_members.some((playerId) => {
      const member = players[playerId];
      return member?.available && member.volume_control !== PLAYER_CONTROL_NONE;
    })
  );
};
