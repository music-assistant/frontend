<template>
  <ol class="flex list-none flex-wrap items-center gap-1.5 p-0">
    <!-- border-1 because Vuetify's border class fades these colors -->
    <li
      v-for="spot in spots"
      :key="spot.index"
      :aria-label="label(spot)"
      :title="label(spot)"
      class="size-3 rounded-full border-1"
      :class="SPOT_CLASSES[spot.status]"
    ></li>
  </ol>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type {
  RoomCorrectionSession,
  RoomCorrectionSpotStatus,
} from "@/composables/room-correction/types";
import { $t } from "@/plugins/i18n";

const props = defineProps<{ session: RoomCorrectionSession }>();

type SpotStatus =
  Exclude<RoomCorrectionSpotStatus, "unknown"> | "current" | "pending";

const SPOT_CLASSES: Record<SpotStatus, string> = {
  analyzing: "border-primary bg-primary/30",
  ok: "border-primary bg-primary",
  dropped: "border-muted-foreground/40 bg-muted-foreground/40",
  repeat: "border-warning bg-warning/40",
  failed: "border-warning",
  current: "border-primary ring-2 ring-primary/30 motion-safe:animate-pulse",
  pending: "border-muted-foreground/40",
};

const spots = computed(() => {
  const { next_spot: nextSpot, spots: measured, state } = props.session;
  const sweeping = state === "measuring";
  const reached = (measured.at(-1)?.index ?? -1) + 1;
  const next = state === "computing" ? 0 : nextSpot + 1;
  const shown = Math.min(Math.max(reached, next), props.session.spots_max);
  return Array.from({ length: shown }, (_, index) => {
    const spot = measured.find((item) => item.index === index);
    let status: SpotStatus =
      !spot || spot.status === "unknown" ? "pending" : spot.status;
    if (index === nextSpot && (sweeping || !spot)) status = "current";
    return { index: index + 1, status };
  });
});

function label(spot: { index: number; status: SpotStatus }) {
  return $t(`room_correction.measure.spot_status.${spot.status}`, {
    index: spot.index,
  });
}
</script>
