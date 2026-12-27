import type {
  MusicQuizAward,
  MusicQuizAwardKind,
} from "@/composables/music-quiz/useMusicQuiz";
import { formatAnswerSeconds } from "@/helpers/music_quiz_stats";
import { $t } from "@/plugins/i18n";
import { Flame, Hourglass, Target, Zap } from "@lucide/vue";
import { markRaw, type Component } from "vue";

export interface MusicQuizAwardDisplay {
  icon: Component;
  /** Text colour classes for the icon. */
  tone: string;
  labelKey: string;
}

export const MUSIC_QUIZ_AWARDS: Record<
  MusicQuizAwardKind,
  MusicQuizAwardDisplay
> = {
  fastest: {
    icon: markRaw(Zap),
    tone: "text-yellow-600 dark:text-yellow-400",
    labelKey: "providers.music_quiz.award_fastest",
  },
  most_correct: {
    icon: markRaw(Target),
    tone: "text-green-700 dark:text-green-400",
    labelKey: "providers.music_quiz.award_most_correct",
  },
  streak: {
    icon: markRaw(Flame),
    tone: "text-orange-600 dark:text-orange-500",
    labelKey: "providers.music_quiz.award_streak",
  },
  closest_call: {
    icon: markRaw(Hourglass),
    tone: "text-primary",
    labelKey: "providers.music_quiz.award_closest_call",
  },
};

/** The award's value as shown under the winners, e.g. "1.4s" or "5 in a row". */
export function getMusicQuizAwardValueText(award: MusicQuizAward): string {
  switch (award.kind) {
    case "fastest":
      return formatAnswerSeconds(award.value);
    case "most_correct":
      return $t("providers.music_quiz.award_correct_count", [award.value]);
    case "streak":
      return $t("providers.music_quiz.award_streak_count", [award.value]);
    case "closest_call":
      return $t("providers.music_quiz.award_spare", [
        formatAnswerSeconds(award.value),
      ]);
  }
}
