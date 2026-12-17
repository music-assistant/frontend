import {
  rankMusicQuizPlayers,
  type RankedMusicQuizPlayer,
} from "@/helpers/music_quiz";

/**
 * Places each player moved this round (positive is up), from their rank on the
 * score before this round's points. Players without a round score are left out,
 * and so is everyone while nobody had scored before the round.
 */
export function getMusicQuizRankChanges(
  players: RankedMusicQuizPlayer[],
  roundPoints: ReadonlyMap<string, number | undefined>,
): Map<string, number> {
  const previousPlayers = players.map((player) => ({
    ...player,
    score: player.score - (roundPoints.get(player.name) ?? 0),
  }));
  const changes = new Map<string, number>();
  // Everyone shared first place on zero, so any move would read as a drop.
  if (!previousPlayers.some((player) => player.score > 0)) return changes;

  const previousRanks = new Map(
    rankMusicQuizPlayers(previousPlayers).map((player) => [
      player.name,
      player.rank,
    ]),
  );
  for (const player of players) {
    if (roundPoints.get(player.name) === undefined) continue;
    const previousRank = previousRanks.get(player.name) ?? player.rank;
    changes.set(player.name, previousRank - player.rank);
  }
  return changes;
}
