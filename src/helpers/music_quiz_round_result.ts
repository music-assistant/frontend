import { formatNumber } from "@/helpers/format_number";
import type { MusicQuizRoundResultCount } from "@/composables/music-quiz/useMusicQuiz";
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
      points > 0
        ? $t("providers.music_quiz.result_points", [formatNumber(points)])
        : "",
  };
}

/**
 * The round result as one line for screen readers: the summary, then each
 * labelled outcome when the round had bonuses.
 */
export function getMusicQuizRoundAnnouncement(
  results: MusicQuizRoundResult[],
  answered: boolean,
): string {
  const summary = getMusicQuizRoundSummary(results, answered);
  if (!summary) return "";
  const outcomes =
    results.length > 1
      ? results.map((result) => {
          const outcome = $t(
            result.correct
              ? "providers.music_quiz.correct"
              : "providers.music_quiz.incorrect",
          );
          return `${outcome} ${result.label} +${formatNumber(result.points)}`;
        })
      : [];
  return [summary.title, summary.detail, ...outcomes].filter(Boolean).join(" ");
}

/** How many players got the round right, as one line for the whole room. */
export function getMusicQuizRoundResultText({
  correct,
  total,
}: MusicQuizRoundResultCount): string {
  if (correct === 0) return $t("providers.music_quiz.strip_round_result_none");
  if (correct === total)
    return $t("providers.music_quiz.strip_round_result_all");
  return $t("providers.music_quiz.strip_round_result", [correct, total]);
}
