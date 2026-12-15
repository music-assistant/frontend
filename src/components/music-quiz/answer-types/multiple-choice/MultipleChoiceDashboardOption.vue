<template>
  <li
    class="flex min-w-0 items-center gap-x-[0.7em] gap-y-[0.45em] rounded-[1.1em] font-semibold transition-opacity duration-300 motion-reduce:transition-none"
    :class="[
      TONE_CLASSES[tone],
      compact ? 'px-[0.8em] py-[0.55em]' : 'px-[1em] py-[0.75em]',
      { 'flex-wrap': maxLines !== 1 },
    ]"
    data-testid="dashboard-option"
    :data-tone="tone"
  >
    <!-- One unit, so what the slot adds wraps under a long label instead of squeezing it -->
    <span
      class="flex min-w-0 flex-auto items-center"
      :class="compact ? 'gap-[0.7em]' : 'gap-[0.9em]'"
    >
      <span
        class="grid size-[1.9em] shrink-0 place-items-center rounded-[0.5em] text-[0.85em] font-extrabold"
        :class="
          tone === 'correct' ? 'bg-green-600 text-white' : 'bg-foreground/10'
        "
        aria-hidden="true"
      >
        <Check
          v-if="tone === 'correct'"
          class="size-[1.1em]"
          :stroke-width="3.5"
        />
        <template v-else>{{ letter }}</template>
      </span>
      <span
        class="min-w-0 leading-[1.15]"
        :class="maxLines ? LINE_CLASSES[maxLines] : 'break-words'"
      >
        {{ label }}
        <span v-if="tone === 'correct'" class="sr-only">
          {{ $t("providers.music_quiz.correct") }}
        </span>
      </span>
    </span>
    <slot />
  </li>
</template>

<script setup lang="ts">
import { $t } from "@/plugins/i18n";
import { Check } from "@lucide/vue";
import { computed } from "vue";

export type MultipleChoiceDashboardOptionTone = "neutral" | "correct" | "wrong";

const TONE_CLASSES: Record<MultipleChoiceDashboardOptionTone, string> = {
  neutral: "bg-foreground/10",
  correct:
    "bg-green-500/20 ring-[0.13em] ring-green-600 ring-inset dark:ring-green-400",
  wrong: "bg-foreground/10 opacity-55",
};

const LINE_CLASSES: Record<1 | 2, string> = {
  1: "truncate",
  2: "line-clamp-2 break-words",
};

const OPTION_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const props = withDefaults(
  defineProps<{
    /** Position of the option, shown as its letter. */
    index: number;
    label: string;
    tone?: MultipleChoiceDashboardOptionTone;
    /** Tighter padding, for the reveal where each option also lists its pickers. */
    compact?: boolean;
    /** Cut a long label short after this many lines; unset shows all of it. */
    maxLines?: 1 | 2;
  }>(),
  { tone: "neutral", compact: false, maxLines: undefined },
);

const letter = computed(
  () => OPTION_LETTERS[props.index] ?? String(props.index + 1),
);
</script>
