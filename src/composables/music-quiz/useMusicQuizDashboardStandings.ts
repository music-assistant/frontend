import type { MusicQuizDashboardLeaderboardRow } from "@/components/music-quiz/dashboard/MusicQuizDashboardLeaderboard.vue";
import type { MusicQuizLeaderboardRow } from "@/components/music-quiz/MusicQuizLeaderboard.vue";
import type { MusicQuizSupportedPublicState } from "@/composables/music-quiz/useMusicQuiz";
import {
  getMusicQuizRoundScore,
  getMusicQuizRoundScoreLabel,
  getMusicQuizWinnerText,
  rankMusicQuizPlayers,
  type RankedMusicQuizPlayer,
} from "@/helpers/music_quiz";
import { getMusicQuizRankChanges } from "@/helpers/music_quiz_rank_change";
import { computed, toValue, type MaybeRefOrGetter } from "vue";

// A TV is read from across the room: only the head of the board stays legible.
const VISIBLE_LEADERBOARD_ROWS = 8;

/**
 * The standings as the TV dashboard shows them: the head of the board with
 * this round's points and rank moves, and the winner line for the finale.
 */
export function useMusicQuizDashboardStandings(
  state: MaybeRefOrGetter<MusicQuizSupportedPublicState | null>,
) {
  const rankedPlayers = computed(() => {
    const currentState = toValue(state);
    return currentState ? rankMusicQuizPlayers(currentState.players) : [];
  });

  const winnerText = computed(() =>
    getMusicQuizWinnerText(rankedPlayers.value),
  );

  const leaderboardRows = computed<MusicQuizDashboardLeaderboardRow[]>(() => {
    const currentState = toValue(state);
    if (!currentState) return [];
    const roundPoints = new Map(
      rankedPlayers.value.map((player) => [
        player.name,
        getRoundPoints(currentState, player),
      ]),
    );
    const rankChanges = getMusicQuizRankChanges(
      rankedPlayers.value,
      roundPoints,
    );
    return rankedPlayers.value
      .slice(0, VISIBLE_LEADERBOARD_ROWS)
      .map(({ name, rank, score }) => ({
        name,
        rank,
        score,
        roundPoints: roundPoints.get(name),
        rankChange: rankChanges.get(name),
      }));
  });

  /** The same head of the board, shaped for games that lay out their own body. */
  const presentBodyRows = computed<MusicQuizLeaderboardRow[]>(() => {
    const currentState = toValue(state);
    if (!currentState) return [];
    return rankedPlayers.value
      .slice(0, VISIBLE_LEADERBOARD_ROWS)
      .map((player) => ({
        ...player,
        roundScoreLabel: getMusicQuizRoundScoreLabel(currentState, player.name),
      }));
  });

  return { winnerText, leaderboardRows, presentBodyRows };
}

/** Points won in the revealed round; 0 for a player who let it pass, unset for a late joiner. */
function getRoundPoints(
  state: MusicQuizSupportedPublicState,
  player: RankedMusicQuizPlayer,
): number | undefined {
  const round = state.current_round;
  if (state.phase !== "reveal" || !round) return undefined;
  if (player.active_from_round > round.round_index) return undefined;
  return getMusicQuizRoundScore(state, player.name) ?? 0;
}
