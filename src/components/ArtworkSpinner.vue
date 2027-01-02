<template>
  <!-- the delay keeps a quick one from flashing; a press goes through to the
       play button under it -->
  <div
    class="pointer-events-none absolute inset-0 z-[3] flex animate-in items-center justify-center bg-black/40 text-white delay-150 duration-150 fade-in fill-mode-backwards"
    aria-hidden="true"
  >
    <Spinner :class="spinnerClass" />
  </div>
</template>

<script setup lang="ts">
// A dimmed spinner over an item's artwork while the item is being opened or
// about to play; the item itself carries aria-busy for assistive technology.
import { Spinner } from "@/components/ui/spinner";
import type { HTMLAttributes } from "vue";

interface Props {
  // the spinner's size, e.g. "size-5"
  spinnerClass: HTMLAttributes["class"];
}
defineProps<Props>();
</script>
