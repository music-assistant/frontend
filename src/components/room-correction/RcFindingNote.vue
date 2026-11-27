<template>
  <div
    class="pointer-events-none absolute z-10 grid w-[min(270px,100%)] gap-1 rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
    :style="{
      top: `clamp(0px, ${y - NOTE_LIFT_PX}px, ${plotBottom - NOTE_HEIGHT_PX}px)`,
      [left < 50 ? 'left' : 'right']:
        `min(calc(${left < 50 ? left : 100 - left}% + 16px), calc(100% - min(270px, 100%)))`,
    }"
    role="note"
  >
    <span class="font-medium">{{ title }}</span>
    <span class="text-muted-foreground">{{ text }}</span>
    <RcFindingChips
      :channels="finding.channels"
      :status="finding.status"
      :corrected="finding.corrected"
    />
  </div>
</template>

<script setup lang="ts">
import type { RoomFinding } from "@/helpers/about_room";
import RcFindingChips from "./RcFindingChips.vue";

const NOTE_LIFT_PX = 60;
// about the height of a note with four lines of text and two rows of chips
const NOTE_HEIGHT_PX = 170;

defineProps<{
  finding: RoomFinding;
  title: string;
  text: string;
  // the marker's place, in percent of the width and in px from the top
  left: number;
  y: number;
  // the note stays above this, clear of the labels under the graph
  plotBottom: number;
}>();
</script>
