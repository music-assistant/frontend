<template>
  <Card
    class="gap-2 px-4 py-3"
    role="region"
    :aria-labelledby="titleId"
    data-testid="personal-stats"
  >
    <h2 :id="titleId" class="text-base font-semibold">
      {{ $t("providers.music_quiz.personal_title") }}
    </h2>
    <dl class="grid grid-cols-2 gap-3">
      <div class="flex flex-col">
        <dt class="text-muted-foreground flex items-center gap-1.5 text-sm">
          <Target
            class="size-4 text-green-700 dark:text-green-400"
            aria-hidden="true"
          />
          {{ $t("providers.music_quiz.personal_correct") }}
        </dt>
        <dd class="text-2xl font-bold tabular-nums">
          {{ stats.rounds_correct }}/{{ stats.rounds_played }}
        </dd>
      </div>
      <div class="flex flex-col">
        <dt class="text-muted-foreground flex items-center gap-1.5 text-sm">
          <Zap
            class="size-4 text-yellow-600 dark:text-yellow-400"
            aria-hidden="true"
          />
          {{ $t("providers.music_quiz.award_fastest") }}
        </dt>
        <dd class="text-2xl font-bold tabular-nums">
          <template v-if="stats.fastest_seconds === null">
            <span aria-hidden="true">{{ NO_FASTEST_ANSWER }}</span>
            <span class="sr-only">
              {{ $t("providers.music_quiz.personal_no_fastest") }}
            </span>
          </template>
          <template v-else>
            {{ formatAnswerSeconds(stats.fastest_seconds) }}
          </template>
        </dd>
      </div>
    </dl>
  </Card>
</template>

<script setup lang="ts">
import { Card } from "@/components/ui/card";
import type { MusicQuizPlayerStats } from "@/composables/music-quiz/useMusicQuiz";
import { formatAnswerSeconds } from "@/helpers/music_quiz_stats";
import { $t } from "@/plugins/i18n";
import { Target, Zap } from "@lucide/vue";
import { useId } from "vue";

const NO_FASTEST_ANSWER = "–";

defineProps<{ stats: MusicQuizPlayerStats }>();

const titleId = useId();
</script>
