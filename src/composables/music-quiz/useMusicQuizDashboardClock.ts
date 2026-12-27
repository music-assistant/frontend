import type { MusicQuizDashboardClock } from "@/components/music-quiz/dashboard/MusicQuizDashboardHeader.vue";
import {
  MUSIC_QUIZ_URGENT_FRACTION,
  useMusicQuizAnswerDeadline,
} from "@/composables/music-quiz/useMusicQuizAnswerDeadline";
import type {
  MusicQuizCurrentRound,
  MusicQuizSupportedPublicState,
} from "@/composables/music-quiz/useMusicQuiz";
import { useMusicQuizRevealCountdown } from "@/composables/music-quiz/useMusicQuizRevealCountdown";
import { $t } from "@/plugins/i18n";
import { computed, toValue, type MaybeRefOrGetter } from "vue";

/**
 * The TV dashboard's countdowns: the answer time while players answer, and the
 * wait for the next round (or the final results) at the reveal.
 */
export function useMusicQuizDashboardClock(
  state: MaybeRefOrGetter<MusicQuizSupportedPublicState | null>,
  currentRound: MaybeRefOrGetter<MusicQuizCurrentRound | null>,
) {
  const phase = computed(() => toValue(state)?.phase);

  const { remainingLabel: answerLabel, remainingFraction: answerFraction } =
    useMusicQuizAnswerDeadline({
      active: () => phase.value === "answering",
      deadline: () => toValue(currentRound)?.deadline,
      duration: () => toValue(state)?.answer_duration,
    });

  const {
    hasElapsed: revealElapsed,
    isScheduled: revealScheduled,
    remainingLabel: revealLabel,
  } = useMusicQuizRevealCountdown({
    active: () => phase.value === "reveal",
    autoAdvanceAt: () => toValue(currentRound)?.auto_advance_at,
  });

  const isAnswerUrgent = computed(
    () =>
      answerFraction.value !== null &&
      answerFraction.value <= MUSIC_QUIZ_URGENT_FRACTION,
  );

  const isFinalRound = computed(() => {
    const round = toValue(currentRound);
    const currentState = toValue(state);
    return (
      !!round &&
      !!currentState &&
      round.round_index + 1 >= currentState.round_count
    );
  });

  const revealWaitingText = computed(() =>
    $t(
      isFinalRound.value
        ? "providers.music_quiz.waiting_for_final_results"
        : "providers.music_quiz.waiting_for_next",
    ),
  );

  /** The header clock; undefined when there is nothing to count down. */
  const clock = computed<MusicQuizDashboardClock | undefined>(() => {
    if (phase.value === "answering") {
      return {
        value: answerLabel.value || "…",
        caption: $t("providers.music_quiz.dashboard_time_left"),
        urgent: isAnswerUrgent.value,
      };
    }
    if (phase.value !== "reveal" || !revealScheduled.value) return undefined;
    if (revealElapsed.value) {
      return { value: "", caption: revealWaitingText.value };
    }
    return {
      value: revealLabel.value,
      caption: $t(
        isFinalRound.value
          ? "providers.music_quiz.dashboard_final_results"
          : "providers.music_quiz.dashboard_next_round",
      ),
    };
  });

  /** The reveal countdown as one sentence, e.g. "Next round in 5s". */
  const revealCountdownText = computed(() => {
    if (phase.value !== "reveal" || !revealScheduled.value) return "";
    if (revealElapsed.value) return revealWaitingText.value;
    return $t(
      isFinalRound.value
        ? "providers.music_quiz.final_results_in"
        : "providers.music_quiz.next_round_in",
      [revealLabel.value],
    );
  });

  return {
    answerFraction,
    isAnswerUrgent,
    isFinalRound,
    clock,
    revealCountdownText,
  };
}
