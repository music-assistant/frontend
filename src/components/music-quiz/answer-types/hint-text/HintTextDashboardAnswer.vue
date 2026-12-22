<template>
  <div class="flex flex-col items-center gap-[1.2em]">
    <HintTextMask :mask="currentRound.mask" size="tv" />
    <HintTextHintStatus :round="currentRound" size="tv" />
    <MusicQuizDashboardPlayerRail
      v-if="railPlayers.length"
      class="w-full"
      :players="railPlayers"
      :done-label="$t('providers.music_quiz.dashboard_guessed')"
    />
  </div>
</template>

<script setup lang="ts">
import type { MusicQuizPresentAnswerAdapterProps } from "@/components/music-quiz/adapter_contracts";
import HintTextHintStatus from "@/components/music-quiz/answer-types/hint-text/HintTextHintStatus.vue";
import HintTextMask from "@/components/music-quiz/answer-types/hint-text/HintTextMask.vue";
import MusicQuizDashboardPlayerRail from "@/components/music-quiz/dashboard/MusicQuizDashboardPlayerRail.vue";
import type {
  MusicQuizTitleRevealPublicState,
  MusicQuizTitleRevealRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { getMusicQuizRoundPlayers } from "@/helpers/music_quiz";
import { getHintTextSolvers } from "@/helpers/music_quiz_hint_text";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

const props =
  defineProps<
    MusicQuizPresentAnswerAdapterProps<
      MusicQuizTitleRevealPublicState,
      MusicQuizTitleRevealRound
    >
  >();

// whoever guessed the title comes first, fastest first
const railPlayers = computed(() => {
  const players = getMusicQuizRoundPlayers(
    props.state.players,
    props.currentRound.round_index,
  );
  return [
    ...getHintTextSolvers(players),
    ...players.filter((player) => player.solved_rank === null),
  ].map((player) => ({
    name: player.name,
    done: player.solved_rank !== null,
  }));
});
</script>
