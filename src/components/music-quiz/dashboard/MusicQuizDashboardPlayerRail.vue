<template>
  <div
    class="flex items-center gap-[1.5em] rounded-[1.2em] bg-foreground/5 px-[1.3em] py-[0.8em] max-md:flex-col max-md:items-start"
    data-testid="dashboard-player-rail"
  >
    <p class="shrink-0 text-[1.5em] leading-tight font-extrabold tabular-nums">
      {{ doneCount }} / {{ players.length }}
      <span class="block text-[0.6em] font-semibold text-foreground/60">
        {{ doneLabel }}
      </span>
    </p>
    <ul
      class="flex min-w-0 list-none flex-wrap gap-[0.5em] md:ms-auto md:justify-end"
    >
      <li
        v-for="player in visiblePlayers"
        :key="player.name"
        class="flex w-[3.9em] flex-col items-center gap-[0.35em] text-[0.92em] font-semibold transition-colors duration-300 motion-reduce:transition-none"
        :class="{ 'text-foreground/60': !player.done }"
        data-testid="dashboard-player-chip"
        :data-done="player.done"
      >
        <!-- only the avatar dims while a player is still busy: the name has to stay readable -->
        <span
          class="relative transition-opacity duration-300 motion-reduce:transition-none"
          :class="{ 'opacity-40': !player.done }"
        >
          <MusicQuizAvatar :name="player.name" class="size-[2.6em]" />
          <span
            v-if="player.done"
            class="absolute -right-[0.3em] -bottom-[0.2em] grid size-[1.2em] place-items-center rounded-full bg-green-600 text-white ring-[0.16em] ring-(--background)"
            aria-hidden="true"
          >
            <Check class="size-[0.8em]" :stroke-width="3.5" />
          </span>
        </span>
        <span class="max-w-full truncate">{{ player.name }}</span>
        <span class="sr-only">
          {{
            player.done
              ? doneLabel
              : $t("providers.music_quiz.waiting_for_answer")
          }}
        </span>
      </li>
      <li
        v-if="hiddenCount"
        class="grid size-[2.6em] place-items-center self-start rounded-full bg-foreground/10 text-[0.92em] font-bold"
      >
        +{{ hiddenCount }}
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import MusicQuizAvatar from "@/components/music-quiz/MusicQuizAvatar.vue";
import { $t } from "@/plugins/i18n";
import { Check } from "@lucide/vue";
import { computed } from "vue";

export interface MusicQuizDashboardRailPlayer {
  name: string;
  /** Whether the player has answered (or otherwise finished) this round. */
  done: boolean;
}

// More chips than this would not fit one row of a TV.
const MAX_VISIBLE_PLAYERS = 12;

const props = defineProps<{
  players: MusicQuizDashboardRailPlayer[];
  /** What a finished player has done, e.g. "answered". */
  doneLabel: string;
}>();

const doneCount = computed(
  () => props.players.filter((player) => player.done).length,
);
const visiblePlayers = computed(() =>
  props.players.slice(0, MAX_VISIBLE_PLAYERS),
);
const hiddenCount = computed(
  () => props.players.length - visiblePlayers.value.length,
);
</script>
