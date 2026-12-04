import { $t } from "@/plugins/i18n";

export interface MusicQuizRoundResult {
  key: string;
  label: string;
  correct: boolean;
  points: number;
}

export type MusicQuizRoundOutcome = "correct" | "incorrect" | "missed";

export interface MusicQuizRoundSummary {
  outcome: MusicQuizRoundOutcome;
  title: string;
  /** Points won or why there are none; empty when there is nothing to add. */
  detail: string;
}

/**
 * Summarise how a player's round went, from their results (main answer
 * first, bonuses after) and whether they answered at all.
 * Returns null while an answer has no result yet.
 */
export function getMusicQuizRoundSummary(
  results: MusicQuizRoundResult[],
  answered: boolean,
): MusicQuizRoundSummary | null {
  if (!answered) {
    return {
      outcome: "missed",
      title: $t("providers.music_quiz.result_times_up"),
      detail: $t("providers.music_quiz.result_missed_detail"),
    };
  }
  const main = results[0];
  if (!main) return null;
  const points = results.reduce((total, result) => total + result.points, 0);
  return {
    outcome: main.correct ? "correct" : "incorrect",
    title: $t(
      main.correct
        ? "providers.music_quiz.correct"
        : "providers.music_quiz.result_not_this_time",
    ),
    detail:
      points > 0 ? $t("providers.music_quiz.result_points", [points]) : "",
  };
}
