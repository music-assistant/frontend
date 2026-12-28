<script setup lang="ts">
import type { Component } from "vue";

const props = withDefaults(
  defineProps<{
    // a component, or the name of a material design icon, as plugins send it
    icon?: string | Component;
    // the size of an icon given by name, in pixels
    size?: number;
  }>(),
  { icon: undefined, size: 20 },
);
</script>

<template>
  <i
    v-if="typeof props.icon === 'string'"
    class="mdi inline-flex size-[1em] shrink-0 items-center justify-center leading-none"
    :class="props.icon"
    :style="{ fontSize: `${props.size}px` }"
    aria-hidden="true"
  ></i>
  <component
    :is="props.icon"
    v-else-if="props.icon"
    class="size-5 shrink-0 scale-90"
  />
</template>
