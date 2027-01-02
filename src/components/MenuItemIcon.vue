<script setup lang="ts">
import { loadMdiFont, mdiFontState } from "@/composables/useMdiFont";
import { Puzzle } from "@lucide/vue";
import { type Component, computed, watch } from "vue";

const props = withDefaults(
  defineProps<{
    // a component, or the name of a material design icon, as plugins send it
    icon?: string | Component;
    // the size of an icon given by name, in pixels
    size?: number;
  }>(),
  { icon: undefined, size: 20 },
);

const isNamed = computed(() => typeof props.icon === "string");
const shownIcon = computed(() =>
  isNamed.value && mdiFontState.value === "failed" ? Puzzle : props.icon,
);

watch(
  isNamed,
  (named) => {
    if (named) void loadMdiFont();
  },
  { immediate: true },
);
</script>

<template>
  <i
    v-if="typeof shownIcon === 'string'"
    class="mdi inline-flex size-[1em] shrink-0 items-center justify-center leading-none"
    :class="[shownIcon, { invisible: mdiFontState !== 'ready' }]"
    :style="{ fontSize: `${props.size}px` }"
    aria-hidden="true"
  ></i>
  <component
    :is="shownIcon"
    v-else-if="shownIcon"
    class="size-5 shrink-0 scale-90"
  />
</template>
