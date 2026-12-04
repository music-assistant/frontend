<template>
  <template v-if="state.phase === 'answering'">
    <template v-if="canAnswerRound">
      <p class="text-center text-lg font-bold">
        {{ $t("providers.music_quiz.choose_answer") }}
      </p>
      <MultipleChoicePlayerGrid
        :suggestions="currentRound.suggestions"
        :disabled="busy || !!state.you.answer"
        :selected-suggestion-id="state.you.answer?.suggestion_id ?? null"
        @select="submit"
      />
      <p
        v-if="state.you.answer"
        class="text-primary flex items-center justify-center gap-2 text-center font-semibold"
        role="status"
      >
        <Lock class="size-4" aria-hidden="true" />
        {{ lockedInText }}
      </p>
    </template>
    <p v-else class="text-muted-foreground text-center" role="status">
      {{ $t("providers.music_quiz.waiting_for_next") }}
    </p>
    <MultipleChoiceProgress
      :statuses="roundPlayerStatuses"
      :answered-count="answeredCount"
    />
  </template>

  <template v-else-if="state.phase === 'reveal'">
    <p
      v-if="!canAnswerRound"
      class="text-muted-foreground text-center"
      role="status"
    >
      {{ $t("providers.music_quiz.waiting_for_next") }}
    </p>
    <p
      v-else-if="!state.you.answer"
      class="text-destructive text-center font-semibold"
      role="status"
    >
      {{ $t("providers.music_quiz.no_answer_submitted") }}
    </p>
  </template>
</template>

<script setup lang="ts">
import type {
  MusicQuizPlayerAnswerAdapterEmits,
  MusicQuizPlayerAnswerAdapterProps,
} from "@/components/music-quiz/adapter_contracts";
import MultipleChoicePlayerGrid from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoicePlayerGrid.vue";
import MultipleChoiceProgress from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoiceProgress.vue";
import type {
  MusicQuizMultipleChoicePersonalizedState,
  MusicQuizMultipleChoiceRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { getMusicQuizRoundPlayers } from "@/helpers/music_quiz";
import { $t } from "@/plugins/i18n";
import { Lock } from "@lucide/vue";
import { computed } from "vue";

const props =
  defineProps<
    MusicQuizPlayerAnswerAdapterProps<
      MusicQuizMultipleChoicePersonalizedState,
      MusicQuizMultipleChoiceRound
    >
  >();
const emit =
  defineEmits<MusicQuizPlayerAnswerAdapterEmits<"multiple_choice">>();

const canAnswerRound = computed(
  () => props.state.you.active_from_round <= props.currentRound.round_index,
);
const roundPlayerStatuses = computed(() =>
  getMusicQuizRoundPlayers(props.state.players, props.currentRound.round_index),
);
const answeredCount = computed(
  () => roundPlayerStatuses.value.filter((player) => player.answered).length,
);

const lockedInText = computed(() => {
  const waiting = roundPlayerStatuses.value.length - answeredCount.value;
  return waiting > 0
    ? $t("providers.music_quiz.locked_in_waiting", [waiting])
    : $t("providers.music_quiz.locked_in_everyone");
});

function submit(suggestionId: string) {
  emit("submit", {
    answer_type: "multiple_choice",
    suggestion_id: suggestionId,
  });
}
</script>
