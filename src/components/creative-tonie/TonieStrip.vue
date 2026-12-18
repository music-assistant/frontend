<template>
  <div class="relative shrink-0">
    <div
      ref="track"
      class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="group"
      :aria-label="label"
      @scroll="update"
    >
      <slot />
    </div>
    <div
      v-if="canScrollLeft"
      class="pointer-events-none absolute inset-y-0 -left-1 flex w-16 items-center bg-gradient-to-r from-background to-transparent"
    >
      <Button
        variant="secondary"
        size="icon-sm"
        class="pointer-events-auto rounded-full shadow-md"
        :aria-label="$t('tooltip.scroll_left')"
        @click="scroll(-1)"
      >
        <ChevronLeft class="size-4" />
      </Button>
    </div>
    <div
      v-if="canScrollRight"
      class="pointer-events-none absolute inset-y-0 -right-1 flex w-16 items-center justify-end bg-gradient-to-l from-background to-transparent"
    >
      <Button
        variant="secondary"
        size="icon-sm"
        class="pointer-events-auto rounded-full shadow-md"
        :aria-label="$t('tooltip.scroll_right')"
        @click="scroll(1)"
      >
        <ChevronRight class="size-4" />
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { $t } from "@/plugins/i18n";
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { useMutationObserver, useResizeObserver } from "@vueuse/core";
import { nextTick, onMounted, ref, watch } from "vue";

// how much of the visible width one click scrolls
const SCROLL_PART = 0.8;
// rounding of scroll positions in the browser
const EDGE_TOLERANCE = 2;

const props = defineProps<{
  label: string;
  // a selector of the card to keep in view, such as the selected tonie
  activeSelector?: string;
}>();

const track = ref<HTMLElement | null>(null);
const canScrollLeft = ref(false);
const canScrollRight = ref(false);

function update(): void {
  const el = track.value;
  if (!el) return;
  canScrollLeft.value = el.scrollLeft > EDGE_TOLERANCE;
  canScrollRight.value =
    el.scrollLeft + el.clientWidth < el.scrollWidth - EDGE_TOLERANCE;
}

function scroll(direction: -1 | 1): void {
  const el = track.value;
  if (!el) return;
  el.scrollBy({
    left: direction * el.clientWidth * SCROLL_PART,
    behavior: "smooth",
  });
}

useResizeObserver(track, update);
useMutationObserver(track, update, { childList: true, subtree: true });
onMounted(update);

// the selected card scrolls into view, for one selected from the context menu
watch(
  () => props.activeSelector,
  async (selector) => {
    await nextTick();
    if (!selector) return;
    track.value?.querySelector(selector)?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
  },
  { immediate: true },
);
</script>
