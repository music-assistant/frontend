<template>
  <TriviaQuestion :round="currentRound" />
  <!-- Pinned to the bottom like Guess the Song; order-last + sticky only work
       as a direct child of the stage's flex section. -->
  <div
    v-if="state.phase === 'reveal'"
    class="bg-background sticky bottom-[var(--device-inset-bottom,0px)] order-last z-10 flex justify-center pt-2 pb-1"
  >
    <Button
      class="w-full max-w-sm"
      size="lg"
      :disabled="readyDisabled"
      data-testid="trivia-ready"
      @click="markReady"
    >
      <Check class="size-4" />
      {{ readyLabel }}
    </Button>
  </div>
</template>

<script setup lang="ts">
import type {
  MusicQuizPlayerGameAdapterEmits,
  MusicQuizPlayerGameAdapterProps,
} from "@/components/music-quiz/adapter_contracts";
import TriviaQuestion from "@/components/music-quiz/game-types/trivia/TriviaQuestion.vue";
import { Button } from "@/components/ui/button";
import type {
  MusicQuizTriviaPersonalizedState,
  MusicQuizTriviaRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { useMusicQuizOptimisticReady } from "@/composables/music-quiz/useMusicQuizOptimisticReady";
import { useMusicQuizRevealCountdown } from "@/composables/music-quiz/useMusicQuizRevealCountdown";
import { $t } from "@/plugins/i18n";
import { Check } from "@lucide/vue";
import { computed } from "vue";

const props =
  defineProps<
    MusicQuizPlayerGameAdapterProps<
      MusicQuizTriviaPersonalizedState,
      MusicQuizTriviaRound
    >
  >();
const emit = defineEmits<MusicQuizPlayerGameAdapterEmits>();

const isFinalRound = computed(
  () => props.currentRound.round_index + 1 >= props.state.round_count,
);
const { hasElapsed, isScheduled, remainingLabel } = useMusicQuizRevealCountdown(
  {
    active: () => props.state.phase === "reveal",
    autoAdvanceAt: () => props.currentRound.auto_advance_at,
  },
);
const { isReady, markReady } = useMusicQuizOptimisticReady({
  ready: () => props.state.you.ready,
  busy: () => props.busy,
  roundIndex: () => props.currentRound.round_index,
  onReady: () => emit("ready"),
});
const readyDisabled = computed(() => props.busy || isReady.value);
const readyLabel = computed(() => {
  if (isScheduled.value && !hasElapsed.value) {
    return $t(
      props.state.you.ready
        ? isFinalRound.value
          ? "providers.music_quiz.waiting_for_final_results_countdown"
          : "providers.music_quiz.waiting_for_next_round_countdown"
        : isFinalRound.value
          ? "providers.music_quiz.ready_for_final_results_countdown"
          : "providers.music_quiz.ready_for_next_round_countdown",
      [remainingLabel.value],
    );
  }

  return $t(
    props.state.you.ready
      ? isFinalRound.value
        ? "providers.music_quiz.waiting_for_final_results"
        : "providers.music_quiz.waiting_for_next"
      : isFinalRound.value
        ? "providers.music_quiz.ready_for_final_results"
        : "providers.music_quiz.ready",
  );
});
</script>
