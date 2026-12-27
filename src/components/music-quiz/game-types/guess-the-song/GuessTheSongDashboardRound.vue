<template>
  <div
    v-if="state.phase === 'reveal'"
    class="flex min-h-0 items-center gap-[1.6em] overflow-hidden max-md:flex-col max-md:items-start"
    data-testid="guess-the-song-dashboard-reveal"
  >
    <img
      v-if="imageUrl"
      :src="imageUrl"
      alt=""
      class="size-[13.5em] shrink-0 rounded-[1.1em] bg-foreground/10 object-cover"
    />
    <div
      v-else
      class="grid size-[13.5em] shrink-0 place-items-center rounded-[1.1em] bg-foreground/10 text-foreground/40"
      data-testid="guess-the-song-dashboard-cover-placeholder"
    >
      <Disc3 class="size-[6em]" aria-hidden="true" />
    </div>
    <div class="flex min-w-0 flex-col items-start gap-[0.5em]">
      <p
        v-if="currentRound.result"
        class="text-[0.9em] font-bold tracking-[0.14em] text-foreground/60 uppercase"
      >
        {{ getMusicQuizRoundResultText(currentRound.result) }}
      </p>
      <h2
        class="line-clamp-3 text-[2.2em] leading-[1.08] font-extrabold text-balance break-words"
        data-testid="guess-the-song-dashboard-answer"
      >
        {{ currentRound.answer_label }}
      </h2>
      <!-- w-fit leaves the pill's own centring no room, so it starts at the text's edge -->
      <div class="mt-[0.3em] w-fit max-w-full">
        <MusicQuizRoundFastest :fastest="currentRound.fastest" />
      </div>
    </div>
  </div>

  <div
    v-else
    class="flex min-h-0 flex-col items-center justify-center gap-[0.8em] overflow-hidden text-center"
    data-testid="guess-the-song-dashboard-listening"
  >
    <!-- min-h-0: the bars give way first when the options below need the room -->
    <div class="flex h-[5em] min-h-0 items-end gap-[0.5em]" aria-hidden="true">
      <span
        v-for="bar in EQUALIZER_BARS"
        :key="bar"
        class="quiz-eq-bar h-full w-[0.9em] rounded-[0.5em] bg-(--primary)"
      ></span>
    </div>
    <p
      v-if="answeringPromptKey"
      class="text-[2.6em] leading-[1.1] font-extrabold"
      data-testid="music-quiz-dashboard-listening"
    >
      {{ $t(answeringPromptKey) }}
    </p>
    <p class="text-[1.15em] font-medium text-foreground/60">
      {{ $t("providers.music_quiz.dashboard_answer_on_phone") }}
    </p>
  </div>
</template>

<script setup lang="ts">
import type { MusicQuizDashboardGameAdapterProps } from "@/components/music-quiz/adapter_contracts";
import MusicQuizRoundFastest from "@/components/music-quiz/MusicQuizRoundFastest.vue";
import type {
  MusicQuizGuessTheSongPublicState,
  MusicQuizGuessTheSongRound,
  MusicQuizTitleRevealPublicState,
  MusicQuizTitleRevealRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { getMusicQuizRoundResultText } from "@/helpers/music_quiz_round_result";
import { getMediaImageUrl } from "@/helpers/utils";
import { $t } from "@/plugins/i18n";
import { Disc3 } from "@lucide/vue";
import { computed } from "vue";

// Bars of the "now listening" equalizer; each gets its own phase in the stylesheet.
const EQUALIZER_BARS = 7;

const props =
  defineProps<
    MusicQuizDashboardGameAdapterProps<
      MusicQuizGuessTheSongPublicState | MusicQuizTitleRevealPublicState,
      MusicQuizGuessTheSongRound | MusicQuizTitleRevealRound
    >
  >();

const imageUrl = computed(() =>
  getMediaImageUrl(props.currentRound.image_url ?? ""),
);
</script>

<style scoped>
/* Cast receivers lack the individual scale property, so animate transform */
.quiz-eq-bar {
  transform-origin: bottom;
  animation: quiz-eq 1s ease-in-out infinite alternate;
}

.quiz-eq-bar:nth-child(2) {
  animation-delay: -0.3s;
}
.quiz-eq-bar:nth-child(3) {
  animation-delay: -0.7s;
}
.quiz-eq-bar:nth-child(4) {
  animation-delay: -0.15s;
}
.quiz-eq-bar:nth-child(5) {
  animation-delay: -0.55s;
}
.quiz-eq-bar:nth-child(6) {
  animation-delay: -0.9s;
}
.quiz-eq-bar:nth-child(7) {
  animation-delay: -0.4s;
}

@keyframes quiz-eq {
  from {
    transform: scaleY(0.22);
  }
  to {
    transform: scaleY(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .quiz-eq-bar {
    animation: none;
    transform: scaleY(0.6);
  }
}
</style>
