<script setup lang="ts">
import { useTemplateRef, type HTMLAttributes } from "vue";
import { useScrollFade } from "@/composables/useScrollFade";
import { cn } from "@/lib/utils";
import { useSidebar } from "./utils";

const props = defineProps<{
  class?: HTMLAttributes["class"];
}>();

const { isMobile } = useSidebar();
const fadeClass = useScrollFade(useTemplateRef<HTMLElement>("scroller"), "y");
</script>

<template>
  <div
    ref="scroller"
    data-slot="sidebar-content"
    data-sidebar="content"
    :class="
      cn(
        'flex min-h-0 flex-1 flex-col gap-2 overflow-auto group-data-[collapsible=icon]:overflow-x-hidden',
        !isMobile && fadeClass,
        props.class,
      )
    "
  >
    <slot />
  </div>
</template>

<style>
/* Collapsed sidebar: remove group padding so icons/images are not clipped */
[data-collapsible="icon"] [data-sidebar="group"][data-slot="sidebar-group"] {
  padding-right: 0 !important;
}

/* Collapsed sidebar: thin scrollbar */
[data-collapsible="icon"] [data-sidebar="content"] {
  scrollbar-width: thin;
}

[data-collapsible="icon"] [data-sidebar="content"]::-webkit-scrollbar {
  width: 4px;
}

[data-collapsible="icon"] [data-sidebar="content"]::-webkit-scrollbar-track {
  background: transparent;
}

[data-collapsible="icon"] [data-sidebar="content"]::-webkit-scrollbar-thumb {
  background-color: rgba(128, 128, 128, 0.35);
  border-radius: 2px;
}
</style>
