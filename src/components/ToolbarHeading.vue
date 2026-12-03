<template>
  <div ref="headingEl" class="toolbar-heading">
    <component
      :is="to ? RouterLink : 'span'"
      :to="to"
      class="toolbar-heading-title"
    >
      {{ title }}
    </component>
    <v-breadcrumbs
      v-if="items.length"
      ref="trailEl"
      :items="trail.crumbs"
      class="pa-0 toolbar-heading-trail"
    >
      <template #item="{ item, index }">
        <button
          v-if="index === trail.collapsedIndex"
          type="button"
          class="toolbar-heading-more"
          :aria-label="t('tooltip.show_full_path')"
          :title="t('tooltip.show_full_path')"
          @click="expanded = true"
        >
          {{ ELLIPSIS }}
        </button>
        <v-breadcrumbs-item v-else v-bind="item" />
      </template>
    </v-breadcrumbs>
  </div>
</template>

<script setup lang="ts">
import { isPhoneSizedScreen } from "@/plugins/breakpoint";
import { useEventListener, useResizeObserver } from "@vueuse/core";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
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

const { t } = useI18n();
const expanded = ref(false);
const headingEl = ref<HTMLElement | null>(null);
const trailEl = ref<{ $el: HTMLElement } | null>(null);
// the uncollapsed trail against the heading, whose width does not depend on the
// trail, so collapsing can follow the room both ways without flipping back
const fullWidth = ref(0);
const availableWidth = ref(0);
const overflowing = computed(() => fullWidth.value > availableWidth.value);
// cleared when the user scrolls back, so a resize does not jump the trail
let pinnedToEnd = true;

// moving to another page gives a trail that was never collapsed by hand
watch(
  () => props.items,
  () => {
    expanded.value = false;
    fullWidth.value = 0;
  },
);

const trail = computed(() => {
  // crumbs in a trail can share a route and differ only by query, so only an
  // exact match may announce itself as the current page
  const crumbs = props.items.map((item) => ({ ...item, exact: true }));
  if (
    expanded.value ||
    !isPhoneSizedScreen() ||
    crumbs.length < PHONE_MAX_CRUMBS ||
    (crumbs.length === PHONE_MAX_CRUMBS && !overflowing.value)
  ) {
    return { crumbs, collapsedIndex: -1 };
  }
  return {
    crumbs: [crumbs[0], { title: ELLIPSIS }, crumbs[crumbs.length - 1]],
    collapsedIndex: 1,
  };
});

// on a phone a trail that still overflows shows its end, the page you are on
const fitTrail = () => {
  const heading = headingEl.value;
  const el = trailEl.value?.$el;
  if (!heading || !el || !isPhoneSizedScreen()) return;
  availableWidth.value = heading.clientWidth;
  if (trail.value.collapsedIndex === -1) fullWidth.value = el.scrollWidth;
  if (pinnedToEnd) el.scrollLeft = el.scrollWidth;
};
watch(
  trail,
  () => {
    pinnedToEnd = true;
    fitTrail();
  },
  { flush: "post" },
);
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

/* the trail can outgrow the toolbar, so it scrolls rather than pushing the
   actions off the end */
.toolbar-heading-trail {
  max-width: 100%;
  overflow-x: auto;
  font-size: 0.7rem;
  scrollbar-width: none;
}

.toolbar-heading-trail::-webkit-scrollbar {
  display: none;
}

.toolbar-heading-trail :deep(.v-breadcrumbs-item) {
  padding: 0;
  font-size: inherit;
  white-space: nowrap;
  opacity: 0.6;
}

/* vuetify dims the last crumb as "disabled"; it is the page you are on, so it
   is the one that stands out and the trail above it recedes */
.toolbar-heading-trail :deep(.v-breadcrumbs-item--disabled) {
  opacity: 1;
}

.toolbar-heading-trail :deep(.v-breadcrumbs-divider) {
  padding: 0 4px;
  font-size: inherit;
  opacity: 0.6;
}

/* stands in for the crumbs a phone has no room for, and reveals them on tap */
.toolbar-heading-more {
  background: none;
  border: none;
  color: inherit;
  cursor: pointer;
  font: inherit;
  padding: 0 2px;
  opacity: 0.6;
}

@media (max-width: 600px) {
  .toolbar-heading-trail {
    font-size: 0.65rem;
  }
}
</style>
