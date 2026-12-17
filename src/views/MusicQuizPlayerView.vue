<template>
  <div class="music-quiz-player mx-auto flex w-full max-w-3xl flex-col gap-3">
    <h1 v-if="gameRemoved || !showLanding" class="sr-only">{{ pageTitle }}</h1>
    <MusicQuizListenControl
      v-if="listenInEnabled"
      ref="listenControlRef"
      :mode="mode"
      :labels="listenInLabels"
      :recheck-events="listenInRecheckEvents"
      :get-error-message="getMusicQuizErrorMessage"
    >
      <MusicQuizVolumeControl v-if="showVolumeControl" />
    </MusicQuizListenControl>
    <Card v-if="gameRemoved">
      <CardHeader class="justify-items-center text-center" role="status">
        <CircleStop class="text-muted-foreground size-10" aria-hidden="true" />
        <CardTitle as="h2">{{
          $t("providers.music_quiz.game_ended")
        }}</CardTitle>
        <CardDescription>
          {{ $t("providers.music_quiz.game_ended_detail") }}
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col items-center gap-4">
        <p class="text-muted-foreground text-center text-sm">
          {{ $t("providers.music_quiz.game_ended_wait") }}
        </p>
        <Button
          v-if="canReturnToHostPanel"
          size="lg"
          data-testid="return-to-host-panel"
          @click="returnToHostPanel"
        >
          <ArrowLeft class="size-4" aria-hidden="true" />
          {{ $t("providers.music_quiz.return_to_host_panel") }}
        </Button>
      </CardContent>
    </Card>

    <MusicQuizUnsupportedGame v-else-if="unsupportedGame" />

    <template v-else-if="showLanding && resolvedDefinition">
      <!-- The game is named once, in this card. -->
      <Card>
        <CardContent class="flex flex-col items-center gap-2 text-center">
          <span
            class="bg-primary/10 text-primary grid size-16 place-items-center rounded-full"
          >
            <component
              :is="resolvedDefinition.game.icon"
              class="size-8"
              aria-hidden="true"
            />
          </span>
          <div class="w-full">
            <p
              v-if="landingQuiz?.name"
              class="text-muted-foreground text-sm font-medium"
            >
              {{ $t(resolvedDefinition.game.labelKey) }}
            </p>
            <h1
              class="text-xl font-bold wrap-break-word"
              data-testid="music-quiz-landing-title"
            >
              {{ landingQuiz?.name || $t(resolvedDefinition.game.labelKey) }}
            </h1>
            <p class="text-muted-foreground">
              {{ $t(resolvedDefinition.game.howToPlayDescriptionKey) }}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card v-if="!playerId && activeInfo">
        <CardContent>
          <MusicQuizAutoStartStatus
            :state="activeInfo"
            class="text-muted-foreground mb-4 text-center font-semibold"
          />
          <MusicQuizJoinForm
            :session-name="activeInfo?.name || $t('providers.music_quiz.title')"
            :busy="busy || listenInBusy"
            :initial-name="rememberedName"
            @join="handleJoin"
          />
        </CardContent>
      </Card>
      <Button
        v-else
        size="lg"
        class="w-full"
        data-testid="music-quiz-landing-continue"
        :disabled="listenInBusy"
        @click="handleContinue"
      >
        {{ $t("providers.music_quiz.landing_continue") }}
      </Button>
    </template>

    <template v-else-if="activeState && resolvedDefinition">
      <MusicQuizConnectionBanners :degraded="isConnectionDegraded" />

      <!-- The screen's one live region, mounted for the whole game so every
           phase change and the round result are announced. -->
      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        class="text-muted-foreground text-center text-sm"
        :class="{ 'sr-only': !roundProgress }"
        data-testid="music-quiz-round-status"
      >
        {{ roundStatusText }}
        <span v-if="roundResultText" class="sr-only">
          {{ roundResultText }}
        </span>
      </p>

      <MusicQuizRoundResultBanner
        v-if="activeState.phase === 'reveal' && playedThisRound"
        :results="playerRoundResults"
        :answered="answeredThisRound"
      />

      <MusicQuizPlayerStage
        :state="activeState"
        :current-round="currentRound"
        :busy="busy"
        :leaderboard-rows="leaderboardRows"
        :winner-text="winnerText"
        :game-component="resolvedDefinition.game.adapters.player"
        :answer-component="resolvedDefinition.answer.adapters.player"
        @submit-answer="handleSubmitAnswer"
        @ready="handleReady"
      />
    </template>

    <Card v-else-if="loading">
      <CardContent>
        <p class="text-muted-foreground text-center">
          {{ $t("providers.music_quiz.loading") }}
        </p>
      </CardContent>
    </Card>

    <Card v-else>
      <CardHeader class="justify-items-center text-center" role="status">
        <Clock3 class="text-muted-foreground size-10" aria-hidden="true" />
        <CardTitle as="h2">{{ $t("guest.no_quiz_title") }}</CardTitle>
        <CardDescription>{{ $t("guest.no_quiz_description") }}</CardDescription>
      </CardHeader>
      <CardContent v-if="canReturnToHostPanel" class="flex justify-center">
        <Button
          size="lg"
          data-testid="return-to-host-panel"
          @click="returnToHostPanel"
        >
          <ArrowLeft class="size-4" aria-hidden="true" />
          {{ $t("providers.music_quiz.return_to_host_panel") }}
        </Button>
      </CardContent>
    </Card>
  </div>
</template>

<script setup lang="ts">
import type { ListenInLabels } from "@/components/ListenIn.vue";
import MusicQuizAutoStartStatus from "@/components/music-quiz/MusicQuizAutoStartStatus.vue";
import MusicQuizConnectionBanners from "@/components/music-quiz/MusicQuizConnectionBanners.vue";
import {
  getMusicQuizPhaseLabelKey,
  resolveMusicQuizDefinition,
  supportsMusicQuizListenIn,
} from "@/components/music-quiz/game_types";
import MusicQuizJoinForm from "@/components/music-quiz/MusicQuizJoinForm.vue";
import MusicQuizListenControl from "@/components/music-quiz/MusicQuizListenControl.vue";
import { type MusicQuizLeaderboardRow } from "@/components/music-quiz/MusicQuizLeaderboard.vue";
import MusicQuizPlayerStage from "@/components/music-quiz/MusicQuizPlayerStage.vue";
import MusicQuizRoundResultBanner from "@/components/music-quiz/MusicQuizRoundResultBanner.vue";
import MusicQuizUnsupportedGame from "@/components/music-quiz/MusicQuizUnsupportedGame.vue";
import MusicQuizVolumeControl from "@/components/music-quiz/MusicQuizVolumeControl.vue";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useMusicQuizCelebration } from "@/composables/music-quiz/useMusicQuizCelebration";
import { useMusicQuizPlayer } from "@/composables/music-quiz/useMusicQuizPlayer";
import {
  isSupportedMusicQuiz,
  type MusicQuizAnswerSubmission,
} from "@/composables/music-quiz/useMusicQuiz";
import {
  getMusicQuizErrorMessage,
  getMusicQuizRoundScoreLabel,
  getMusicQuizWinnerText,
  hasMusicQuizWinner,
  rankMusicQuizPlayers,
} from "@/helpers/music_quiz";
import {
  getMusicQuizRoundAnnouncement,
  type MusicQuizRoundResult,
} from "@/helpers/music_quiz_round_result";
import api, { ConnectionState } from "@/plugins/api";
import { EventType } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { $t } from "@/plugins/i18n";
import { isPlaybackMode, webPlayer } from "@/plugins/web_player";
import { ArrowLeft, CircleStop, Clock3 } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { toast } from "vue-sonner";

const router = useRouter();
const player = useMusicQuizPlayer({
  notifyError: (message) => toast.error(message),
});
const canReturnToHostPanel = !authManager.isGuestAccessSession();

const {
  info,
  state,
  playerId,
  rememberedName,
  gameRemoved,
  busy,
  loading,
  landingSeen,
  currentRound,
} = player;

const resolvedDefinition = computed(() => {
  const activeGame = state.value ?? info.value;
  return activeGame
    ? resolveMusicQuizDefinition(activeGame.quiz_type, activeGame.answer_type)
    : undefined;
});
const activeState = computed(() => {
  const currentState = state.value;
  return currentState &&
    resolvedDefinition.value &&
    isSupportedMusicQuiz(currentState)
    ? currentState
    : null;
});
const activeInfo = computed(() => {
  const currentInfo = info.value;
  return currentInfo &&
    resolvedDefinition.value &&
    isSupportedMusicQuiz(currentInfo)
    ? currentInfo
    : null;
});
const listenInEnabled = computed(() => {
  const definition = resolvedDefinition.value;
  const currentState = activeState.value ?? activeInfo.value;
  return !!(
    definition &&
    currentState &&
    supportsMusicQuizListenIn(definition.game, currentState)
  );
});
// the volume control sets the output of this tab's own web player
const showVolumeControl = computed(
  () =>
    listenInEnabled.value &&
    activeState.value?.mode === "remote" &&
    isPlaybackMode(webPlayer.tabMode) &&
    !!webPlayer.player_id,
);
const unsupportedGame = computed(() => {
  const activeGame = state.value ?? info.value;
  return !!activeGame && !resolvedDefinition.value;
});

const showLanding = computed(
  () =>
    !!resolvedDefinition.value &&
    // `loading` is only raised by foreground loads (initial load and
    // `resetToJoinInfo`), never by event-driven background refreshes, so
    // gating on it shows the spinner instead of a stale previous-game landing
    // while a refetch is in flight, without remounting the join form (and
    // wiping the half-typed name) whenever another player joins.
    ((!!activeInfo.value && !playerId.value && !loading.value) ||
      (!!playerId.value && !!activeState.value && !landingSeen.value)),
);
const pageTitle = computed(
  () =>
    activeState.value?.name ||
    (resolvedDefinition.value
      ? $t(resolvedDefinition.value.game.labelKey)
      : $t("providers.music_quiz.title")),
);
const landingQuiz = computed(() => activeState.value ?? activeInfo.value);
const listenControlRef = ref<InstanceType<
  typeof MusicQuizListenControl
> | null>(null);
const listenInBusy = computed(() => listenControlRef.value?.busy ?? false);

const { celebrate } = useMusicQuizCelebration();

const mode = computed(() => {
  if (activeState.value) return activeState.value.mode;
  return activeInfo.value?.mode;
});
const listenInRecheckEvents = [EventType.PROVIDER_EVENT];
const listenInLabels = computed<ListenInLabels>(() => ({
  title: $t("providers.music_quiz.listen_in"),
  titleActive: $t("providers.music_quiz.listen_in_active"),
  descriptionVenue: $t("providers.music_quiz.listen_in_venue"),
  descriptionRemote: $t("providers.music_quiz.listen_in_remote"),
  tap: $t("providers.music_quiz.listen_in_tap"),
  stop: $t("providers.music_quiz.listen_in_stop"),
  poweredBy: $t("providers.music_quiz.listen_in_powered_by"),
  errorNoWebPlayer: $t("providers.music_quiz.error_no_web_player"),
  errorListenIn: $t("providers.music_quiz.error_listen_in"),
  errorStopListenIn: $t("providers.music_quiz.error_stop_listen_in"),
}));

const rankedPlayers = computed(() =>
  activeState.value ? rankMusicQuizPlayers(activeState.value.players) : [],
);

const leaderboardRows = computed<MusicQuizLeaderboardRow[]>(() => {
  const currentState = activeState.value;
  if (!currentState) return [];
  return rankedPlayers.value.map((playerRow) => ({
    ...playerRow,
    roundScoreLabel: getMusicQuizRoundScoreLabel(currentState, playerRow.name),
  }));
});

const winnerText = computed(() => getMusicQuizWinnerText(rankedPlayers.value));

// Someone who joined mid-round had no question to answer: no right/wrong panel.
const playedThisRound = computed(() => {
  const round = activeState.value?.current_round;
  const you = activeState.value?.you;
  return !!round && !!you && you.active_from_round <= round.round_index;
});

// Title Reveal has no single answer: any guess counts as answering.
const answeredThisRound = computed(() => {
  const currentState = activeState.value;
  if (!currentState) return false;
  return currentState.answer_type === "hint_text"
    ? !!currentState.you.guesses?.length
    : !!currentState.you.answer;
});

const playerRoundResults = computed<MusicQuizRoundResult[]>(() => {
  const currentState = activeState.value;
  if (!currentState || currentState.phase !== "reveal") return [];
  // hint-text players have no single locked answer, only whether they solved it
  if (currentState.answer_type === "hint_text") {
    const {
      solved,
      title_points,
      first_bonus,
      artist_bonus,
      active_from_round,
    } = currentState.you;
    if (solved === undefined) return [];
    // late joiners only play from the next round, so this one is not theirs to fail
    const round = currentState.current_round;
    if (!round || active_from_round > round.round_index) return [];
    const results: MusicQuizRoundResult[] = [
      {
        key: "answer",
        label: $t("providers.music_quiz.round_result_answer"),
        correct: solved,
        points: title_points ?? 0,
      },
    ];
    if (first_bonus) {
      results.push({
        key: "first",
        label: $t("providers.music_quiz.title_reveal_first_bonus_result"),
        correct: true,
        points: first_bonus,
      });
    }
    if (artist_bonus?.done) {
      results.push({
        key: "artist",
        label: $t("providers.music_quiz.timeline_artist_bonus"),
        correct: artist_bonus.correct ?? false,
        points: artist_bonus.points ?? 0,
      });
    }
    return results;
  }
  const answer = currentState.you.answer;
  if (!answer) return [];
  // "bonuses" is required on timeline answers, unlike the optional bonus_results
  if ("bonuses" in answer) {
    const results: MusicQuizRoundResult[] = [];
    if (answer.correct !== undefined) {
      results.push({
        key: "placement",
        label: $t("providers.music_quiz.timeline_result_placement"),
        correct: answer.correct,
        points: answer.points ?? 0,
      });
    }
    for (const bonus of answer.bonus_results ?? []) {
      results.push({
        key: bonus.bonus_type,
        label: $t(
          bonus.bonus_type === "artist"
            ? "providers.music_quiz.timeline_artist_bonus"
            : "providers.music_quiz.timeline_title_bonus",
        ),
        correct: bonus.correct,
        points: bonus.points,
      });
    }
    return results;
  }
  if (answer.correct === undefined) return [];
  return [
    {
      key: "answer",
      label: $t("providers.music_quiz.round_result_answer"),
      correct: answer.correct,
      points: answer.points ?? 0,
    },
  ];
});

const roundProgress = computed(() => {
  const currentState = activeState.value;
  if (!currentState || currentState.phase === "lobby") return "";
  const label = $t("providers.music_quiz.round_label");
  // The finished game has no current round: show the last one.
  if (!currentRound.value) {
    return `${label} ${currentState.round_count}/${currentState.round_count}`;
  }
  return `${label} ${currentRound.value.round_index + 1}/${currentState.round_count}`;
});

const roundStatusText = computed(() => {
  const currentState = activeState.value;
  const definition = resolvedDefinition.value;
  if (!currentState || !definition) return "";
  const phaseLabel = $t(
    getMusicQuizPhaseLabelKey(definition.game, currentState.phase),
  );
  return [roundProgress.value, phaseLabel].filter(Boolean).join(" · ");
});

const roundResultText = computed(() => {
  if (activeState.value?.phase !== "reveal" || !playedThisRound.value) {
    return "";
  }
  return getMusicQuizRoundAnnouncement(
    playerRoundResults.value,
    answeredThisRound.value,
  );
});

const isConnectionDegraded = computed(
  () =>
    api.state.value === ConnectionState.RECONNECTING ||
    api.state.value === ConnectionState.DISCONNECTED,
);

watch(
  () => activeState.value?.phase,
  (phase) => {
    if (phase === "finished" && hasMusicQuizWinner(rankedPlayers.value)) {
      void celebrate();
    }
  },
);

async function handleJoin(name: string) {
  if (listenInEnabled.value) webPlayer.primeAudio();
  await player.join(name);
  // A join failure leaves no player_id, and the landing stays up to retry.
  if (!playerId.value) return;
  player.markLandingSeen();
  // Remote games ask whether to play the music on this phone.
  await listenControlRef.value?.askAfterJoin(playerId.value);
}

async function handleContinue() {
  webPlayer.primeAudio();
  player.markLandingSeen();
  if (playerId.value) {
    await listenControlRef.value?.askAfterJoin(playerId.value);
  }
}

async function handleSubmitAnswer(submission: MusicQuizAnswerSubmission) {
  await player.submitAnswer(submission);
}

async function handleReady() {
  await player.ready();
}

function returnToHostPanel() {
  void router.push({ name: "music-quiz" });
}
</script>

<style scoped>
.music-quiz-player {
  min-height: 100%;
  padding: 0.75rem 0.75rem 1rem;
}

@media (min-width: 768px) {
  .music-quiz-player {
    padding: 1.25rem;
  }
}
</style>
