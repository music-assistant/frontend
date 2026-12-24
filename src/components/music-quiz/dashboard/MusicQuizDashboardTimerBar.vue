<template>
  <!-- The header clock reads the time out; this bar only shows it draining -->
  <div
    class="h-[0.6em] overflow-hidden bg-foreground/10"
    aria-hidden="true"
    data-testid="music-quiz-dashboard-timer-bar"
  >
    <!-- Slides out rather than narrowing; transform keeps it smooth on Cast receivers -->
    <div
      class="h-full w-full rounded-e-full transition-transform duration-200 ease-linear motion-reduce:transition-none [transform:translateX(calc(-1*var(--timer-gap)))] rtl:[transform:translateX(var(--timer-gap))]"
      :class="urgent ? 'bg-destructive' : 'bg-(--primary)'"
      :style="{ '--timer-gap': `${100 - fraction * 100}%` }"
    ></div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  /** Share of the answer time left, from 1 down to 0. */
  fraction: number;
  urgent: boolean;
}>();
</script>
