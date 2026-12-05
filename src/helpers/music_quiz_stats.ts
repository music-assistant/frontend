import type {
  MusicQuizPlayer,
  MusicQuizPlayerLastAnswer,
} from "@/composables/music-quiz/useMusicQuiz";
import { canonicalizeLocale, i18n } from "@/plugins/i18n";

/** "2.1s" style answer time. */
export function formatAnswerSeconds(seconds: number): string {
  return new Intl.NumberFormat(canonicalizeLocale(i18n.global.locale.value), {
    style: "unit",
    unit: "second",
    unitDisplay: "narrow",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(seconds);
}

export interface MusicQuizRoundResultCount {
  correct: number;
  /** Players taking part in the round; later joiners start next round. */
  total: number;
}

/**
 * How many of a round's players got it right, read at the reveal from the
 * public player list (each player's last answer is that round's).
 */
export function getRoundResultCount(
  players: Pick<MusicQuizPlayer, "last_answer" | "active_from_round">[],
  roundIndex: number,
): MusicQuizRoundResultCount {
  const inRound = players.filter(
    (player) => player.active_from_round <= roundIndex,
  );
  return {
    correct: inRound.filter((player) => isCorrectAnswer(player.last_answer))
      .length,
    total: inRound.length,
  };
}

/** Whether a revealed answer was right. */
function isCorrectAnswer(answer: MusicQuizPlayerLastAnswer | undefined) {
  if (!answer) return false;
  // Timeline answers mark the placement; multiple-choice ones the answer.
  return ("placement" in answer ? answer.placement : answer).correct === true;
}
