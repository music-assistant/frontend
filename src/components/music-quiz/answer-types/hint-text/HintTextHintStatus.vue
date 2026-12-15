<template>
  <div
    class="flex w-full flex-col items-center gap-2"
    :class="sizeClasses.root"
  >
    <Progress
      :model-value="hintPercent"
      :aria-label="hintLabel"
      class="w-full"
    />
    <p class="text-muted-foreground text-center" :class="sizeClasses.label">
      {{ hintLabel }} · {{ typoLabel }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { Progress } from "@/components/ui/progress";
import type { MusicQuizHintTextRound } from "@/composables/music-quiz/useMusicQuiz";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

const FULL_PERCENT = 100;

const SIZE_CLASSES = {
  md: { root: "max-w-md", label: "text-sm" },
  tv: { root: "max-w-3xl", label: "text-[clamp(1rem,1.6vw,1.6rem)]" },
} as const;

const props = withDefaults(
  defineProps<{
    round: MusicQuizHintTextRound;
    size?: keyof typeof SIZE_CLASSES;
  }>(),
  { size: "md" },
);

const sizeClasses = computed(() => SIZE_CLASSES[props.size]);
const hintPercent = computed(() =>
  props.round.hint_count
    ? (props.round.revealed_count / props.round.hint_count) * FULL_PERCENT
    : 0,
);
const hintLabel = computed(() =>
  $t("providers.music_quiz.title_reveal_hints_progress", [
    props.round.revealed_count,
    props.round.hint_count,
  ]),
);
const typoLabel = computed(() => {
  const count = props.round.allowed_typos;
  return count
    ? $t("providers.music_quiz.title_reveal_typos_allowed", count, {
        named: { count },
      })
    : $t("providers.music_quiz.title_reveal_exact_spelling");
});
</script>
