<template>
  <button
    v-if="overlay && !isTouch"
    type="button"
    class="absolute inset-0 flex items-center justify-center transition group-hover:bg-black/55 focus-visible:bg-black/55"
    :class="
      starting
        ? 'opacity-100'
        : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
    "
    :aria-label="label"
    :aria-disabled="starting || undefined"
    @click.stop="onClick"
  >
    <span
      class="flex size-7 items-center justify-center rounded-full bg-primary text-white"
    >
      <Spinner v-if="starting" />
      <Play v-else :size="13" fill="currentColor" :stroke-width="0" />
    </span>
  </button>
  <!-- a row that plays when tapped has no button to show progress on -->
  <ArtworkSpinner
    v-else-if="overlay && starting && tapPlays"
    spinner-class="size-4"
  />
  <button
    v-else-if="!overlay && isTouch && !tapPlays"
    type="button"
    class="flex size-7 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    :aria-label="label"
    :aria-disabled="starting || undefined"
    @click.stop="onClick"
  >
    <span
      class="flex size-[22px] items-center justify-center rounded-full bg-primary text-white"
    >
      <Spinner v-if="starting" class="size-3.5" />
      <Play v-else :size="11" fill="currentColor" :stroke-width="0" />
    </span>
  </button>
</template>

<script setup lang="ts">
import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import { Spinner } from "@/components/ui/spinner";
import { clickPlaysItem } from "@/composables/clickActions";
import type { MediaItemTypeOrItemMapping } from "@/plugins/api/interfaces";
import { Play } from "@lucide/vue";
import { useMediaQuery } from "@vueuse/core";
import { computed } from "vue";

export interface Props {
  label: string;
  // the item is about to play: shows progress. The button then ignores a press,
  // but still takes it, so it does not reach the row behind it
  starting?: boolean;
  // over the artwork, shown on hover: its parent needs `relative`, and the row
  // `group`. Otherwise a button of its own in the row, for touch screens where
  // nothing hovers. Give both the same item.
  overlay?: boolean;
  // the row's item: the touch button is left out when tapping the row plays it
  item?: MediaItemTypeOrItemMapping;
}
const props = withDefaults(defineProps<Props>(), {
  starting: false,
  overlay: false,
  item: undefined,
});

const emit = defineEmits<{
  click: [evt: MouseEvent];
}>();

// the buttons use v-if, since the !important Tailwind display utilities outrank
// the inline style v-show sets
const isTouch = useMediaQuery("(hover: none)");

const tapPlays = computed(() => !!props.item && clickPlaysItem(props.item));

const onClick = function (evt: MouseEvent) {
  if (!props.starting) emit("click", evt);
};
</script>
