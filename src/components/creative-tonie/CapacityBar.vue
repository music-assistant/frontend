<template>
  <div
    role="meter"
    :aria-valuemin="0"
    :aria-valuemax="max"
    :aria-valuenow="Math.round(done + converting)"
    :aria-label="label"
    class="flex h-1.5 w-full overflow-hidden rounded-full bg-primary/20"
  >
    <div
      :class="cn('h-full bg-primary', over && 'bg-destructive')"
      :style="{ width: `${donePercent}%` }"
    ></div>
    <div
      v-if="convertingPercent > 0"
      class="converting h-full min-w-2"
      :title="convertingLabel"
      :style="{ width: `${convertingPercent}%` }"
    ></div>
  </div>
</template>

<script setup lang="ts">
import { cn } from "@/lib/utils";
import { computed } from "vue";

const FULL = 100;

const props = defineProps<{
  // seconds that are ready on the tonie, or planned in a draft
  done: number;
  // seconds the cloud is still converting, drawn as a moving hatched part
  converting: number;
  max: number;
  over: boolean;
  label: string;
  convertingLabel: string;
}>();

function percent(seconds: number): number {
  if (props.max <= 0) return 0;
  return Math.max(0, Math.min(FULL, (seconds / props.max) * FULL));
}

const donePercent = computed(() => percent(props.done));
const convertingPercent = computed(() =>
  Math.min(FULL - donePercent.value, percent(props.converting)),
);
</script>

<style scoped>
/* square tiles with diagonal stripes join without a seam, and the animation moves by
   exactly one tile: an endless run without a visible jump */
.converting {
  --stripe: color-mix(in srgb, var(--primary) 35%, transparent);
  background-color: color-mix(in srgb, var(--primary) 50%, transparent);
  background-image: linear-gradient(
    45deg,
    var(--stripe) 25%,
    transparent 25%,
    transparent 50%,
    var(--stripe) 50%,
    var(--stripe) 75%,
    transparent 75%,
    transparent
  );
  background-size: 12px 12px;
  animation: converting-stripes 0.6s linear infinite;
}

@keyframes converting-stripes {
  from {
    background-position: 0 0;
  }
  to {
    background-position: 12px 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .converting {
    animation: none;
  }
}
</style>
