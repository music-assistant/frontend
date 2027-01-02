<template>
  <button
    v-hold="onHold"
    type="button"
    class="ed-hero ma-tap"
    :class="{ 'ed-hero--large': large }"
    :aria-busy="starting || undefined"
    @click="onClick"
    @contextmenu.prevent="onMenu"
    @touchstart.passive="holdFired = false"
  >
    <div class="ed-hero__bg" :style="{ background: art.gradient }">
      <img
        v-if="art.image"
        class="ed-hero__img"
        loading="lazy"
        :src="art.image"
        alt=""
      />
    </div>
    <div class="ed-hero__scrim"></div>
    <div class="ed-hero__content">
      <div class="ed-hero__tag">
        <Sparkles :size="12" />
        <span>{{ tag }}</span>
      </div>
      <div class="ed-hero__body">
        <div class="ed-hero__kind">{{ kind }}</div>
        <div class="ed-hero__title">{{ getFullName(item) }}</div>
        <div v-if="subtitle" class="ed-hero__subtitle">{{ subtitle }}</div>
      </div>
    </div>
    <span
      class="ed-hero__play"
      :class="{ 'ed-hero__play--starting': starting }"
      @click.stop="onPlay"
    >
      <Spinner v-if="starting" class="size-5" />
      <Play
        v-else
        :size="18"
        fill="currentColor"
        :stroke-width="0"
        class="ed-hero__play-icon play-icon-centered"
      />
    </span>
    <!-- a touch screen has no play button to show progress on -->
    <ArtworkSpinner v-if="starting && isTouch" spinner-class="size-8" />
  </button>
</template>

<script setup lang="ts">
import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import { itemArtwork } from "@/components/discover/editorialArtwork";
import { Spinner } from "@/components/ui/spinner";
import { useStartingItems } from "@/composables/useStartingItems";
import {
  handleMediaItemClick,
  handleMenuBtnClick,
  handlePlayBtnClick,
} from "@/helpers/media_item_actions";
import { getFullName } from "@/helpers/full_name";
import { getArtistsString } from "@/helpers/utils";
import {
  type Album,
  type ItemMapping,
  type MediaItemType,
  type Track,
} from "@/plugins/api/interfaces";
import { Play, Sparkles } from "@lucide/vue";
import { useMediaQuery } from "@vueuse/core";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

interface Props {
  item: MediaItemType | ItemMapping;
  tag?: string;
  large?: boolean;
}
const props = defineProps<Props>();
const { t } = useI18n();
const { isStarting } = useStartingItems();
const starting = computed(() => isStarting(props.item.uri));
const isTouch = useMediaQuery("(hover: none)");

const art = computed(() =>
  itemArtwork(props.item, props.large ? 640 : 320, true),
);
const kind = computed(() => t(props.item.media_type));
const tag = computed(() => props.tag || t("recently_played"));

const subtitle = computed(() => {
  const it = props.item as Partial<Album & Track & { owner?: string }>;
  if (it.artists?.length) return getArtistsString(it.artists, 1);
  if (it.owner) return it.owner;
  return undefined;
});

// Set while a long-press opened the context menu, so the click that fires on
// finger-lift does not also navigate. Reset on the next touchstart.
const holdFired = ref(false);

const onClick = (e: MouseEvent) => {
  if (holdFired.value) {
    holdFired.value = false;
    return;
  }
  handleMediaItemClick(props.item, e.clientX, e.clientY);
};
const onPlay = (e: MouseEvent) =>
  handlePlayBtnClick(props.item, e.clientX, e.clientY);
const onMenu = (e: MouseEvent) =>
  handleMenuBtnClick(props.item, e.clientX, e.clientY);
// Long-press on touch devices: open the same context menu as right-click.
const onHold = (e: TouchEvent) => {
  holdFired.value = true;
  const touch = e.touches?.[0];
  handleMenuBtnClick(props.item, touch?.clientX ?? 0, touch?.clientY ?? 0);
};
</script>

<style scoped>
.ed-hero {
  position: relative;
  overflow: hidden;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
  cursor: pointer;
  text-align: left;
  padding: 0;
  background: transparent;
  color: #fff;
  min-height: 133px;
  transition: transform 0.18s ease;
}
.ed-hero--large {
  min-height: 280px;
}
.ed-hero:hover {
  transform: translateY(-2px);
}
.ma-tap:active {
  transform: scale(0.985);
}
.ed-hero__bg,
.ed-hero__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.ed-hero__img {
  object-fit: cover;
}
.ed-hero__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(0, 0, 0, 0.4) 0%,
    rgba(0, 0, 0, 0.2) 25%,
    rgba(0, 0, 0, 0.4) 60%,
    rgba(0, 0, 0, 0.75) 100%
  );
}
.ed-hero__content {
  position: relative;
  z-index: 1;
  height: 100%;
  padding: 16px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.ed-hero--large .ed-hero__content {
  padding: 22px;
}
.ed-hero__tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  opacity: 0.95;
}
.ed-hero__kind {
  font-size: 11px;
  opacity: 0.9;
  margin-bottom: 4px;
  font-weight: 500;
}
.ed-hero__title {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.5px;
  line-height: 1.1;
  margin-bottom: 4px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ed-hero--large .ed-hero__title {
  font-size: 28px;
}
.ed-hero__subtitle {
  font-size: 12px;
  opacity: 0.85;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ed-hero__play {
  position: absolute;
  bottom: 12px;
  right: 12px;
  width: 40px;
  height: 40px;
  border-radius: 999px;
  background: var(--primary);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  pointer-events: none;
  transform: translateY(8px);
  transition:
    opacity 0.18s,
    transform 0.18s;
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.35);
  z-index: 2;
}
.ed-hero__play-icon {
  fill: currentColor;
  stroke: none;
}
.ed-hero:hover .ed-hero__play,
.ed-hero__play--starting {
  opacity: 1;
  pointer-events: auto;
  transform: translateY(0);
}
/* Touch devices: no hover-revealed play button — tap goes straight to the
   content and long-press opens the context menu instead. */
@media (hover: none) {
  .ed-hero__play {
    display: none;
  }
}
</style>
