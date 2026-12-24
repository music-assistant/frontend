<template>
  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <path
      d="M16,41 h-9 a3,3 0 0 1 -3,-3 v-28 a3,3 0 0 1 3,-3 h34 a3,3 0 0 1 3,3 v28 a3,3 0 0 1 -3,3 h-17"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <path d="M12,7 h7 v4 h-7 Z M29,7 h7 v4 h-7 Z" fill="currentColor" />
    <g class="text-primary" fill="currentColor">
      <circle
        v-for="[cx, cy] in SPOTS"
        :key="`${cx},${cy}`"
        :cx="cx"
        :cy="cy"
        r="2.6"
      />
    </g>
  </svg>
</template>

<script setup lang="ts">
const SPOTS = [
  [13, 21],
  [27, 18],
  [36, 27],
  [20, 31],
  [31, 36],
] as const;
</script>
