<template>
  <div v-if="state.phase !== 'finished'" class="grid gap-4">
    <div
      v-if="state.phase === 'lobby'"
      class="bg-muted/40 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
      data-testid="music-quiz-playback-summary"
    >
      <Volume2
        class="text-muted-foreground size-4 shrink-0"
        aria-hidden="true"
      />
      <span class="font-medium">
        {{ `${$t("providers.music_quiz.playback")}: ${playbackSummary}` }}
      </span>
    </div>
    <MusicQuizLeaderboard
      :rows="leaderboardRows"
      :title="$t('players')"
      :hide-scores="state.phase === 'lobby'"
    />
  </div>

  <div v-else class="flex flex-col gap-3">
    <p class="text-muted-foreground text-center">{{ winnerText }}</p>
    <MusicQuizPodium v-if="leaderboardRows.length" :rows="leaderboardRows" />
    <MusicQuizGameAwards v-if="state.awards?.length" :awards="state.awards" />
    <MusicQuizLeaderboard
      :rows="leaderboardRows"
      :title="$t('providers.music_quiz.final_leaderboard')"
    />
  </div>
</template>

<script setup lang="ts">
import MusicQuizGameAwards from "@/components/music-quiz/MusicQuizGameAwards.vue";
import MusicQuizLeaderboard, {
  type MusicQuizLeaderboardRow,
} from "@/components/music-quiz/MusicQuizLeaderboard.vue";
import MusicQuizPodium from "@/components/music-quiz/MusicQuizPodium.vue";
import type { MusicQuizSupportedHostState } from "@/composables/music-quiz/useMusicQuiz";
import {
  getMusicQuizRoundScoreLabel,
  getMusicQuizWinnerText,
  rankMusicQuizPlayers,
} from "@/helpers/music_quiz";
import { $t } from "@/plugins/i18n";
import { Volume2 } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{ state: MusicQuizSupportedHostState }>();

const leaderboardRows = computed<MusicQuizLeaderboardRow[]>(() =>
  rankMusicQuizPlayers(props.state.players).map((player) => ({
    ...player,
    roundScoreLabel: getMusicQuizRoundScoreLabel(props.state, player.name),
  })),
);

const winnerText = computed(() =>
  getMusicQuizWinnerText(rankMusicQuizPlayers(props.state.players)),
);

const playbackSummary = computed(() => {
  const playback = props.state.playback;
  if (playback.mode === "remote") {
    return $t("providers.music_quiz.playback_summary_remote");
  }
  return playback.venue_player_name
    ? $t("providers.music_quiz.playback_summary_venue", [
        playback.venue_player_name,
      ])
    : $t("providers.music_quiz.playback_venue");
});
</script>
