<template>
  <div
    class="music-quiz-dashboard text-foreground"
    data-testid="music-quiz-dashboard-stage"
  >
    <div
      v-if="backdropUrl"
      class="music-quiz-dashboard-backdrop"
      :style="{ backgroundImage: `url(${backdropUrl})` }"
      data-testid="music-quiz-dashboard-backdrop"
    ></div>
    <div class="music-quiz-dashboard-scrim"></div>

    <div
      class="music-quiz-dashboard-content max-md:overflow-y-auto max-md:*:flex-none"
    >
      <MusicQuizConnectionBanners :degraded="isConnectionDegraded" />

      <MusicQuizDashboardTimerBar
        v-if="usesStageLayout && phase === 'answering'"
        class="absolute inset-x-0 top-0"
        :fraction="answerFraction ?? 0"
        :urgent="isAnswerUrgent"
      />

      <template v-if="activeState && game && answer">
        <MusicQuizDashboardHeader
          :icon="game.icon"
          :title="activeState.name || $t('providers.music_quiz.title')"
          :phase-label="phaseLabel"
          :progress="roundProgress"
          :clock="headerClock"
          :join-link="lateJoinLink"
        />

        <MusicQuizPreparingState
          v-if="activeState.preparing"
          class="min-h-0 flex-1"
        />

        <MusicQuizDashboardLobby
          v-else-if="activeState.phase === 'lobby'"
          class="min-h-0 flex-1"
          :state="activeState"
          :game="game"
          :join-link="joinLink"
        />

        <div
          v-else-if="isRoundPhase && currentRound"
          data-testid="music-quiz-dashboard-round-body"
          class="flex min-h-0 flex-1 flex-col gap-[1em]"
        >
          <template v-if="game.adapters.presentBody">
            <MusicQuizRoundFastest
              :fastest="currentRound.fastest"
              class="text-[clamp(1rem,1.6vw,1.5rem)]"
            />
            <!-- the game's own layout keeps the app's base size, as in the host view -->
            <component
              :is="game.adapters.presentBody"
              class="text-base"
              :state="activeState"
              :current-round="currentRound"
              :leaderboard-rows="presentBodyRows"
              dashboard
            />
            <p
              v-if="revealCountdownText"
              data-testid="music-quiz-dashboard-next-round"
              role="timer"
              class="mx-auto w-fit rounded-full bg-foreground/10 px-[1.2em] py-[0.45em] text-[clamp(1rem,1.7vw,1.9rem)] font-semibold text-foreground/75"
            >
              {{ revealCountdownText }}
            </p>
          </template>
          <MusicQuizDashboardRound
            v-else
            class="flex-1"
            :state="activeState"
            :current-round="currentRound"
            :definition="{ game, answer }"
            :leaderboard-rows="leaderboardRows"
          />
        </div>

        <MusicQuizDashboardFinale
          v-else-if="activeState.phase === 'finished'"
          class="min-h-0 flex-1"
          :rows="leaderboardRows"
          :winner-text="winnerText"
          :awards="activeState.awards"
        />
      </template>

      <div
        v-else-if="!loading"
        data-testid="music-quiz-dashboard-waiting"
        class="flex min-h-0 flex-1 flex-col items-center justify-center gap-[1em] text-center"
      >
        <Disc3 class="size-[5em] text-foreground/25" aria-hidden="true" />
        <p class="text-[1.6em] text-foreground/60">
          {{ $t("providers.music_quiz.dashboard_waiting") }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import MusicQuizDashboardFinale from "@/components/music-quiz/dashboard/MusicQuizDashboardFinale.vue";
import MusicQuizDashboardHeader, {
  type MusicQuizDashboardRoundProgress,
} from "@/components/music-quiz/dashboard/MusicQuizDashboardHeader.vue";
import MusicQuizDashboardLobby from "@/components/music-quiz/dashboard/MusicQuizDashboardLobby.vue";
import MusicQuizDashboardRound from "@/components/music-quiz/dashboard/MusicQuizDashboardRound.vue";
import MusicQuizDashboardTimerBar from "@/components/music-quiz/dashboard/MusicQuizDashboardTimerBar.vue";
import MusicQuizConnectionBanners from "@/components/music-quiz/MusicQuizConnectionBanners.vue";
import MusicQuizPreparingState from "@/components/music-quiz/MusicQuizPreparingState.vue";
import MusicQuizRoundFastest from "@/components/music-quiz/MusicQuizRoundFastest.vue";
import {
  getMusicQuizPhaseLabelKey,
  resolveMusicQuizDefinition,
} from "@/components/music-quiz/game_types";
import { isSupportedMusicQuiz } from "@/composables/music-quiz/useMusicQuiz";
import { useMusicQuizDashboard } from "@/composables/music-quiz/useMusicQuizDashboard";
import { useMusicQuizDashboardClock } from "@/composables/music-quiz/useMusicQuizDashboardClock";
import { useMusicQuizDashboardStandings } from "@/composables/music-quiz/useMusicQuizDashboardStandings";
import { getMediaImageUrl } from "@/helpers/utils";
import api, { ConnectionState } from "@/plugins/api";
import { $t } from "@/plugins/i18n";
import { Disc3 } from "@lucide/vue";
import { computed } from "vue";

const { state, currentRound, joinLink, loading } = useMusicQuizDashboard();

const resolvedDefinition = computed(() => {
  const currentState = state.value;
  return currentState
    ? resolveMusicQuizDefinition(
        currentState.quiz_type,
        currentState.answer_type,
      )
    : undefined;
});
const game = computed(() => resolvedDefinition.value?.game);
const answer = computed(() => resolvedDefinition.value?.answer);

const activeState = computed(() => {
  const currentState = state.value;
  return currentState &&
    resolvedDefinition.value &&
    isSupportedMusicQuiz(currentState)
    ? currentState
    : null;
});

const phase = computed(() => activeState.value?.phase);
const isRoundPhase = computed(
  () => phase.value === "answering" || phase.value === "reveal",
);
// Games with their own present body lay out their own countdowns.
const usesStageLayout = computed(
  () => isRoundPhase.value && !game.value?.adapters.presentBody,
);

const phaseLabel = computed(() =>
  activeState.value && game.value
    ? $t(getMusicQuizPhaseLabelKey(game.value, activeState.value.phase))
    : "",
);

const roundProgress = computed<MusicQuizDashboardRoundProgress | undefined>(
  () => {
    if (!activeState.value || !currentRound.value) return undefined;
    const index = currentRound.value.round_index;
    const count = activeState.value.round_count;
    return {
      index,
      count,
      complete: phase.value === "finished",
      label: `${$t("providers.music_quiz.round_label")} ${index + 1} / ${count}`,
    };
  },
);

const {
  answerFraction,
  isAnswerUrgent,
  isFinalRound,
  clock,
  revealCountdownText,
} = useMusicQuizDashboardClock(activeState, currentRound);
const headerClock = computed(() =>
  usesStageLayout.value ? clock.value : undefined,
);
// a late joiner only plays from the next round, so the last round has nothing left to join
const lateJoinLink = computed(() =>
  isRoundPhase.value && !isFinalRound.value
    ? joinLink.value || undefined
    : undefined,
);

const { winnerText, leaderboardRows, presentBodyRows } =
  useMusicQuizDashboardStandings(activeState);

const backdropUrl = computed(() => {
  if (phase.value !== "reveal" && phase.value !== "finished") return "";
  return getMediaImageUrl(currentRound.value?.image_url ?? "");
});

const isConnectionDegraded = computed(
  () =>
    api.state.value === ConnectionState.RECONNECTING ||
    api.state.value === ConnectionState.DISCONNECTED,
);
</script>

<style scoped>
.music-quiz-dashboard {
  position: relative;
  width: 100%;
  height: 100vh;
  /* also crops the backdrop's blurred edges, which bleed past the viewport */
  overflow: hidden;
  background: var(--background);
}

/* Keep the vh fallback in a separate rule: the minifier collapses duplicate
   declarations, which would drop it and leave Android TV without a height. */
@supports (height: 100dvh) {
  .music-quiz-dashboard {
    height: 100dvh;
  }
}

.music-quiz-dashboard-backdrop {
  position: absolute;
  /* overscanned so the blur has material to sample at every edge */
  inset: -10%;
  background-position: center;
  background-size: cover;
  filter: blur(80px);
  opacity: 0.35;
  transition: opacity 1s ease;
}

.music-quiz-dashboard-scrim {
  position: absolute;
  inset: 0;
  /* wash the blurred artwork toward the theme background so content stays readable */
  background: linear-gradient(
    to bottom,
    color-mix(in srgb, var(--background) 35%, transparent),
    color-mix(in srgb, var(--background) 75%, transparent)
  );
}

.music-quiz-dashboard-content {
  position: relative;
  display: flex;
  height: 100%;
  flex-direction: column;
  /* the one stage scale: every dashboard size is in em of this; 16:9 makes both terms equal */
  font-size: max(0.8rem, min(1.5vw, 2.667vh));
  gap: 1.1em;
  padding: 1.6em 2.7em;
  box-sizing: border-box;
}

@media (prefers-reduced-motion: reduce) {
  .music-quiz-dashboard-backdrop {
    transition: none;
  }
}
</style>
