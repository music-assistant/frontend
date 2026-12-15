<template>
  <div class="flex min-h-0 flex-1 flex-col items-center gap-[3vh]">
    <HintTextMask :mask="currentRound.mask" :size="maskSize" />
    <HintTextHintStatus :round="currentRound" size="tv" />
    <!-- the title comes first: the players take the room left and give way when no row fits -->
    <div
      v-if="roundPlayerStatuses.length"
      ref="playersArea"
      class="min-h-0 w-full flex-1"
    >
      <HintTextProgress
        v-if="playersAreaHeight >= MIN_PLAYERS_AREA_HEIGHT"
        class="max-h-full"
        :statuses="roundPlayerStatuses"
        scrollable
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { MusicQuizPresentAnswerAdapterProps } from "@/components/music-quiz/adapter_contracts";
import HintTextHintStatus from "@/components/music-quiz/answer-types/hint-text/HintTextHintStatus.vue";
import HintTextMask from "@/components/music-quiz/answer-types/hint-text/HintTextMask.vue";
import HintTextProgress from "@/components/music-quiz/answer-types/hint-text/HintTextProgress.vue";
import type {
  MusicQuizTitleRevealPublicState,
  MusicQuizTitleRevealRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { getMusicQuizRoundPlayers } from "@/helpers/music_quiz";
import { useElementSize } from "@vueuse/core";
import { computed, useTemplateRef } from "vue";

// the server allows titles up to 60 characters; past this length the tv cells
// can wrap to a third row, which does not fit a 540p TV
const MAX_TV_MASK_LENGTH = 45;
// px the players card needs for its header and one row of players
const MIN_PLAYERS_AREA_HEIGHT = 128;

const props =
  defineProps<
    MusicQuizPresentAnswerAdapterProps<
      MusicQuizTitleRevealPublicState,
      MusicQuizTitleRevealRound
    >
  >();

// 0 until measured, so the card only appears once there is room for it
const { height: playersAreaHeight } = useElementSize(
  useTemplateRef("playersArea"),
);

const maskSize = computed(() =>
  props.currentRound.mask.length > MAX_TV_MASK_LENGTH ? "tv-compact" : "tv",
);
const roundPlayerStatuses = computed(() =>
  getMusicQuizRoundPlayers(props.state.players, props.currentRound.round_index),
);
</script>
