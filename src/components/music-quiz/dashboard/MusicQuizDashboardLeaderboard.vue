<template>
  <section
    class="flex min-h-0 flex-col gap-[0.12em] rounded-[1.2em] bg-foreground/5 px-[1.1em] py-[1em]"
    :aria-label="title"
  >
    <h2 class="mb-[0.45em] px-[0.5em] text-[1.1em] font-bold">
      {{ title }}
    </h2>
    <TransitionGroup
      tag="ol"
      name="quiz-rank"
      class="flex list-none flex-col gap-[0.12em]"
    >
      <li
        v-for="row in rows"
        :key="row.name"
        class="grid items-center gap-[0.6em] rounded-[0.7em] px-[0.5em] py-[0.24em]"
        :class="
          roundStats
            ? 'grid-cols-[1.1em_2.1em_minmax(0,1fr)_auto_3em_2.2em]'
            : 'grid-cols-[1.1em_2.1em_minmax(0,1fr)_auto]'
        "
        data-testid="dashboard-leaderboard-row"
      >
        <span
          class="text-center font-extrabold text-foreground/55 tabular-nums"
        >
          {{ row.rank }}
        </span>
        <MusicQuizAvatar :name="row.name" class="size-[2.6em] text-[0.8em]" />
        <span class="flex min-w-0 flex-col gap-[0.28em]">
          <span class="truncate text-[1.05em] font-semibold">{{
            row.name
          }}</span>
          <span
            v-if="topScore > 0"
            class="block h-[0.28em] rounded-full bg-(--primary) opacity-80"
            :style="{ width: `${(row.score / topScore) * 100}%` }"
            aria-hidden="true"
          ></span>
        </span>
        <span class="text-end text-[1.1em] font-extrabold tabular-nums">
          {{ formatNumber(row.score) }}
        </span>
        <template v-if="roundStats">
          <span
            class="text-end text-[0.9em] font-bold tabular-nums"
            :class="
              row.roundPoints
                ? 'text-green-700 dark:text-green-400'
                : 'text-foreground/60'
            "
          >
            <template v-if="row.roundPoints !== undefined">
              +{{ formatNumber(row.roundPoints) }}
            </template>
          </span>
          <span
            class="text-end text-[0.78em] font-bold whitespace-nowrap"
            :class="rankChangeClass(row.rankChange)"
          >
            <template v-if="row.rankChange !== undefined">
              <span aria-hidden="true">{{
                rankChangeSymbol(row.rankChange)
              }}</span>
              <span class="sr-only">{{ rankChangeText(row.rankChange) }}</span>
            </template>
          </span>
        </template>
      </li>
    </TransitionGroup>
  </section>
</template>

<script setup lang="ts">
import { formatNumber } from "@/helpers/format_number";
import MusicQuizAvatar from "@/components/music-quiz/MusicQuizAvatar.vue";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

export interface MusicQuizDashboardLeaderboardRow {
  name: string;
  rank: number;
  score: number;
  /** Points won this round; unset for players who sat the round out. */
  roundPoints?: number;
  /** Places moved this round, positive is up. */
  rankChange?: number;
}

const props = withDefaults(
  defineProps<{
    rows: MusicQuizDashboardLeaderboardRow[];
    title?: string;
    /** Show each row's round points and rank move, plus a score bar. */
    roundStats?: boolean;
  }>(),
  {
    title: () => $t("providers.music_quiz.leaderboard"),
    roundStats: false,
  },
);

// The bars are relative to the leader, who is always the first row here.
const topScore = computed(() =>
  props.roundStats ? (props.rows[0]?.score ?? 0) : 0,
);

function rankChangeSymbol(change: number): string {
  if (change > 0) return `▲${change}`;
  if (change < 0) return `▼${-change}`;
  return "–";
}

function rankChangeText(change: number): string {
  if (change > 0) return $t("providers.music_quiz.dashboard_rank_up", [change]);
  if (change < 0)
    return $t("providers.music_quiz.dashboard_rank_down", [-change]);
  return $t("providers.music_quiz.dashboard_rank_same");
}

function rankChangeClass(change: number | undefined): string {
  if (change === undefined || change === 0) return "text-foreground/60";
  return change > 0
    ? "text-green-700 dark:text-green-400"
    : "text-red-600 dark:text-red-400";
}
</script>

<style scoped>
.quiz-rank-move {
  transition: transform 0.4s ease;
}

@media (prefers-reduced-motion: reduce) {
  .quiz-rank-move {
    transition: none;
  }
}
</style>
