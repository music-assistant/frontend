<template>
  <header class="flex flex-wrap items-center gap-x-[2em] gap-y-[1em]">
    <div class="flex min-w-[min(100%,16em)] flex-1 items-center gap-[0.9em]">
      <span
        class="grid size-[3em] shrink-0 place-items-center rounded-[0.8em] bg-primary/10 text-primary"
        aria-hidden="true"
      >
        <component :is="icon" class="size-[1.7em]" />
      </span>
      <div class="min-w-0">
        <h1
          class="truncate text-[1.7em] leading-[1.1] font-bold text-foreground/95"
        >
          {{ title }}
        </h1>
        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          class="mt-[0.3em] truncate text-[0.9em] font-semibold tracking-[0.14em] text-foreground/55 uppercase"
        >
          {{ phaseLabel }}
        </p>
      </div>
    </div>

    <div v-if="progress" class="flex flex-col items-end gap-[0.5em]">
      <ol
        v-if="segments.length"
        class="flex w-[min(100%,24em)] list-none gap-[0.35em]"
        aria-hidden="true"
      >
        <li
          v-for="segment in segments"
          :key="segment.index"
          class="h-[0.5em] w-[1.6em] min-w-[0.3em] shrink rounded-full"
          :class="SEGMENT_CLASSES[segment.state]"
          :data-state="segment.state"
        ></li>
      </ol>
      <div
        v-else
        class="h-[0.5em] w-[16em] max-w-full overflow-hidden rounded-full bg-foreground/10"
        aria-hidden="true"
        data-testid="music-quiz-dashboard-progress-bar"
      >
        <div
          class="h-full rounded-full bg-(--primary)"
          :style="{ width: `${playedFraction * 100}%` }"
        ></div>
      </div>
      <p
        class="text-[0.95em] font-semibold text-foreground/65"
        data-testid="music-quiz-dashboard-round"
      >
        {{ progress.label }}
      </p>
    </div>

    <div
      v-if="clock"
      class="flex min-w-[4.6em] flex-col items-center leading-none"
      role="timer"
      data-testid="music-quiz-dashboard-clock"
    >
      <span
        v-if="clock.value"
        class="text-[3.1em] font-extrabold tabular-nums"
        :class="clock.urgent ? 'text-destructive' : 'text-foreground'"
      >
        {{ clock.value }}
      </span>
      <span
        class="mt-[0.35em] text-[0.72em] font-bold tracking-[0.1em] whitespace-nowrap text-foreground/60 uppercase"
      >
        {{ clock.caption }}
      </span>
    </div>

    <div
      v-if="joinLink"
      class="flex items-center gap-[0.6em] text-[0.85em] leading-[1.25] font-semibold text-foreground/65"
      data-testid="music-quiz-dashboard-late-join"
    >
      <MusicQuizDashboardQr
        :join-link="joinLink"
        class="size-[4.6em] shrink-0 rounded-[0.6em] p-[0.35em]"
      />
      <span class="max-w-[5em]">
        {{ $t("providers.music_quiz.dashboard_join_anytime") }}
      </span>
    </div>
  </header>
</template>

<script setup lang="ts">
import MusicQuizDashboardQr from "@/components/music-quiz/dashboard/MusicQuizDashboardQr.vue";
import { $t } from "@/plugins/i18n";
import { computed, type Component } from "vue";

export interface MusicQuizDashboardRoundProgress {
  /** Zero-based index of the current round. */
  index: number;
  count: number;
  /** Mark every round played, e.g. once the quiz is over. */
  complete?: boolean;
  /** Read under the segments, e.g. "Round 3 / 10". */
  label: string;
}

export interface MusicQuizDashboardClock {
  /** The big number; leave empty to show only the caption. */
  value: string;
  caption: string;
  urgent?: boolean;
}

type SegmentState = "done" | "current" | "upcoming";

const SEGMENT_CLASSES: Record<SegmentState, string> = {
  done: "bg-(--primary) opacity-50",
  current: "bg-(--primary)",
  upcoming: "bg-foreground/10",
};

// A longer quiz shows one bar: its rounds would not fit as separate segments.
const MAX_ROUND_SEGMENTS = 20;

const props = defineProps<{
  icon: Component;
  title: string;
  phaseLabel: string;
  progress?: MusicQuizDashboardRoundProgress;
  clock?: MusicQuizDashboardClock;
  /** Shows a small join QR for players arriving late. */
  joinLink?: string;
}>();

const segments = computed(() => {
  const progress = props.progress;
  if (!progress || progress.count > MAX_ROUND_SEGMENTS) return [];
  return Array.from({ length: progress.count }, (_, index) => ({
    index,
    state: segmentState(progress, index),
  }));
});

const playedFraction = computed(() => {
  const progress = props.progress;
  if (!progress) return 0;
  return progress.complete ? 1 : (progress.index + 1) / progress.count;
});

function segmentState(
  progress: MusicQuizDashboardRoundProgress,
  index: number,
): SegmentState {
  if (progress.complete || index < progress.index) return "done";
  return index === progress.index ? "current" : "upcoming";
}
</script>
