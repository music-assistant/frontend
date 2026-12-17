<template>
  <div
    class="grid min-h-0 content-center gap-[2em] md:gap-[2.5em]"
    :class="{
      'md:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]':
        hasWinner && hasSideColumn,
      'mx-auto w-full max-w-[42em]': !hasWinner,
    }"
    data-testid="music-quiz-dashboard-finished"
  >
    <div class="flex min-w-0 flex-col items-center justify-end gap-[1.1em]">
      <p
        class="text-center text-[2.4em] leading-[1.1] font-extrabold text-balance transition-opacity duration-700 motion-reduce:transition-none"
        :class="{ 'opacity-0': !isWinnerRevealed }"
        :aria-hidden="isWinnerRevealed ? undefined : 'true'"
        data-testid="dashboard-winner"
      >
        {{ winnerText }}
      </p>
      <MusicQuizDashboardPodium
        v-if="hasWinner"
        :rows="podiumRows"
        :revealed-from-rank="revealedFromRank"
      />
    </div>
    <div
      v-if="hasSideColumn"
      class="flex min-w-0 flex-col justify-end gap-[1.2em]"
    >
      <MusicQuizDashboardAwards v-if="awards?.length" :awards="awards" />
      <MusicQuizDashboardLeaderboard
        v-if="otherRows.length"
        :rows="otherRows"
        :title="
          hasWinner
            ? $t('providers.music_quiz.finale_other_players')
            : undefined
        "
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import MusicQuizDashboardAwards from "@/components/music-quiz/dashboard/MusicQuizDashboardAwards.vue";
import MusicQuizDashboardLeaderboard, {
  type MusicQuizDashboardLeaderboardRow,
} from "@/components/music-quiz/dashboard/MusicQuizDashboardLeaderboard.vue";
import MusicQuizDashboardPodium from "@/components/music-quiz/dashboard/MusicQuizDashboardPodium.vue";
import type { MusicQuizAward } from "@/composables/music-quiz/useMusicQuiz";
import { useMusicQuizCelebration } from "@/composables/music-quiz/useMusicQuizCelebration";
import { hasMusicQuizWinner } from "@/helpers/music_quiz";
import { $t } from "@/plugins/i18n";
import { useMediaQuery } from "@vueuse/core";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

const PODIUM_SIZE = 3;
// Pause before each podium step (3rd, then 2nd, then the winner).
const PODIUM_STEP_DELAY_MS = 1200;

const props = defineProps<{
  /** The final standings, ranked; the first three stand on the podium. */
  rows: MusicQuizDashboardLeaderboardRow[];
  winnerText: string;
  awards?: MusicQuizAward[];
}>();

const prefersReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
const { celebrate } = useMusicQuizCelebration();

// Nobody scored: no podium, so everyone is listed.
const hasWinner = computed(() => hasMusicQuizWinner(props.rows));
const podiumRows = computed(() => props.rows.slice(0, PODIUM_SIZE));
const otherRows = computed(() =>
  hasWinner.value ? props.rows.slice(PODIUM_SIZE) : props.rows,
);
const hasSideColumn = computed(
  () => otherRows.value.length > 0 || Boolean(props.awards?.length),
);

// Podium spots at this rank or a lower one are on show; reduced motion shows them all.
const steppedFromRank = ref(Number.POSITIVE_INFINITY);
const revealedFromRank = computed(() =>
  prefersReducedMotion.value ? 1 : steppedFromRank.value,
);
const isWinnerRevealed = computed(
  () => !hasWinner.value || revealedFromRank.value <= 1,
);

const stepTimers: ReturnType<typeof setTimeout>[] = [];

onMounted(() => {
  if (!hasWinner.value) return;
  // Ties share a step, so a tie for first is revealed together.
  const ranks = [...new Set(podiumRows.value.map((row) => row.rank))].sort(
    (a, b) => b - a,
  );
  ranks.forEach((rank, index) => {
    stepTimers.push(
      setTimeout(
        () => {
          steppedFromRank.value = rank;
        },
        PODIUM_STEP_DELAY_MS * (index + 1),
      ),
    );
  });
});

onBeforeUnmount(() => stepTimers.forEach(clearTimeout));

watch(
  () => hasWinner.value && isWinnerRevealed.value,
  (winnerShown) => {
    if (winnerShown) void celebrate();
  },
);
</script>
