<template>
  <div
    class="grid min-h-0 items-center gap-[2em] md:gap-[3.5em]"
    :class="{ 'md:grid-cols-[auto_minmax(0,1fr)]': joinLink }"
    data-testid="music-quiz-dashboard-lobby"
  >
    <div
      v-if="joinLink"
      class="flex flex-col items-center gap-[1em]"
      data-testid="music-quiz-dashboard-join"
    >
      <MusicQuizDashboardQr
        :join-link="joinLink"
        class="size-[16.5em] rounded-[1.4em] p-[1.1em]"
      />
      <p class="text-[2em] font-extrabold">
        {{ $t("providers.music_quiz.dashboard_scan_to_join") }}
      </p>
      <ol
        class="flex list-none flex-wrap justify-center gap-x-[1.1em] gap-y-[0.5em] text-[0.95em] font-semibold text-foreground/75"
      >
        <li
          v-for="(stepKey, index) in STEP_KEYS"
          :key="stepKey"
          class="flex items-center gap-[0.45em] whitespace-nowrap"
        >
          <span
            class="grid size-[1.7em] place-items-center rounded-full bg-foreground/10 text-[0.9em] font-bold text-foreground"
            aria-hidden="true"
          >
            {{ index + 1 }}
          </span>
          {{ $t(stepKey) }}
        </li>
      </ol>
    </div>

    <div
      class="flex min-h-0 min-w-0 flex-col gap-[1.4em] self-stretch md:justify-center"
    >
      <section
        class="flex flex-col gap-[0.8em] rounded-[1.2em] bg-foreground/5 px-[1.4em] py-[1.2em]"
      >
        <h2 class="text-[1.4em] font-bold">{{ $t(game.labelKey) }}</h2>
        <p class="text-[1.15em] leading-[1.4] text-foreground/80">
          {{ $t(game.howToPlayDescriptionKey) }}
        </p>
        <ul class="flex list-none flex-wrap gap-[0.6em]">
          <li
            v-for="chip in chips"
            :key="chip"
            class="rounded-full bg-foreground/10 px-[0.9em] py-[0.35em] text-[0.95em] font-semibold text-foreground/85"
          >
            {{ chip }}
          </li>
        </ul>
      </section>

      <h2 class="text-[1.5em] font-bold">
        {{ $t("providers.music_quiz.players") }}
        <span class="text-foreground/50">· {{ state.players.length }}</span>
      </h2>

      <TransitionGroup
        v-if="state.players.length"
        tag="ul"
        name="quiz-bubble"
        class="flex min-h-0 list-none flex-wrap content-start gap-x-[0.9em] gap-y-[1em] overflow-y-auto"
        data-testid="music-quiz-dashboard-player-grid"
      >
        <li
          v-for="player in sortedPlayers"
          :key="player.name"
          class="flex w-[4.5em] flex-col items-center gap-[0.5em]"
          data-testid="dashboard-player-bubble"
        >
          <MusicQuizAvatar
            :name="player.name"
            class="size-[2.6em] text-[1.45em]"
          />
          <span class="max-w-full truncate font-semibold">{{
            player.name
          }}</span>
        </li>
      </TransitionGroup>
      <p v-else class="text-[1.15em] text-foreground/60">
        {{ $t("providers.music_quiz.waiting_for_start") }}
      </p>

      <MusicQuizAutoStartStatus
        :state="state"
        class="w-fit rounded-full bg-primary/10 px-[1.2em] py-[0.5em] text-[1.2em] font-bold tabular-nums"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import MusicQuizAutoStartStatus from "@/components/music-quiz/MusicQuizAutoStartStatus.vue";
import MusicQuizAvatar from "@/components/music-quiz/MusicQuizAvatar.vue";
import MusicQuizDashboardQr from "@/components/music-quiz/dashboard/MusicQuizDashboardQr.vue";
import type { MusicQuizGameDefinition } from "@/components/music-quiz/game_types";
import type { MusicQuizSupportedPublicState } from "@/composables/music-quiz/useMusicQuiz";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

const STEP_KEYS = [
  "providers.music_quiz.dashboard_step_scan",
  "providers.music_quiz.dashboard_step_name",
  "providers.music_quiz.dashboard_step_play",
];

const props = defineProps<{
  state: MusicQuizSupportedPublicState;
  game: MusicQuizGameDefinition;
  joinLink?: string;
}>();

const sortedPlayers = computed(() =>
  [...props.state.players].sort((a, b) => a.name.localeCompare(b.name)),
);

const chips = computed(() => [
  countText("setup_rules_rounds", props.state.round_count),
  countText("setup_rules_seconds", props.state.answer_duration),
]);

function countText(key: string, count: number): string {
  return $t(`providers.music_quiz.${key}`, count, { named: { count } });
}
</script>

<style scoped>
.quiz-bubble-enter-active {
  transition:
    transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1),
    opacity 0.3s ease;
}

.quiz-bubble-enter-from {
  transform: scale(0.4);
  opacity: 0;
}

.quiz-bubble-move {
  transition: transform 0.4s ease;
}

@media (prefers-reduced-motion: reduce) {
  .quiz-bubble-enter-active,
  .quiz-bubble-move {
    transition: none;
  }
}
</style>
