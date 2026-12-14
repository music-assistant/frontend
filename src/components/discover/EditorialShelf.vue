<template>
  <section
    class="ed-shelf"
    :class="{ 'ed-shelf--dimmed': dimmed }"
    @mouseenter="hovering = canHover"
    @mouseleave="hovering = false"
  >
    <!-- above the title line, e.g. a heading shared by several shelves -->
    <div v-if="$slots.heading" class="mb-[10px] px-[var(--ed-gutter)]">
      <slot name="heading" />
    </div>
    <div
      class="ed-shelf__head"
      :class="{ 'ed-shelf__head--titled': !$slots.header }"
    >
      <slot name="header">
        <div class="ed-shelf__titles">
          <div class="ed-shelf__title-row">
            <h2 class="ed-shelf__title">{{ title }}</h2>
            <slot name="title-append" />
          </div>
          <span v-if="subtitle" class="ed-shelf__subtitle">{{ subtitle }}</span>
        </div>
      </slot>
      <div
        v-if="provider || $slots.actions || viewAllTo"
        class="ed-shelf__aside"
      >
        <ProviderIcon
          v-if="provider"
          class="ed-shelf__provider"
          :domain="provider"
          :size="20"
        />
        <div v-if="$slots.actions || viewAllTo" class="ed-shelf__actions">
          <slot name="actions" />
          <ViewAllLink
            v-if="viewAllTo"
            :to="viewAllTo"
            :name="title"
            :source="viewAllSource"
          />
        </div>
      </div>
    </div>

    <div
      class="ed-shelf__viewport"
      :style="{ '--ed-nav-top': navTop }"
      @wheel="onWheel"
    >
      <!-- prev -->
      <button
        class="ed-shelf__nav ed-shelf__nav--left"
        :style="{
          opacity: leftEdgeOpacity,
          visibility: leftNavVisible ? 'visible' : 'hidden',
        }"
        :aria-label="$t('tooltip.scroll_left')"
        @click="scroll(-1)"
      >
        <ChevronLeft :size="20" />
      </button>

      <div
        ref="track"
        class="ed-shelf__track ma-scroll"
        :class="{ 'ed-shelf__track--dragging': dragging }"
        :style="{
          '--ed-gap': gap + 'px',
          ...(tileArt != null ? { '--ed-tile-art': tileArt + 'px' } : {}),
        }"
        @scroll="onScroll"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @click.capture="onClickCapture"
        @dragstart.prevent
      >
        <slot />
      </div>

      <!-- next -->
      <button
        class="ed-shelf__nav ed-shelf__nav--right"
        :style="{
          opacity: rightEdgeOpacity,
          visibility: rightNavVisible ? 'visible' : 'hidden',
        }"
        :aria-label="$t('tooltip.scroll_right')"
        @click="scroll(1)"
      >
        <ChevronRight :size="20" />
      </button>
    </div>
  </section>
</template>

<script lang="ts">
export interface EditorialShelfExpose {
  scrollToStart: () => void;
  alignItemStart: (selector: string) => void;
}
</script>

<script setup lang="ts">
import ProviderIcon from "@/components/ProviderIcon.vue";
import { useDragScroll } from "@/composables/useDragScroll";
import { getBreakpointValue } from "@/plugins/breakpoint";
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import ViewAllLink from "@/components/ViewAllLink.vue";
import type { RouteLocationRaw } from "vue-router";

interface Props {
  title?: string;
  subtitle?: string | null;
  provider?: string;
  gap?: number;
  // where the arrows sit, in px from the top of the row, or "middle" to
  // centre them on the row
  navCenter?: number | "middle";
  dimmed?: boolean;
  tilesPerView?: number;
  // adds a "View all" link, e.g. to the full listing of the shelf's items
  viewAllTo?: RouteLocationRaw;
  // where the "View all" items come from, for screen readers, when another
  // shelf shares the title
  viewAllSource?: string;
}
const props = withDefaults(defineProps<Props>(), {
  title: "",
  subtitle: "",
  provider: "",
  gap: 14,
  navCenter: 92,
  dimmed: false,
  tilesPerView: 0,
  viewAllTo: undefined,
  viewAllSource: undefined,
});

const CARD_PAD = 16;
const PHONE_GAP = 4;
const PHONE_CARD_PAD = 8;
const MIN_ART = 120;
const MAX_ART = 280;
const ART_TOP_OFFSET = 12;
const DEFAULT_GUTTER = 28;

// Only track hover (for the nav chevrons) on hover-capable devices. On touch
// devices the emulated mouseenter would mutate the DOM, which makes mobile
// Safari swallow the first tap as "hover" instead of a click.
const canHover = window.matchMedia?.("(hover: hover)")?.matches ?? true;
const track = ref<HTMLElement | null>(null);
const hovering = ref(false);
const leftEdgeOpacity = ref(0);
const rightEdgeOpacity = ref(0);
const gutterWidth = ref(DEFAULT_GUTTER);
const tileArt = ref<number | null>(null);

const navTop = computed(() => {
  if (tileArt.value != null) return `${ART_TOP_OFFSET + tileArt.value / 2}px`;
  return props.navCenter === "middle" ? "50%" : `${props.navCenter}px`;
});
const leftNavVisible = computed(
  () => leftEdgeOpacity.value > 0 && (!canHover || hovering.value),
);
const rightNavVisible = computed(
  () => rightEdgeOpacity.value > 0 && (!canHover || hovering.value),
);

const verticalScrollParent = (el: HTMLElement): HTMLElement => {
  let node: HTMLElement | null = el.parentElement;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    if (
      /(auto|scroll|overlay)/.test(overflowY) &&
      node.scrollHeight > node.clientHeight + 1
    ) {
      return node;
    }
    node = node.parentElement;
  }
  return document.documentElement;
};

const onWheel = (e: WheelEvent) => {
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  e.preventDefault();

  if (Math.abs(e.deltaY) < 1) return;

  const scroller = verticalScrollParent(e.currentTarget as HTMLElement);
  scroller.scrollTop += e.deltaY;
};

const updateTileArt = () => {
  const el = track.value;
  if (!el || !props.tilesPerView || props.tilesPerView <= 0) {
    tileArt.value = null;
    return;
  }
  const isPhone = getBreakpointValue({ breakpoint: "bp1", condition: "lt" });
  const gap = isPhone ? Math.min(props.gap, PHONE_GAP) : props.gap;
  const cardPad = isPhone ? PHONE_CARD_PAD : CARD_PAD;
  const trackStyles = getComputedStyle(el);
  const horizontalInset =
    (Number.parseFloat(trackStyles.paddingLeft) || 0) +
    (Number.parseFloat(trackStyles.paddingRight) || 0);
  const contentWidth = el.clientWidth - horizontalInset;
  const size = contentWidth / props.tilesPerView - gap - cardPad;
  tileArt.value = Math.round(Math.max(MIN_ART, Math.min(MAX_ART, size)));
};

const updateEdgeOpacity = () => {
  const el = track.value;
  if (!el) return;
  const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
  const scrollPosition = Math.min(maxScroll, Math.max(0, el.scrollLeft));
  leftEdgeOpacity.value = Math.min(1, scrollPosition / gutterWidth.value);
  rightEdgeOpacity.value = Math.min(
    1,
    (maxScroll - scrollPosition) / gutterWidth.value,
  );
};

const updateLayout = () => {
  const el = track.value;
  if (!el) return;
  const trackStyles = getComputedStyle(el);
  gutterWidth.value =
    Number.parseFloat(trackStyles.paddingRight) ||
    Number.parseFloat(trackStyles.getPropertyValue("--ed-gutter")) ||
    DEFAULT_GUTTER;
  updateEdgeOpacity();
  updateTileArt();
};
const onScroll = () => updateEdgeOpacity();

watch(() => props.tilesPerView, updateTileArt);

const scroll = (dir: number) => {
  const el = track.value;
  if (!el) return;
  el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
};

const { dragging, onPointerDown, onPointerMove, onPointerUp, onClickCapture } =
  useDragScroll(track);

function scrollToStart() {
  const el = track.value;
  if (!el) return;
  el.scrollLeft = 0;
}

function alignItemStart(selector: string) {
  const el = track.value;
  if (!el) return;
  const item = el.querySelector(selector) as HTMLElement | null;
  if (!item) {
    scrollToStart();
    return;
  }
  const trackStyles = getComputedStyle(el);
  const startInset = Number.parseFloat(trackStyles.paddingLeft) || 0;
  const delta =
    item.getBoundingClientRect().left -
    el.getBoundingClientRect().left -
    startInset;
  el.scrollBy({ left: delta, behavior: "smooth" });
}

defineExpose<EditorialShelfExpose>({
  scrollToStart,
  alignItemStart,
});

let ro: ResizeObserver | undefined;
let mutationObserver: MutationObserver | undefined;
onMounted(() => {
  updateLayout();
  window.addEventListener("resize", updateLayout);
  if (track.value && "ResizeObserver" in window) {
    ro = new ResizeObserver(updateLayout);
    ro.observe(track.value);
  }
  if (track.value && "MutationObserver" in window) {
    mutationObserver = new MutationObserver(updateLayout);
    mutationObserver.observe(track.value, { childList: true, subtree: true });
  }
});
onBeforeUnmount(() => {
  window.removeEventListener("resize", updateLayout);
  ro?.disconnect();
  mutationObserver?.disconnect();
});
</script>

<style scoped>
.ed-shelf {
  --ed-gutter: 28px;
  --ed-card-pad: 8px;
  --ed-title-line: 28px;
  position: relative;
  margin-bottom: 32px;
}
.ed-shelf__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 14px;
  padding: 0 var(--ed-gutter);
}
.ed-shelf__titles {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.ed-shelf__title-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-width: 0;
}
.ed-shelf__title {
  margin: 0;
  font-size: 22px;
  line-height: var(--ed-title-line);
  font-weight: 700;
  letter-spacing: -0.4px;
  color: rgb(var(--v-theme-on-background));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ed-shelf__subtitle {
  font-size: 13px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  white-space: nowrap;
  margin-left: 1px;
}
.ed-shelf__aside {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}
/* centred on the title's line, whatever the subtitle or icons beside it */
.ed-shelf__head--titled .ed-shelf__aside {
  align-self: flex-start;
  min-height: var(--ed-title-line);
}
.ed-shelf__provider {
  flex-shrink: 0;
}
.ed-shelf__actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
.ed-shelf--dimmed {
  opacity: 0.4;
}

.ed-shelf__viewport {
  position: relative;
}
.ed-shelf__track {
  box-sizing: border-box;
  display: flex;
  align-items: flex-start;
  gap: var(--ed-gap, 14px);
  position: relative;
  overflow-x: auto;
  overflow-y: visible;
  overscroll-behavior-x: contain;
  /* Keep resting content on the page grid while letting scrolled content
     travel through the gutters to the viewport edge. */
  padding-block: 4px;
  padding-left: calc(var(--ed-gutter) - var(--ed-card-pad));
  padding-right: var(--ed-gutter);
  /* pan-y too: a vertical swipe starting on a tile must scroll the page */
  touch-action: pan-x pan-y;
  scroll-snap-type: x proximity;
  overflow-anchor: none;
  scroll-padding-left: calc(var(--ed-gutter) - var(--ed-card-pad));
  scroll-padding-right: var(--ed-gutter);
}
.ed-shelf__track--dragging {
  cursor: grabbing;
  user-select: none;
  /* snapping fights the drag while the pointer drives scrollLeft */
  scroll-snap-type: none;
}
.ma-scroll {
  scrollbar-width: none;
}
.ma-scroll::-webkit-scrollbar {
  display: none;
}

.ed-shelf__nav {
  position: absolute;
  top: var(--ed-nav-top, 96px);
  transform: translateY(-50%);
  z-index: 3;
  width: 38px;
  height: 38px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: rgb(var(--v-theme-on-background));
  background: rgb(var(--v-theme-panel));
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
  transition:
    background 0.15s ease,
    transform 0.15s ease;
}
.ed-shelf__nav:hover {
  background: rgb(var(--v-theme-surface));
}
.ed-shelf__nav:active {
  transform: translateY(-50%) scale(0.94);
}
.ed-shelf__nav--left {
  left: 12px;
}
.ed-shelf__nav--right {
  right: 12px;
}

@media (max-width: 600px) {
  .ed-shelf {
    --ed-gutter: 16px;
    margin-bottom: 16px;
  }
  .ed-shelf__head {
    margin-bottom: 0;
  }
  .ed-shelf__title {
    font-size: 19px;
  }
  .ed-shelf__nav {
    display: none;
  }
}

@media (max-width: 500px) {
  .ed-shelf {
    --ed-card-pad: 4px;
  }
  .ed-shelf__track {
    /* cards without inner padding set a wider gap so they don't touch */
    gap: var(--ed-phone-gap, 4px);
  }
}
</style>
