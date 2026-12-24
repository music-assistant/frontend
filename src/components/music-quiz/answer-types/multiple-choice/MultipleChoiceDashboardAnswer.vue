<template>
  <div class="flex flex-col gap-[1.2em]">
    <ul
      class="grid list-none gap-[0.9em]"
      :class="gridClass"
      data-testid="music-quiz-dashboard-options"
      :aria-label="$t('providers.music_quiz.answer_choices')"
    >
      <MultipleChoiceDashboardOption
        v-for="(option, index) in currentRound.suggestions"
        :key="option.suggestion_id"
        :index="index"
        :label="option.label"
      />
    </ul>
    <MusicQuizDashboardPlayerRail
      :players="railPlayers"
      :done-label="$t('providers.music_quiz.dashboard_answered')"
    />
  </div>
</template>

<script setup lang="ts">
import type { MusicQuizPresentAnswerAdapterProps } from "@/components/music-quiz/adapter_contracts";
import MultipleChoiceDashboardOption from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoiceDashboardOption.vue";
import MusicQuizDashboardPlayerRail from "@/components/music-quiz/dashboard/MusicQuizDashboardPlayerRail.vue";
import type {
  MusicQuizMultipleChoicePublicState,
  MusicQuizMultipleChoiceRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { getMusicQuizRoundPlayers } from "@/helpers/music_quiz";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

const props =
  defineProps<
    MusicQuizPresentAnswerAdapterProps<
      MusicQuizMultipleChoicePublicState,
      MusicQuizMultipleChoiceRound
    >
  >();

// At most this many rows of options, so the game's hero above keeps its room.
const MAX_OPTION_ROWS = 2;
const MIN_OPTION_COLUMNS = 2;
const GRID_CLASSES: Record<number, string> = {
  2: "text-[1.35em] md:grid-cols-2",
  3: "text-[1.1em] md:grid-cols-3",
  4: "text-[1.1em] md:grid-cols-4",
};

const gridClass = computed(() => {
  const columns = Math.ceil(
    props.currentRound.suggestions.length / MAX_OPTION_ROWS,
  );
  return GRID_CLASSES[Math.max(columns, MIN_OPTION_COLUMNS)];
});

const railPlayers = computed(() =>
  getMusicQuizRoundPlayers(
    props.state.players,
    props.currentRound.round_index,
  ).map((player) => ({ name: player.name, done: player.answered })),
);
</script>
