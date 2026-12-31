<template>
  <ul class="grid gap-2">
    <li
      v-for="row in rows"
      :key="row.channel"
      class="flex items-center gap-3 text-sm"
    >
      <span class="w-16 shrink-0 text-muted-foreground">
        {{ $t(`room_correction.measure.channels.${row.channel}`) }}
      </span>
      <span class="flex flex-1 gap-1">
        <span
          v-for="(sweep, index) in row.sweeps"
          :key="index"
          class="h-1.5 flex-1 rounded-full transition-colors"
          :class="SWEEP_CLASSES[sweep]"
        ></span>
      </span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";

const props = defineProps<{
  session: Pick<RoomCorrectionSession, "channels" | "sweep">;
}>();

type SweepStatus = "done" | "active" | "pending";

const SWEEP_CLASSES: Record<SweepStatus, string> = {
  done: "bg-primary",
  active: "bg-primary/50 motion-safe:animate-pulse",
  pending: "bg-muted",
};

// the speakers take turns: every speaker's first test tone, then every second one
const rows = computed(() => {
  const { channels, sweep } = props.session;
  const repeats = sweep?.repeats ?? 1;
  let current = -1;
  if (sweep) {
    current = sweep.level_check
      ? repeats * channels.length
      : sweep.repeat * channels.length + channels.indexOf(sweep.channel);
  }
  return channels.map((channel, channelIndex) => ({
    channel,
    sweeps: Array.from({ length: repeats }, (_, repeat): SweepStatus => {
      const order = repeat * channels.length + channelIndex;
      if (order < current) return "done";
      return order === current ? "active" : "pending";
    }),
  }));
});
</script>
