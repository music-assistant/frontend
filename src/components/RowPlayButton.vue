<template>
  <button
    v-if="overlay && !isTouch"
    type="button"
    class="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 aria-disabled:opacity-0"
    :aria-label="label"
    :aria-disabled="busy || undefined"
    @click.stop="onClick"
  >
    <span
      class="flex size-7 items-center justify-center rounded-full bg-primary text-white"
    >
      <Play :size="13" fill="currentColor" :stroke-width="0" />
    </span>
  </button>
  <button
    v-else-if="showTouchButton"
    type="button"
    class="flex size-7 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:opacity-50"
    :aria-label="label"
    :aria-disabled="busy || undefined"
    @click.stop="onClick"
  >
    <span
      class="flex size-[22px] items-center justify-center rounded-full bg-primary text-white"
    >
      <Play :size="11" fill="currentColor" :stroke-width="0" />
    </span>
  </button>
</template>

<script setup lang="ts">
import { clickPlaysItem } from "@/composables/clickActions";
import type { MediaItemTypeOrItemMapping } from "@/plugins/api/interfaces";
import { Play } from "@lucide/vue";
import { useMediaQuery } from "@vueuse/core";
import { computed } from "vue";

export interface Props {
  label: string;
  // the item is opening or about to play. The button then ignores a press, but
  // still takes it, so it does not reach the row behind it
  busy?: boolean;
  // over the artwork, shown on hover: its parent needs `relative`, and the row
  // `group`. Otherwise a button of its own in the row, for touch screens where
  // nothing hovers.
  overlay?: boolean;
  // the row's item: the touch button is left out when tapping the row plays it
  item?: MediaItemTypeOrItemMapping;
}
const props = withDefaults(defineProps<Props>(), {
  busy: false,
  overlay: false,
  item: undefined,
});

const emit = defineEmits<{
  click: [evt: MouseEvent];
}>();

// the buttons use v-if, since the !important Tailwind display utilities outrank
// the inline style v-show sets
const isTouch = useMediaQuery("(hover: none)");

const showTouchButton = computed(
  () =>
    !props.overlay &&
    isTouch.value &&
    !(props.item && clickPlaysItem(props.item)),
);

const onClick = function (evt: MouseEvent) {
  if (!props.busy) emit("click", evt);
};
</script>
