<template>
  <!--
    ChartColumn with a diagonal slash — indicates a track excluded from statistics.
    Paths from Lucide's chart-column icon (ISC licence) plus the standard Lucide off-slash.
  -->
  <svg
    class="inline-block align-middle"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M3 3v16a2 2 0 0 0 2 2h16" />
    <path d="M18 17V9" />
    <path d="M13 17V5" />
    <path d="M8 17v-3" />
    <path d="m2 2 20 20" />
  </svg>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: number | string;
  }>(),
  {
    size: 24,
  },
);
</script>
