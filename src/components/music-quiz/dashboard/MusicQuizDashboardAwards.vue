<template>
  <section
    class="rounded-[1.2em] bg-foreground/5 px-[1.4em] py-[1em]"
    :aria-label="$t('providers.music_quiz.stats_title')"
    data-testid="game-awards"
  >
    <!-- One grid for all rows, so the names and values line up whatever the labels' length -->
    <ul
      class="grid list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-[1.1em] gap-y-[0.55em]"
    >
      <li v-for="award in awards" :key="award.kind" class="contents">
        <span
          class="flex items-center gap-[0.5em] text-[0.72em] font-bold tracking-[0.03em] whitespace-nowrap text-foreground/60 uppercase"
        >
          <component
            :is="MUSIC_QUIZ_AWARDS[award.kind].icon"
            class="size-[1.4em] shrink-0"
            :class="MUSIC_QUIZ_AWARDS[award.kind].tone"
            aria-hidden="true"
          />
          {{ $t(MUSIC_QUIZ_AWARDS[award.kind].labelKey) }}
        </span>
        <strong class="truncate text-[1.15em] leading-tight font-bold">
          {{ formatNameList(award.names) }}
        </strong>
        <span
          class="text-end font-bold whitespace-nowrap text-primary tabular-nums"
        >
          {{ getMusicQuizAwardValueText(award) }}
        </span>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import {
  MUSIC_QUIZ_AWARDS,
  getMusicQuizAwardValueText,
} from "@/components/music-quiz/music_quiz_awards";
import type { MusicQuizAward } from "@/composables/music-quiz/useMusicQuiz";
import { formatNameList } from "@/helpers/music_quiz";
import { $t } from "@/plugins/i18n";

defineProps<{ awards: MusicQuizAward[] }>();
</script>
