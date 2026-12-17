<template>
  <section
    class="flex flex-col gap-3"
    :aria-labelledby="titleId"
    data-testid="game-awards"
  >
    <h2 :id="titleId" class="text-base font-semibold">
      {{ $t("providers.music_quiz.stats_title") }}
    </h2>
    <ul
      class="list-none grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3"
      :class="{
        'md:grid-flow-col md:grid-cols-none md:auto-cols-[minmax(0,1fr)]':
          singleRow,
      }"
    >
      <li v-for="award in awards" :key="award.kind">
        <Card class="h-full gap-1 px-4 py-3">
          <span
            class="text-muted-foreground flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase"
          >
            <component
              :is="MUSIC_QUIZ_AWARDS[award.kind].icon"
              class="size-4 shrink-0"
              :class="MUSIC_QUIZ_AWARDS[award.kind].tone"
              aria-hidden="true"
            />
            {{ $t(MUSIC_QUIZ_AWARDS[award.kind].labelKey) }}
          </span>
          <strong class="text-lg break-words">{{
            formatNameList(award.names)
          }}</strong>
          <span class="text-primary text-sm font-semibold tabular-nums">
            {{ getMusicQuizAwardValueText(award) }}
          </span>
        </Card>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import {
  MUSIC_QUIZ_AWARDS,
  getMusicQuizAwardValueText,
} from "@/components/music-quiz/music_quiz_awards";
import { Card } from "@/components/ui/card";
import { formatNameList } from "@/helpers/music_quiz";
import type { MusicQuizAward } from "@/composables/music-quiz/useMusicQuiz";
import { $t } from "@/plugins/i18n";
import { useId } from "vue";

defineProps<{
  awards: MusicQuizAward[];
  /** From the md breakpoint up, keep every award on one row by narrowing the cards. */
  singleRow?: boolean;
}>();

const titleId = useId();
</script>
