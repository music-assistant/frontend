<template>
  <div
    v-if="state.phase === 'answering'"
    class="flex min-h-0 flex-col gap-[1.2em]"
    data-testid="music-quiz-dashboard-answering"
  >
    <component
      :is="definition.game.adapters.dashboard"
      v-if="definition.game.adapters.dashboard"
      class="flex-1"
      :state="state"
      :current-round="currentRound"
      :answering-prompt-key="definition.game.answeringPromptKey"
    />
    <component
      :is="definition.answer.adapters.dashboard"
      v-if="definition.answer.adapters.dashboard"
      :state="state"
      :current-round="currentRound"
    />
  </div>

  <div
    v-else
    class="grid min-h-0 gap-[2em] md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
    data-testid="music-quiz-dashboard-reveal-layout"
  >
    <div class="flex min-h-0 min-w-0 flex-col justify-between gap-[1.2em]">
      <component
        :is="definition.game.adapters.dashboard"
        v-if="definition.game.adapters.dashboard"
        :state="state"
        :current-round="currentRound"
        :answering-prompt-key="definition.game.answeringPromptKey"
      />
      <component
        :is="definition.answer.adapters.dashboardReveal"
        v-if="definition.answer.adapters.dashboardReveal"
        :state="state"
        :current-round="currentRound"
      />
    </div>
    <MusicQuizDashboardLeaderboard
      class="self-start"
      :rows="leaderboardRows"
      round-stats
    />
  </div>
</template>

<script setup lang="ts">
import MusicQuizDashboardLeaderboard, {
  type MusicQuizDashboardLeaderboardRow,
} from "@/components/music-quiz/dashboard/MusicQuizDashboardLeaderboard.vue";
import type { ResolvedMusicQuizDefinition } from "@/components/music-quiz/game_types";
import type {
  MusicQuizCurrentRound,
  MusicQuizSupportedPublicState,
} from "@/composables/music-quiz/useMusicQuiz";

/** A round on the TV: the game's hero and the answer area, plus the board at the reveal. */
defineProps<{
  state: MusicQuizSupportedPublicState;
  currentRound: MusicQuizCurrentRound;
  definition: ResolvedMusicQuizDefinition;
  leaderboardRows: MusicQuizDashboardLeaderboardRow[];
}>();
</script>
