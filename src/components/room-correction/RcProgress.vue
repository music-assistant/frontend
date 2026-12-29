<template>
  <div class="grid gap-2">
    <div class="flex items-baseline justify-between gap-3 text-sm">
      <span aria-live="polite">{{ label }}</span>
      <span v-if="timeLeft" class="text-muted-foreground tabular-nums">
        {{ timeLeft }}
      </span>
    </div>
    <Progress
      :model-value="Math.round(progress.fraction * 100)"
      :aria-label="label"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Progress } from "@/components/ui/progress";
import type { RoomCorrectionProgress } from "@/composables/room-correction/types";
import { textOr } from "@/helpers/room_correction";
import { timeLeftText } from "@/helpers/room_correction_measuring";

const props = defineProps<{ progress: RoomCorrectionProgress }>();

const label = computed(() =>
  textOr(
    `room_correction.progress.${props.progress.stage}`,
    "room_correction.progress.unknown",
  ),
);
const timeLeft = computed(() => timeLeftText(props.progress.seconds_left));
</script>
