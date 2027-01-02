<template>
  <ol
    class="flex w-full list-none items-end justify-center gap-[1.1em]"
    data-testid="dashboard-podium"
  >
    <li
      v-for="spot in spots"
      :key="spot.row.name"
      class="flex max-w-[10.5em] min-w-0 flex-1 flex-col items-center gap-[0.45em] transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none"
      :class="[
        spot.orderClass,
        spot.revealed ? 'opacity-100' : 'opacity-0 [transform:translateY(2em)]',
      ]"
      :aria-hidden="spot.revealed ? undefined : 'true'"
      data-testid="podium-spot"
      :data-revealed="spot.revealed"
    >
      <Crown
        v-if="spot.style.crown"
        class="size-[2.2em] text-yellow-600 dark:text-yellow-400"
        aria-hidden="true"
        data-testid="podium-crown"
      />
      <MusicQuizAvatar
        :name="spot.row.name"
        class="size-[2.6em]"
        :class="spot.style.avatarClass"
      />
      <span class="max-w-full truncate text-[1.25em] font-bold">
        {{ spot.row.name }}
      </span>
      <span class="text-[1.2em] font-extrabold text-primary tabular-nums">
        {{ formatNumber(spot.row.score) }}
      </span>
      <div
        class="grid w-full justify-items-center rounded-t-[0.4em] bg-foreground/10 pt-[0.25em] text-[2.2em] font-black tabular-nums"
        :class="spot.style.barClass"
        data-testid="podium-bar"
      >
        <span :class="spot.style.medalClass">{{ spot.row.rank }}</span>
      </div>
    </li>
  </ol>
</template>

<script setup lang="ts">
import { formatNumber } from "@/helpers/format_number";
import type { MusicQuizDashboardLeaderboardRow } from "@/components/music-quiz/dashboard/MusicQuizDashboardLeaderboard.vue";
import MusicQuizAvatar from "@/components/music-quiz/MusicQuizAvatar.vue";
import { Crown } from "@lucide/vue";
import { computed } from "vue";

interface PodiumStyle {
  barClass: string;
  medalClass: string;
  avatarClass: string;
  crown: boolean;
}

// Styled by rank, not slot, so tied players share the same height and medal.
const RANK_STYLES: Record<number, PodiumStyle> = {
  1: {
    barClass: "h-[3.4em]",
    medalClass: "text-yellow-600 dark:text-yellow-400",
    avatarClass: "text-[2.2em] ring-[0.1em] ring-yellow-400",
    crown: true,
  },
  2: {
    barClass: "h-[2.4em]",
    medalClass: "text-slate-400",
    avatarClass: "text-[1.6em]",
    crown: false,
  },
  3: {
    barClass: "h-[1.6em]",
    medalClass: "text-amber-700",
    avatarClass: "text-[1.6em]",
    crown: false,
  },
};

// Visual order of the top three rows: 2nd left, 1st centre, 3rd right.
const SLOT_ORDER_CLASSES = ["order-2", "order-1", "order-3"];

const props = defineProps<{
  /** The top rows, ranked; only the first three stand on the podium. */
  rows: MusicQuizDashboardLeaderboardRow[];
  /** Spots at this rank or a lower one are shown; better ranks wait their turn. */
  revealedFromRank: number;
}>();

const spots = computed(() =>
  props.rows.slice(0, SLOT_ORDER_CLASSES.length).map((row, index) => ({
    row,
    orderClass: SLOT_ORDER_CLASSES[index],
    style: RANK_STYLES[row.rank],
    revealed: row.rank >= props.revealedFromRank,
  })),
);
</script>
