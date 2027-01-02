<template>
  <!-- clips the red strip, which waits past the end of the row -->
  <div
    ref="wrapper"
    class="touch-pan-y overflow-hidden rounded-sm"
    @touchstart.passive="onTouchStart"
    @touchmove.passive="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="settle"
  >
    <CommandItem
      :value="`recent:${term}`"
      :class="[
        'group/recent py-2',
        axis !== 'horizontal' && 'motion-safe:transition-transform',
      ]"
      :style="
        offset > 0 ? { transform: `translateX(-${offset}px)` } : undefined
      "
      @select="emit('select')"
    >
      <History class="size-4" />
      <span class="truncate">{{ term }}</span>
      <!-- the negative margin keeps the button from making the row taller -->
      <button
        type="button"
        tabindex="-1"
        data-slot="recent-search-remove"
        :class="[
          '-my-1 ml-auto inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground',
          !isTouch && 'invisible group-data-[highlighted]/recent:visible',
        ]"
        :aria-label="
          $t(
            isTouch ? 'recent_search_remove' : 'recent_search_remove_shortcut',
            [term],
          )
        "
        @mousedown.prevent
        @touchend="onButtonTap"
        @click.stop="removeAndMoveOn"
      >
        <X class="size-4 text-current" />
      </button>
      <span
        aria-hidden="true"
        :class="[
          'absolute inset-y-0 left-full flex w-full items-center px-4',
          farEnough ? 'bg-destructive' : 'bg-destructive/60',
        ]"
      >
        <Trash2 class="size-4 text-white" />
      </span>
    </CommandItem>
  </div>
</template>

<script setup lang="ts">
import { CommandItem } from "@/components/ui/command";
import { $t } from "@/plugins/i18n";
import { History, Trash2, X } from "@lucide/vue";
import { injectListboxRootContext } from "reka-ui";
import { computed, ref, useTemplateRef } from "vue";

const DIRECTION_LOCK_PX = 12;
const REMOVE_DISTANCE_PX = 96;

defineProps<{
  term: string;
  isTouch: boolean;
}>();

const emit = defineEmits<{
  select: [];
  remove: [];
}>();

const listbox = injectListboxRootContext(null);
const wrapper = useTemplateRef("wrapper");

// unset until the finger has moved far enough to tell a swipe from a scroll
const axis = ref<"horizontal" | "vertical">();
const offset = ref(0);
const farEnough = computed(() => offset.value >= REMOVE_DISTANCE_PX);

let startX = 0;
let startY = 0;

// the highlight goes to the next search, or back to the one before the last
function removeAndMoveOn() {
  const neighbour =
    wrapper.value?.nextElementSibling ?? wrapper.value?.previousElementSibling;
  const row = neighbour?.querySelector<HTMLElement>("[role=option]");
  if (row) listbox?.changeHighlight(row);
  emit("remove");
}

// on a laptop with a touch screen, a finger that lifts takes the highlight with
// it, and so hides the button before its click
function onButtonTap(event: TouchEvent) {
  if (axis.value) return;
  event.preventDefault();
  emit("remove");
}

function onTouchStart(event: TouchEvent) {
  settle();
  const touch = event.touches[0];
  startX = touch.clientX;
  startY = touch.clientY;
}

function onTouchMove(event: TouchEvent) {
  const touch = event.touches[0];
  const deltaX = touch.clientX - startX;
  const deltaY = touch.clientY - startY;

  // decided once per touch: a swipe survives the drift of a thumb, and a scroll
  // never turns into a swipe
  axis.value ??= dominantAxis(Math.abs(deltaX), Math.abs(deltaY));
  if (axis.value !== "horizontal") return;

  // less the distance that decided the axis, so the row does not jump
  offset.value = Math.max(0, -deltaX - DIRECTION_LOCK_PX);
}

function onTouchEnd(event: TouchEvent) {
  if (axis.value !== "horizontal") return;
  // iOS can take a short swipe for a tap, which would open the search; Chrome
  // rules that out itself, and by then the event can no longer be cancelled
  if (event.cancelable) event.preventDefault();
  if (farEnough.value) emit("remove");
  settle();
}

function settle() {
  axis.value = undefined;
  offset.value = 0;
}

function dominantAxis(distanceX: number, distanceY: number) {
  if (Math.max(distanceX, distanceY) < DIRECTION_LOCK_PX) return undefined;
  return distanceX > distanceY ? "horizontal" : "vertical";
}
</script>
