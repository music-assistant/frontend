<template>
  <svg
    class="pointer-events-none absolute inset-0 size-full overflow-visible"
    :class="layer === 'back' ? 'z-0' : 'z-20'"
    aria-hidden="true"
  >
    <g v-for="cable in cables" :key="cable.key">
      <path
        :d="cable.path"
        fill="none"
        stroke-linecap="round"
        class="transition-[stroke,opacity] duration-150"
        :class="{
          'patch-cable--selected': cable.selected && !cable.removed,
        }"
        :style="{ stroke: cable.colour, opacity: cableOpacity(cable) }"
        :stroke-width="cable.width"
        :stroke-dasharray="cable.removed ? REMOVED_CABLE_DASH : undefined"
      />
      <Tooltip v-if="cable.tag !== null">
        <TooltipTrigger as-child>
          <path
            :d="cable.path"
            fill="none"
            stroke="transparent"
            :stroke-width="CABLE_HIT_WIDTH"
            class="cursor-pointer [pointer-events:stroke]"
            @click="emit('select', cable.tag)"
            @pointerenter="emit('hover', cable.tag)"
            @pointerleave="emit('hover', null)"
          />
        </TooltipTrigger>
        <TooltipContent>{{ cable.label }}</TooltipContent>
      </Tooltip>
    </g>
    <path
      v-if="drag"
      :d="cablePath(drag.x1, drag.y1, drag.x2, drag.y2, vertical)"
      fill="none"
      stroke-linecap="round"
      stroke-dasharray="6 5"
      stroke-width="2.5"
      :style="{ stroke: PRIMARY }"
    />
  </svg>
</template>

<script setup lang="ts">
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { CableDrag } from "@/composables/useCableDrag";
import { cablePath, REMOVED_CABLE_DASH } from "@/helpers/genre_patchbay";

const CABLE_HIT_WIDTH = 12;
const DIM_OPACITY = 0.1;
// low, as the resting cables are all the same neutral grey
const CABLE_OPACITY = 0.35;
const REMOVED_OPACITY = 0.25;
const PRIMARY = "rgb(var(--v-theme-primary))";

export interface PatchCable {
  key: string;
  // null for the overflow cable, which stands for several
  tag: string | null;
  path: string;
  width: number;
  colour: string;
  selected: boolean;
  hovered: boolean;
  dim: boolean;
  // every item with the source genre was removed from this genre
  removed: boolean;
  label: string;
}

defineProps<{
  cables: PatchCable[];
  layer: "back" | "front";
  vertical: boolean;
  // only the front layer shows the cable being pulled
  drag?: CableDrag | null;
}>();
const emit = defineEmits<{
  select: [tag: string];
  hover: [tag: string | null];
}>();

const cableOpacity = (cable: PatchCable) => {
  if (cable.hovered) return 1;
  if (cable.dim) return DIM_OPACITY;
  if (cable.selected) return 1;
  return cable.removed ? REMOVED_OPACITY : CABLE_OPACITY;
};
</script>

<style scoped>
.patch-cable--selected {
  stroke-dasharray: 10 12;
  animation: patch-cable-flow 1.6s linear infinite;
}
@keyframes patch-cable-flow {
  to {
    stroke-dashoffset: -22;
  }
}
@media (prefers-reduced-motion: reduce) {
  .patch-cable--selected {
    animation: none;
  }
}
</style>
