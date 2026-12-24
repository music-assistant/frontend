<template>
  <div class="absolute inset-0 overflow-hidden">
    <SeasonalWrapBackdrop :image="image" :variant="backdrop" />
    <!-- the content slides in from the side it comes from -->
    <div
      class="relative flex h-full flex-col gap-[22px] transition-transform duration-200 group-data-[position=after]/slide:translate-x-4 group-data-[position=before]/slide:-translate-x-4 motion-reduce:transition-none max-sm:pt-[calc(24px+var(--device-inset-top))] max-sm:pr-[calc(20px+var(--device-inset-right))] max-sm:pb-[calc(76px+var(--device-inset-bottom))] max-sm:pl-[calc(20px+var(--device-inset-left))] sm:px-14 sm:pt-6 sm:pb-14"
    >
      <!-- clear of the close button; on desktop out past the arrows -->
      <div
        class="flex min-h-4 items-center gap-1.5 text-[11px] leading-4 font-bold tracking-[0.6px] uppercase opacity-95 max-sm:mr-8 max-sm:text-xs sm:mr-2 sm:-ml-8"
      >
        <component :is="icon" class="size-3 shrink-0" aria-hidden="true" />
        <span class="truncate">{{ eyebrow }}</span>
      </div>
      <!-- scrolls only in a window too short for the slide. Vuetify's own
           justify-center would beat a responsive override, so each width sets its own -->
      <div
        class="flex min-h-0 flex-1 flex-col gap-[26px] overflow-y-auto max-sm:justify-end-safe sm:justify-center-safe sm:gap-[22px]"
      >
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import SeasonalWrapBackdrop from "@/components/statistics/wrap/SeasonalWrapBackdrop.vue";
import type { Component } from "vue";

defineProps<{
  // the artwork blurred behind the scene, and how strongly it is darkened
  image?: string;
  backdrop?: "default" | "strong";
  // the lucide icon and the label above the scene
  icon: Component;
  eyebrow: string;
}>();
</script>
