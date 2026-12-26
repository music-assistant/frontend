<template>
  <svg
    class="crossfade-icon"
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
    <circle cx="9" cy="9" r="7" />
    <circle cx="15" cy="15" r="7" />
    <path
      v-if="smart"
      stroke="none"
      fill="currentColor"
      d="M20 -0.4Q21.1 2.9 24.4 4Q21.1 5.1 20 8.4Q18.9 5.1 15.6 4Q18.9 2.9 20 -0.4Z"
    />
  </svg>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: number | string;
    smart?: boolean;
  }>(),
  {
    size: 24,
    smart: false,
  },
);
</script>

<style scoped>
.crossfade-icon {
  display: inline-block;
  vertical-align: middle;
  /* the sparkle extends slightly beyond the icon box */
  overflow: visible;
}
</style>
