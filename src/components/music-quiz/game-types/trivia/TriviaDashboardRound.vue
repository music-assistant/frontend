<template>
  <div
    v-if="state.phase === 'reveal'"
    class="flex min-h-0 flex-col items-start gap-[0.5em] overflow-hidden"
    data-testid="trivia-dashboard-reveal"
  >
    <p
      class="text-[1.4em] leading-[1.25] font-semibold text-balance text-foreground/75"
      data-testid="trivia-question"
    >
      {{ currentRound.question }}
    </p>
    <p
      class="mt-[0.6em] text-[0.9em] font-bold tracking-[0.14em] text-foreground/60 uppercase"
    >
      {{ $t("providers.music_quiz.answer_was") }}
    </p>
    <h2
      class="line-clamp-3 text-[2.4em] leading-[1.08] font-extrabold text-balance break-words"
      data-testid="trivia-answer"
    >
      {{ currentRound.answer_label }}
    </h2>
    <p
      v-if="currentRound.result"
      class="text-[0.9em] font-bold tracking-[0.14em] text-foreground/60 uppercase"
    >
      {{ getMusicQuizRoundResultText(currentRound.result) }}
    </p>
    <!-- w-fit leaves the pill's own centring no room, so it starts at the text's edge -->
    <div class="mt-[0.3em] w-fit max-w-full">
      <MusicQuizRoundFastest :fastest="currentRound.fastest" />
    </div>
  </div>

  <div
    v-else
    class="flex min-h-0 flex-col items-center overflow-hidden text-center"
  >
    <!-- centred by its margins: a question too long for the room loses its end, not its start -->
    <p
      class="my-auto max-w-[30em] text-[2.4em] leading-[1.15] font-extrabold text-balance"
      data-testid="trivia-question"
    >
      {{ currentRound.question }}
    </p>
  </div>
</template>

<script setup lang="ts">
import type { MusicQuizDashboardGameAdapterProps } from "@/components/music-quiz/adapter_contracts";
import MusicQuizRoundFastest from "@/components/music-quiz/MusicQuizRoundFastest.vue";
import type {
  MusicQuizTriviaPublicState,
  MusicQuizTriviaRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { getMusicQuizRoundResultText } from "@/helpers/music_quiz_round_result";
import { $t } from "@/plugins/i18n";

defineProps<
  MusicQuizDashboardGameAdapterProps<
    MusicQuizTriviaPublicState,
    MusicQuizTriviaRound
  >
>();
</script>
