<template>
  <!-- Screen readers hear this result from the view's round status line. -->
  <div
    v-if="summary"
    class="animate-in fade-in zoom-in-95 flex flex-col items-center gap-1 rounded-xl px-4 py-5 text-center duration-300 motion-reduce:animate-none"
    :class="TONES[summary.outcome]"
    data-testid="round-result-banner"
  >
    <component
      :is="ICONS[summary.outcome]"
      class="mb-1 size-12"
      aria-hidden="true"
    />
    <h2 class="text-2xl font-extrabold">{{ summary.title }}</h2>
    <p v-if="summary.detail" class="text-foreground text-base font-semibold">
      {{ summary.detail }}
    </p>
    <ul
      v-if="results.length > 1"
      class="mt-2 flex list-none flex-wrap justify-center gap-2"
    >
      <li
        v-for="result in results"
        :key="result.key"
        class="bg-background/60 text-foreground flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-semibold"
      >
        <CircleCheck
          v-if="result.correct"
          class="size-4 text-green-700 dark:text-green-400"
          aria-hidden="true"
        />
        <CircleX v-else class="text-destructive size-4" aria-hidden="true" />
        <span class="sr-only">
          {{
            $t(
              result.correct
                ? "providers.music_quiz.correct"
                : "providers.music_quiz.incorrect",
            )
          }}
        </span>
        {{ result.label }}
        <span>+{{ formatNumber(result.points) }}</span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { formatNumber } from "@/helpers/format_number";
import {
  getMusicQuizRoundSummary,
  type MusicQuizRoundOutcome,
  type MusicQuizRoundResult,
} from "@/helpers/music_quiz_round_result";
import { $t } from "@/plugins/i18n";
import { CircleCheck, CircleX, TimerOff } from "@lucide/vue";
import { computed, type Component } from "vue";

const TONES: Record<MusicQuizRoundOutcome, string> = {
  correct: "bg-green-500/15 text-green-700 dark:text-green-400",
  incorrect: "bg-red-500/10 text-destructive",
  missed: "bg-muted text-muted-foreground",
};
const ICONS: Record<MusicQuizRoundOutcome, Component> = {
  correct: CircleCheck,
  incorrect: CircleX,
  missed: TimerOff,
};

const props = defineProps<{
  results: MusicQuizRoundResult[];
  answered: boolean;
}>();

const summary = computed(() =>
  getMusicQuizRoundSummary(props.results, props.answered),
);
</script>
