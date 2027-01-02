<template>
  <div
    v-hold="onHold"
    class="ed-card ma-tap"
    role="button"
    tabindex="0"
    :aria-busy="opening || starting || undefined"
    :class="{
      'ed-card--unavailable': !isAvailable && !notInLibrary,
      'ed-card--not-in-library': unmatched,
      'ed-card--fluid': fluid,
      'ed-card--disabled': disabled,
      'ed-card--round': round,
    }"
    @click="onClick"
    @keydown.enter.self="onClick"
    @keydown.space.self.prevent="onClick"
    @contextmenu.prevent="onMenu"
    @touchstart.passive="holdFired = false"
  >
    <div class="ed-card__art" :style="getStyle">
      <img
        v-if="artImage && props.item.media_type != MediaType.COLLECTION"
        class="ed-card__img"
        :class="{
          'ed-card__img--genre': isGenre,
          'ed-card__img--provider': !art.image,
        }"
        loading="lazy"
        :src="artImage"
        alt=""
        @error="artFailed = true"
      />
      <MediaCollectionThumb
        v-else-if="props.item.media_type == MediaType.COLLECTION"
        :item="props.item as MediaCollection<MediaItemType>"
      />
      <span
        v-else-if="art.placeholderIcon"
        class="ed-card__placeholder absolute inset-0 flex items-center justify-center"
        aria-hidden="true"
      >
        <component
          :is="art.placeholderIcon"
          class="size-[40%] text-white/55 drop-shadow-[0_2px_8px_rgba(0,0,0,0.25)]"
        />
      </span>
      <ProviderIcon
        v-if="providerDomain"
        class="ed-card__provider"
        :domain="providerDomain"
        :size="20"
      />
      <NowPlayingBadge
        v-if="isPlaying"
        :show-badge="false"
        icon-style="position: absolute; right: 6px; bottom: 6px; z-index: 2"
      />
      <!-- the now playing bars take this corner while the item plays -->
      <span
        v-if="playedStateLabel && !isPlaying"
        class="ed-card__played"
        role="img"
        :title="playedStateLabel"
        :aria-label="playedStateLabel"
      >
        <Check v-if="playedState === 'fully_played'" :size="16" />
        <ClockFading v-else :size="16" />
      </span>
      <slot name="art-overlay" />
      <!-- a touch screen has no play button to show progress on -->
      <ArtworkSpinner
        v-if="opening || (starting && isTouch)"
        spinner-class="size-8"
      />
      <div
        v-if="showCheckboxes"
        class="ed-card__select"
        :class="{ 'ed-card__select--on': isSelected }"
      >
        <!-- the grey ring keeps the white circle visible on light artwork -->
        <span
          class="grid size-[25px] place-items-center rounded-full border-[2.5px] border-white"
          :class="
            isSelected ? 'bg-white text-black' : 'ring-2 ring-[#c0c0c0]/85'
          "
        >
          <Check v-if="isSelected" :size="20" :stroke-width="3" />
        </span>
      </div>
    </div>
    <div class="ed-card__meta">
      <div
        class="ed-card__title"
        :class="{ 'ed-card__title--playing': isPlaying }"
      >
        {{ displayName }}
      </div>
      <div class="ed-card__sub">
        <slot name="subtitle">{{ subtitle }}</slot>
      </div>
      <span
        v-if="showPlay && !opening"
        class="ed-card__play"
        :class="{ 'ed-card__play--starting': starting }"
        @click.stop="onPlay"
      >
        <Spinner v-if="starting" class="size-5" />
        <Play
          v-else
          :size="18"
          fill="currentColor"
          :stroke-width="0"
          class="ed-card__play-icon play-icon-centered"
        />
      </span>
    </div>

    <slot name="actions" />
  </div>
</template>

<script setup lang="ts">
import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import {
  itemArtwork,
  placeholderArtwork,
  placeholderBackground,
  usesGenreIconTreatment,
} from "@/components/discover/editorialArtwork";
import NowPlayingBadge from "@/components/NowPlayingBadge.vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import { Spinner } from "@/components/ui/spinner";
import { audioSourceSubtitle } from "@/composables/useLiveSources";
import { useProviderIcon } from "@/composables/useProviderIcon";
import { useResolvingItems } from "@/composables/useResolvingItems";
import { useStartingItems } from "@/composables/useStartingItems";
import { collectionLabelKey } from "@/helpers/collection";
import {
  handleMediaItemClick,
  handleMenuBtnClick,
  handlePlayBtnClick,
} from "@/helpers/media_item_actions";
import type { ContextMenuOptions } from "@/layouts/default/ItemContextMenu.vue";
import { getPlayedState } from "@/helpers/played_state";
import {
  getArtistsString,
  getAuthorsNarratorsArray,
  getBrowseFolderName,
} from "@/helpers/utils";
import {
  getCollectionFolder,
  getListItemProviderIconDomain,
  getProviderRootDomain,
  isAudioSource,
  isExternalItem,
  isUnmatchedExternalItem,
} from "@/plugins/api/helpers";
import {
  type Album,
  type BrowseFolder,
  type ItemMapping,
  type MediaItemType,
  MediaType,
  type MediaCollection,
  type PodcastEpisode,
  SortDirection,
  SortField,
  type Track,
} from "@/plugins/api/interfaces";
import { Check, ClockFading, Play } from "@lucide/vue";
import { useMediaQuery } from "@vueuse/core";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import MediaCollectionThumb from "../MediaCollectionThumb.vue";

interface Props {
  item: MediaItemType | ItemMapping;
  showProviderOnCover?: boolean;
  isAvailable?: boolean;
  fluid?: boolean;
  isSelected?: boolean;
  showCheckboxes?: boolean;
  isPlaying?: boolean;
  disabled?: boolean;
  // circular artwork, for artist cards
  round?: boolean;
  parentItem?: MediaItemType;
  sortBy?: string;
  sortField?: SortField;
  sortDirection?: SortDirection;
  contextMenuOptions?: ContextMenuOptions;
}
const props = withDefaults(defineProps<Props>(), {
  showProviderOnCover: false,
  isAvailable: true,
  fluid: false,
  isSelected: false,
  showCheckboxes: false,
  isPlaying: false,
  disabled: false,
  round: false,
  parentItem: undefined,
  sortBy: undefined,
  sortField: undefined,
  sortDirection: undefined,
  contextMenuOptions: undefined,
});

const emit = defineEmits<{
  (e: "select", item: MediaItemType | ItemMapping, selected: boolean): void;
}>();

const { t } = useI18n();

const resolvedArt = computed(() => itemArtwork(props.item, 320));

// a proxied cover can 404 (e.g. a release the Cover Art Archive has none for),
// which leaves the item on the placeholder treatment instead of a broken image;
// the next item, or this one refreshed with another cover, gets its own attempt
const artFailed = ref(false);
watch(
  () => [props.item.uri, resolvedArt.value.image],
  () => (artFailed.value = false),
);

const art = computed(() =>
  artFailed.value ? placeholderArtwork(props.item) : resolvedArt.value,
);

// genres get the white-icon-over-banner treatment, unless the user uploaded
// a custom image, which is real cover art and renders as-is
const isGenre = computed(() => usesGenreIconTreatment(props.item));

// an item known only by an external id: not shown as unavailable, since it
// can be opened and added to the library
const notInLibrary = computed(() => isExternalItem(props.item));
// muted while none of the user's music services is known to have it
const unmatched = computed(() => isUnmatchedExternalItem(props.item));

const { isResolving } = useResolvingItems();
const { isStarting } = useStartingItems();
const opening = computed(() => isResolving(props.item.uri));
const starting = computed(() => isStarting(props.item.uri));
const isTouch = useMediaQuery("(hover: none)");

// provider entries in the browse root show the provider icon
const { iconDataUri: providerRootIcon } = useProviderIcon(() =>
  getProviderRootDomain(props.item),
);
const artImage = computed(() => art.value.image ?? providerRootIcon.value);

const getStyle = computed(() => {
  if (props.item.media_type == MediaType.COLLECTION) return {};
  // a logo needs a plain backdrop rather than the banner artwork
  if (!art.value.image && providerRootIcon.value)
    return { background: placeholderBackground };
  return { background: art.value.gradient };
});

const isPlayable = computed(() => props.item.is_playable !== false);
// an external item is looked up when played
const showPlay = computed(
  () =>
    isPlayable.value &&
    (props.isAvailable || notInLibrary.value) &&
    !props.showCheckboxes,
);

// Provider badge on the cover — always for playlists and folders (to show the source),
// otherwise only when the consumer opts in via showProviderOnCover.
const providerDomain = computed<string | undefined>(() => {
  const it = props.item;
  if (!("provider_mappings" in it)) return undefined;
  if (
    !props.showProviderOnCover &&
    it.media_type !== MediaType.PLAYLIST &&
    !getCollectionFolder(it)
  ) {
    return undefined;
  }
  return getListItemProviderIconDomain(it);
});

const playedState = computed(() => getPlayedState(props.item));
// undefined while unplayed, when the cover shows no played state
const playedStateLabel = computed(() => {
  if (playedState.value === "fully_played") return t("item_fully_played");
  return playedState.value ? t("item_in_progress") : undefined;
});

const displayName = computed(() => {
  const it = props.item;
  if (it.media_type === MediaType.FOLDER) {
    return getBrowseFolderName(it as BrowseFolder);
  }
  let name = it.name;
  if ("version" in it && it.version) name += ` - ${it.version}`;
  return name;
});

const subtitle = computed(() => {
  const it = props.item as Partial<
    Album &
      Track &
      PodcastEpisode & {
        authors?: string[];
        publisher?: string;
        owner?: string;
      }
  >;
  if (notInLibrary.value) return t("not_in_library");
  if (it.artists?.length) return getArtistsString(it.artists, 1);
  if (it.authors?.length)
    return getAuthorsNarratorsArray(it.authors).join(" / ");
  if (it.publisher) return it.publisher;
  if (it.owner) return it.owner;
  // inside its own podcast the podcast name would only repeat on every episode
  if (it.podcast?.name && props.parentItem?.media_type !== MediaType.PODCAST)
    return it.podcast.name;
  if (isAudioSource(props.item)) {
    const liveSourceSubtitle = audioSourceSubtitle(props.item);
    if (liveSourceSubtitle) return liveSourceSubtitle;
  }
  if (props.item.media_type === MediaType.COLLECTION)
    return t(collectionLabelKey(props.item));
  return t(props.item.media_type);
});

// Set while a long-press opened the context menu, so the click that fires on
// finger-lift does not also navigate. Reset on the next touchstart.
const holdFired = ref(false);

const onClick = (e: MouseEvent | KeyboardEvent) => {
  if (props.disabled) return;
  if (holdFired.value) {
    holdFired.value = false;
    return;
  }
  if (props.showCheckboxes) {
    emit("select", props.item, !props.isSelected);
    return;
  }
  const x = "clientX" in e ? e.clientX : 0;
  const y = "clientY" in e ? e.clientY : 0;
  handleMediaItemClick(props.item, x, y, props.parentItem);
};
// Long-press on touch devices: open the same context menu as right-click.
const onHold = (e: TouchEvent) => {
  if (props.disabled || props.showCheckboxes) return;
  holdFired.value = true;
  const touch = e.touches?.[0];
  handleMenuBtnClick(
    props.item,
    touch?.clientX ?? 0,
    touch?.clientY ?? 0,
    props.parentItem,
    true,
    props.sortBy,
    props.sortField,
    props.sortDirection,
    props.contextMenuOptions,
  );
};
const onPlay = (e: MouseEvent) => {
  if (props.showCheckboxes) return;
  handlePlayBtnClick(
    props.item,
    e.clientX,
    e.clientY,
    props.parentItem,
    undefined,
    props.sortBy,
    undefined,
    props.sortField,
    props.sortDirection,
  );
};
const onMenu = (e: MouseEvent) => {
  if (props.showCheckboxes) return;
  handleMenuBtnClick(
    props.item,
    e.clientX,
    e.clientY,
    props.parentItem,
    true,
    props.sortBy,
    props.sortField,
    props.sortDirection,
    props.contextMenuOptions,
  );
};
</script>

<style scoped>
.ed-card {
  --ed-card-pad: 8px;
  --ed-art-size: var(--ed-tile-art, 168px);
  position: relative;
  flex: 0 0 auto;
  width: calc(var(--ed-art-size) + 2 * var(--ed-card-pad));
  box-sizing: border-box;
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: none;
  padding: var(--ed-card-pad);
  border-radius: var(--ed-card-pad);
  color: var(--foreground);
  scroll-snap-align: start;
  transition: background 0.15s ease;
}
.ed-card--fluid {
  width: 100%;
}
.ed-card--fluid .ed-card__art {
  width: 100%;
  height: auto;
  aspect-ratio: 1 / 1;
}
.ed-card--fluid .ed-card__meta {
  width: 100%;
}
.ed-card:hover {
  background: color-mix(in srgb, var(--foreground) 8%, transparent);
}
.ed-card--unavailable {
  opacity: 0.3;
}
/* a release not found on a music service yet: muted artwork, readable title */
.ed-card--not-in-library .ed-card__art {
  opacity: 0.55;
  filter: grayscale(1);
}
.ed-card--disabled {
  pointer-events: none;
}
.ed-card__art {
  position: relative;
  container-type: inline-size;
  width: var(--ed-art-size);
  height: var(--ed-art-size);
  border-radius: var(--ed-card-pad);
  overflow: hidden;
  box-shadow:
    0 2px 8px rgba(0, 0, 0, 0.25),
    inset 0 0 0 1px rgba(255, 255, 255, 0.04);
}
.ed-card--round .ed-card__art {
  border-radius: 999px;
}
.ed-card__provider {
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 2;
}
.ed-card__played {
  position: absolute;
  right: 6px;
  bottom: 6px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.75);
  color: #fff;
}
.ed-card__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
/* Genre icons render in white over the banner background (same treatment as
   the "Browse by genre" tiles on the home screen). */
.ed-card__img--genre {
  object-fit: contain;
  padding: 18%;
  filter: brightness(0) invert(1);
}
/* Inset the logo and keep wide wordmarks whole instead of cropped. */
.ed-card__img--provider {
  object-fit: contain;
  padding: 18%;
}
.ed-card__select {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: flex-start;
  justify-content: flex-start;
  padding: 10.5px;
  z-index: 3;
  transition: background 0.15s ease;
}
.ed-card__select--on {
  background: rgba(0, 0, 0, 0.45);
}
.ed-card__play {
  position: absolute;
  bottom: 2px;
  right: 0;
  width: 38px;
  height: 38px;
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
  z-index: 4;
}
.ed-card__play-icon {
  /* guarantee a solid white triangle regardless of lucide's default fill */
  fill: currentColor;
  stroke: none;
}
.ed-card:hover .ed-card__play,
.ed-card__play--starting {
  opacity: 1;
  pointer-events: auto;
  transform: translateY(0);
}
/* a round card reveals its play button over the middle of the portrait */
.ed-card--round .ed-card__meta {
  position: static;
}
.ed-card--round .ed-card__play {
  top: calc(var(--ed-card-pad) + var(--ed-art-size) / 2);
  right: auto;
  bottom: auto;
  left: 50%;
  transform: translate(-50%, -50%) translateY(8px);
}
.ed-card--round:hover .ed-card__play,
.ed-card--round .ed-card__play--starting {
  transform: translate(-50%, -50%);
}
/* Touch devices: no hover-revealed play button — tap goes straight to the
   content and long-press opens the context menu instead. */
@media (hover: none) {
  .ed-card__play {
    display: none;
  }
}
.ma-tap:active {
  transform: scale(0.97);
}
.ed-card__meta {
  position: relative;
  width: var(--ed-art-size);
  margin-top: 10px;
}
.ed-card__title {
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ed-card__title--playing {
  color: var(--primary);
}
.ed-card__sub {
  font-size: 12px;
  color: color-mix(in srgb, var(--foreground) 60%, transparent);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
}

@media (max-width: 500px) {
  .ed-card {
    --ed-card-pad: 4px;
  }
  .ed-card__meta {
    margin-top: 4px;
  }
  .ed-card__sub {
    margin-top: 0;
  }
}
</style>
