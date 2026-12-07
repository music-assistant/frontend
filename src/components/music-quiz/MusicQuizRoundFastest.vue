<template>
  <!-- Stays mounted so screen readers announce the line when it appears -->
  <div role="status" class="contents">
    <p
      v-if="fastest"
      class="bg-primary/10 text-foreground mx-auto flex w-fit max-w-full items-center gap-2 rounded-full px-4 py-2 font-semibold"
      data-testid="round-fastest"
    >
      <Zap
        class="size-4 shrink-0 text-yellow-600 dark:text-yellow-400"
        aria-hidden="true"
      />
      <span class="min-w-0 truncate">{{
        $t("providers.music_quiz.stats_round_fastest", [fastest.name])
      }}</span>
      <span class="text-primary shrink-0 tabular-nums">
        {{ formatAnswerSeconds(fastest.seconds) }}
      </span>
    </p>
  </div>
</template>

<script setup lang="ts">
import type { MusicQuizFastestAnswer } from "@/composables/music-quiz/useMusicQuiz";
import { formatAnswerSeconds } from "@/helpers/music_quiz_stats";
import { $t } from "@/plugins/i18n";
import { Zap } from "@lucide/vue";

defineProps<{ fastest?: MusicQuizFastestAnswer | null }>();
</script>
