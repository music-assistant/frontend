<template>
  <ul
    class="grid list-none gap-[0.9em] md:grid-cols-2"
    :class="isCrowded ? 'text-[0.85em]' : 'text-[1.08em]'"
    data-testid="music-quiz-dashboard-reveal-options"
    :aria-label="$t('providers.music_quiz.answer_choices')"
  >
    <MultipleChoiceDashboardOption
      v-for="(option, index) in options"
      :key="option.suggestion_id"
      :index="index"
      :label="option.label"
      :tone="option.correct ? 'correct' : 'wrong'"
      compact
      :max-lines="isCrowded ? 1 : 2"
    >
      <span
        v-if="option.pickers.length"
        class="ms-auto flex shrink-0 ps-[0.55em]"
        data-testid="dashboard-option-picks"
      >
        <MusicQuizAvatar
          v-for="name in option.visiblePickers"
          :key="name"
          :name="name"
          class="-ms-[0.55em] size-[2.6em] text-[0.62em] ring-[0.2em] ring-(--background)"
          aria-hidden="true"
        />
        <span
          v-if="option.hiddenCount"
          class="-ms-[0.55em] grid size-[2.6em] place-items-center rounded-full bg-(--muted) text-[0.62em] font-bold ring-[0.2em] ring-(--background)"
          aria-hidden="true"
        >
          +{{ option.hiddenCount }}
        </span>
        <span class="sr-only">
          {{
            $t("providers.music_quiz.dashboard_picked_by", [
              formatNameList(option.pickers),
            ])
          }}
        </span>
      </span>
    </MultipleChoiceDashboardOption>
  </ul>
</template>

<script setup lang="ts">
import type { MusicQuizPresentAnswerAdapterProps } from "@/components/music-quiz/adapter_contracts";
import MultipleChoiceDashboardOption from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoiceDashboardOption.vue";
import MusicQuizAvatar from "@/components/music-quiz/MusicQuizAvatar.vue";
import type {
  MusicQuizMultipleChoicePublicState,
  MusicQuizMultipleChoiceRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { formatNameList, getMusicQuizRoundPlayers } from "@/helpers/music_quiz";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

// Avatars beyond this collapse into "+N", so a popular option keeps its label.
const MAX_PICKERS_PER_OPTION = 4;
// The hero already spells out the answer, so tiles cut long labels short:
// to two lines, or to one smaller line with more options than this.
const MAX_ROOMY_OPTIONS = 4;

const props =
  defineProps<
    MusicQuizPresentAnswerAdapterProps<
      MusicQuizMultipleChoicePublicState,
      MusicQuizMultipleChoiceRound
    >
  >();

const isCrowded = computed(
  () => props.currentRound.suggestions.length > MAX_ROOMY_OPTIONS,
);

const options = computed(() => {
  const roundPlayers = getMusicQuizRoundPlayers(
    props.state.players,
    props.currentRound.round_index,
  );
  return props.currentRound.suggestions.map((option) => {
    const pickers = roundPlayers
      .filter(
        (player) => player.last_answer?.suggestion_id === option.suggestion_id,
      )
      .map((player) => player.name);
    const visiblePickers = pickers.slice(0, MAX_PICKERS_PER_OPTION);
    return {
      ...option,
      correct:
        option.suggestion_id === props.currentRound.correct_suggestion_id,
      pickers,
      visiblePickers,
      hiddenCount: pickers.length - visiblePickers.length,
    };
  });
});
</script>
