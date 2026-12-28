<template>
  <!-- sized to the room it is given rather than to the trail, so the trail can
       be fitted against it -->
  <div ref="headingEl" class="toolbar-heading w-screen max-w-full">
    <component
      :is="to ? RouterLink : 'span'"
      :to="to"
      class="toolbar-heading-title"
    >
      {{ title }}
    </component>
    <ToolbarHeadingTrail
      v-if="items.length"
      ref="trailEl"
      :crumbs="trail.crumbs"
      :collapsed-index="trail.collapsedIndex"
      @expand="expand"
    />
    <!-- the full trail at the current font size, measured to decide whether it fits -->
    <div
      v-if="fitMeasured"
      aria-hidden="true"
      inert
      class="h-0 self-stretch overflow-hidden"
    >
      <ToolbarHeadingTrail
        ref="fullTrailEl"
        :crumbs="items"
        class="w-max max-w-none"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import ToolbarHeadingTrail from "@/components/ToolbarHeadingTrail.vue";
import { isPhoneSizedScreen } from "@/plugins/breakpoint";
import {
  useElementSize,
  useEventListener,
  useResizeObserver,
} from "@vueuse/core";
import { computed, ref, watch } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";

// beyond this a phone shows only where the trail starts and where you are now,
// and at this length too when the trail does not fit
const PHONE_MAX_CRUMBS = 3;
const ELLIPSIS = "…";

// properties
interface Props {
  title: string;
  // leave unset on the section root, where the heading has nowhere to link to
  to?: RouteLocationRaw;
  items?: ToolbarHeadingItem[];
}
const props = withDefaults(defineProps<Props>(), {
  to: undefined,
  items: () => [],
});

const expanded = ref(false);
const headingEl = ref<HTMLElement | null>(null);
const trailEl = ref<{ $el: HTMLElement } | null>(null);
const fullTrailEl = ref<{ $el: HTMLElement } | null>(null);
const { width: availableWidth } = useElementSize(headingEl);
const { width: fullWidth } = useElementSize(() => fullTrailEl.value?.$el);
// cleared when the user scrolls back, so a refit does not jump the trail
let pinnedToEnd = true;

// at this length only the room decides whether the trail collapses
const fitMeasured = computed(
  () => isPhoneSizedScreen() && props.items.length === PHONE_MAX_CRUMBS,
);

// moving to another page gives a trail that was never collapsed by hand
watch(
  () => props.items,
  () => {
    expanded.value = false;
    pinnedToEnd = true;
  },
);

const trail = computed(() => {
  const crumbs = props.items;
  if (
    expanded.value ||
    !isPhoneSizedScreen() ||
    crumbs.length < PHONE_MAX_CRUMBS ||
    (crumbs.length === PHONE_MAX_CRUMBS &&
      fullWidth.value <= availableWidth.value)
  ) {
    return { crumbs, collapsedIndex: -1 };
  }
  return {
    crumbs: [
      crumbs[0],
      { title: ELLIPSIS, disabled: false },
      crumbs[crumbs.length - 1],
    ],
    collapsedIndex: 1,
  };
});

function expand() {
  expanded.value = true;
  pinnedToEnd = true;
}

// on a phone a trail that still overflows shows its end, the page you are on
const fitTrail = () => {
  const el = trailEl.value?.$el;
  if (el && pinnedToEnd && isPhoneSizedScreen()) el.scrollLeft = el.scrollWidth;
};
watch(trail, fitTrail, { flush: "post" });
// rotating, or toolbar actions arriving after the trail, change the room
useResizeObserver(headingEl, fitTrail);
useEventListener(
  () => trailEl.value?.$el,
  "scroll",
  (event: Event) => {
    const el = event.target as HTMLElement;
    pinnedToEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
  },
  { passive: true },
);
</script>

<script lang="ts">
export interface ToolbarHeadingItem {
  title: string;
  // marks the page you are on: highlighted and not clickable, even with a route
  disabled: boolean;
  to?: RouteLocationRaw;
}
</script>

<style scoped>
.toolbar-heading {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  min-width: 0;
  line-height: 1.2;
}

/* the trail carries the detail, so the heading only has to name the section */
.toolbar-heading-title {
  color: inherit;
  text-decoration: none;
  font-size: 1rem;
  font-weight: 500;
}
</style>
