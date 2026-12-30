<template>
  <div
    v-if="hasWinner"
    class="flex items-end justify-center gap-3 sm:gap-5"
    aria-hidden="true"
  >
    <div
      v-for="spot in spots"
      :key="spot.row.name"
      data-testid="podium-spot"
      class="flex min-w-0 flex-1 flex-col items-center gap-2"
      :class="spot.orderClass"
      :style="{ maxWidth: '9rem' }"
    >
      <Crown
        v-if="spot.style.crown"
        data-testid="podium-crown"
        class="size-6 text-yellow-400"
        aria-hidden="true"
      />
      <MusicQuizAvatar
        :name="spot.row.name"
        :class="[spot.style.avatarClass, 'ring-2 ring-border']"
      />
      <span class="w-full truncate text-center font-semibold">
        {{ spot.row.name }}
      </span>
      <span class="text-primary text-lg font-bold tabular-nums">
        {{ formatNumber(spot.row.score) }}
      </span>
      <div
        data-testid="podium-bar"
        class="bg-muted flex w-full items-start justify-center rounded-t-md pt-2"
        :class="spot.style.barClass"
      >
        <span
          class="text-2xl font-black tabular-nums"
          :class="spot.style.medalClass"
        >
          {{ spot.row.rank }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatNumber } from "@/helpers/format_number";
import MusicQuizAvatar from "@/components/music-quiz/MusicQuizAvatar.vue";
import type { MusicQuizLeaderboardRow } from "@/components/music-quiz/MusicQuizLeaderboard.vue";
import { hasMusicQuizWinner } from "@/helpers/music_quiz";
import { Crown } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{ rows: MusicQuizLeaderboardRow[] }>();

interface PodiumStyle {
  barClass: string;
  medalClass: string;
  avatarClass: string;
  crown: boolean;
}

interface PodiumSpot {
  row: MusicQuizLeaderboardRow;
  orderClass: string;
  style: PodiumStyle;
}

// Styled by rank, not slot, so tied players share the same height and medal.
// Short screens, such as a phone held sideways, get shorter bars and a smaller winner avatar.
const RANK_STYLES: Record<number, PodiumStyle> = {
  1: {
    barClass: "h-24 [@media(max-height:480px)]:h-14",
    medalClass: "text-yellow-400",
    avatarClass: "size-20 text-2xl [@media(max-height:480px)]:size-16",
    crown: true,
  },
  2: {
    barClass: "h-16 [@media(max-height:480px)]:h-12",
    medalClass: "text-slate-400",
    avatarClass: "size-14 text-lg",
    crown: false,
  },
  3: {
    barClass: "h-10",
    medalClass: "text-amber-700",
    avatarClass: "size-12 text-base",
    crown: false,
  },
};

// Visual order of the top three rows: 2nd left, 1st centre, 3rd right.
const SLOT_ORDER_CLASSES = ["order-2", "order-1", "order-3"];

const hasWinner = computed(() => hasMusicQuizWinner(props.rows));

const spots = computed<PodiumSpot[]>(() =>
  props.rows.slice(0, SLOT_ORDER_CLASSES.length).map((row, index) => ({
    row,
    orderClass: SLOT_ORDER_CLASSES[index],
    style: RANK_STYLES[row.rank],
  })),
);
</script>
