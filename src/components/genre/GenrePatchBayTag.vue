<template>
  <div
    class="flex w-fit max-w-full items-center"
    :class="vertical ? 'flex-col-reverse gap-1' : 'ml-auto gap-2'"
    @click="emit('click')"
    @pointerdown="emit('press', $event)"
  >
    <Tooltip>
      <TooltipTrigger as-child>
        <button
          type="button"
          class="focus-visible:ring-ring/50 flex min-w-0 touch-pan-y gap-1.5 border transition-[opacity,background-color,border-color] outline-none hover:bg-accent focus-visible:ring-[3px]"
          :class="[
            vertical
              ? VERTICAL_CHIP_CLASS
              : 'items-baseline rounded-2xl px-3.5 py-1.5 text-base',
            removed ? 'border-dashed' : '',
            fadeClass,
          ]"
          :style="selected || lit ? litStyle : undefined"
          :aria-pressed="selected"
        >
          <span class="min-h-0 truncate">{{ tag.tag }}</span>
          <span
            v-if="renamedTo"
            class="min-h-0 min-w-0 truncate text-muted-foreground"
            :class="detailClass"
          >
            &rarr; {{ renamedTo }}
          </span>
          <span
            class="shrink-0 text-muted-foreground tabular-nums"
            :class="detailClass"
          >
            {{ tag.count.toLocaleString() }}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent>{{ tooltip }}</TooltipContent>
    </Tooltip>
    <span
      :data-jack="`tag:${tag.tag}`"
      class="shrink-0 cursor-grab transition-opacity"
      :class="[JACK_CLASS, fadeClass]"
      :style="{ borderColor: colour }"
    ></span>
  </div>
</template>

<script setup lang="ts">
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  isRemovedTag,
  JACK_CLASS,
  VERTICAL_PILL_SIZE_CLASS,
} from "@/helpers/genre_patchbay";
import type { GenreTag } from "@/plugins/api/interfaces";
import { computed } from "vue";

const SELECTED_TINT_PERCENT = 14;
// the name reads bottom to top in a narrow chip, like the genres above it
const VERTICAL_CHIP_CLASS = [
  VERTICAL_PILL_SIZE_CLASS,
  "items-center rotate-180 rounded-full py-3 text-sm [writing-mode:vertical-rl]",
];

const props = defineProps<{
  tag: GenreTag;
  colour: string;
  selected: boolean;
  // hovered, or wired to the selection
  lit?: boolean;
  dim: boolean;
  tooltip: string;
  // the genre name when the tag is called something else, null for the same name
  renamedTo: string | null;
  // the rotated bay puts the jack above the chip
  vertical: boolean;
}>();
const emit = defineEmits<{ click: []; press: [event: PointerEvent] }>();

// counts and rename markers, a step below the name
const detailClass = computed(() => (props.vertical ? "text-xs" : "text-sm"));

const removed = computed(() => isRemovedTag(props.tag));
const fadeClass = computed(() => {
  if (props.dim) return "opacity-30";
  return removed.value && !props.selected ? "opacity-50" : "";
});

const litStyle = computed(() => ({
  borderColor: props.colour,
  backgroundColor: `color-mix(in srgb, ${props.colour} ${SELECTED_TINT_PERCENT}%, transparent)`,
}));
</script>
