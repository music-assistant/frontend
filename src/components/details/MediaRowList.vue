<template>
  <section class="media-rows">
    <div class="media-rows__head">
      <DetailSectionTitle
        :title="title"
        :meta="meta"
        align="baseline"
        @edit-rows="emit('edit-rows')"
      />
      <ViewAllLink v-if="viewAllTo" :to="viewAllTo" :name="title" />
    </div>

    <div class="media-rows__list">
      <template v-if="shownItems">
        <div
          v-for="item in shownItems"
          :key="item.uri"
          v-hold="(e: Event) => onItemHold(e, item)"
          class="media-rows__row group"
          :class="{ 'media-rows__row--playing': isNowPlaying(item) }"
          :aria-busy="isStarting(item.uri) || undefined"
          role="button"
          tabindex="0"
          @click.capture="swallowClickAfterItemHold"
          @click="(e: MouseEvent) => onItemClick(e, item)"
          @keydown.enter.self="(e: KeyboardEvent) => onItemClick(e, item)"
          @keydown.space.self.prevent="
            (e: KeyboardEvent) => onItemClick(e, item)
          "
          @contextmenu.prevent="(e: MouseEvent) => onItemMenu(e, item)"
          @touchstart.passive="onItemTouchStart"
        >
          <span
            class="media-rows__art relative"
            :class="{ 'media-rows__art--unavailable': !itemIsAvailable(item) }"
          >
            <MediaItemThumb :item="item" :size="40" />
            <ArtworkSpinner
              v-if="isStarting(item.uri)"
              spinner-class="size-4"
            />
            <RowPlayButton
              v-if="canPlay(item)"
              overlay
              :label="playLabel(item)"
              :disabled="isStarting(item.uri)"
              @click="(e: MouseEvent) => onPlayClick(e, item)"
            />
          </span>
          <span class="media-rows__text">
            <span class="media-rows__name">
              {{ item.name }}
              <span v-if="item.version" class="media-rows__version"
                >({{ item.version }})</span
              >
            </span>
            <span class="media-rows__subtitle">
              <span
                v-if="sourceInSubtitle"
                class="me-1 inline-flex items-center gap-1 align-bottom min-[769px]:hidden"
              >
                <ProviderIcon
                  :domain="getProviderIconDomain(item)"
                  :size="12"
                />
                {{ sourceName(item) }}
              </span>
              <span :class="{ [SOURCE_SEPARATOR_CLASS]: sourceInSubtitle }">
                <slot name="subtitle" :item="item">{{ subtitle(item) }}</slot>
              </span>
            </span>
          </span>
          <ExplicitBadge v-if="isExplicit(item)" class="media-rows__explicit" />
          <span
            v-if="showSource || $slots.tag"
            class="media-rows__tag"
            :class="{ 'max-[769px]:hidden': sourceInSubtitle }"
          >
            <slot name="tag" :item="item">
              <ProviderIcon :domain="getProviderIconDomain(item)" :size="12" />
              {{ sourceName(item) }}
            </slot>
          </span>
          <span v-if="itemDuration(item)" class="media-rows__duration">{{
            formatDuration(itemDuration(item)!)
          }}</span>
          <FavoriteMenu
            v-if="showFavorite && canHoldFavorite(item)"
            :item="item"
            variant="ghost"
            size="icon-sm"
            icon-class="size-4.5"
            class="size-7 rounded-full text-muted-foreground data-[active=true]:text-primary"
          />
          <RowPlayButton
            v-if="canPlay(item)"
            :item="item"
            :label="playLabel(item)"
            :disabled="isStarting(item.uri)"
            @click="(e: MouseEvent) => onPlayClick(e, item)"
          />
          <button
            type="button"
            class="media-rows__button"
            :aria-label="`${$t('more_options')}: ${item.name}`"
            @click.stop="(e: MouseEvent) => onItemMenu(e, item)"
          >
            <EllipsisVertical :size="16" />
          </button>
        </div>
      </template>
      <template v-else>
        <div
          v-for="index in skeletonCount"
          :key="index"
          class="media-rows__row"
          aria-hidden="true"
        >
          <Skeleton class="media-rows__art" />
          <Skeleton class="media-rows__skeleton-text" />
        </div>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import DetailSectionTitle from "@/components/details/DetailSectionTitle.vue";
import ExplicitBadge from "@/components/details/ExplicitBadge.vue";
import FavoriteMenu from "@/components/FavoriteMenu.vue";
import MediaItemThumb from "@/components/MediaItemThumb.vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import RowPlayButton from "@/components/RowPlayButton.vue";
import { Skeleton } from "@/components/ui/skeleton";
import ViewAllLink from "@/components/ViewAllLink.vue";
import {
  getEventPosition,
  useHoldToOpenMenu,
} from "@/composables/useHoldToOpenMenu";
import { useStartingItems } from "@/composables/useStartingItems";
import { canHoldFavorite } from "@/helpers/favorites";
import {
  handleMediaItemClick,
  handleMenuBtnClick,
  handlePlayBtnClick,
} from "@/helpers/media_item_actions";
import { parseBool } from "@/helpers/parse";
import { formatDuration, getArtistsString } from "@/helpers/utils";
import { api } from "@/plugins/api";
import { getProviderIconDomain, itemIsAvailable } from "@/plugins/api/helpers";
import {
  AlbumType,
  PlaybackState,
  type ItemMapping,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { EllipsisVertical } from "@lucide/vue";
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

type RowItem = MediaItemType | ItemMapping;

export interface Props {
  title: string;
  // the line beside the title, e.g. "3" or "2 releases"
  meta?: string;
  // undefined while the row is still loading
  items?: RowItem[];
  // rows shown inline; the rest sit behind "View all"
  limit?: number;
  viewAllTo?: RouteLocationRaw;
  parentItem?: MediaItemType;
  // a heart button per row, for the items that can be favorites
  showFavorite?: boolean;
  // where each item comes from, as a pill after its text (in the subtitle on a phone)
  showSource?: boolean;
  skeletonCount?: number;
}
const props = withDefaults(defineProps<Props>(), {
  meta: undefined,
  items: undefined,
  limit: undefined,
  viewAllTo: undefined,
  parentItem: undefined,
  showFavorite: false,
  showSource: false,
  skeletonCount: 3,
});

const slots = defineSlots<{
  // the second line of a row; defaults to the artists, else the release info
  subtitle?: (props: { item: RowItem }) => unknown;
  // the pill after the text, in place of the source `showSource` renders
  tag?: (props: { item: RowItem }) => unknown;
}>();

const emit = defineEmits<{
  (e: "edit-rows"): void;
}>();

// the dot between the source and the subtitle text, left out when there is no text
const SOURCE_SEPARATOR_CLASS =
  "max-[769px]:before:content-['·_'] max-[769px]:empty:hidden";

const sourceInSubtitle = computed(() => props.showSource && !slots.tag);

const shownItems = computed(() =>
  props.limit ? props.items?.slice(0, props.limit) : props.items,
);

/** The name of the source an item comes from, the library included. */
function sourceName(item: RowItem): string {
  const domain = getProviderIconDomain(item);
  if (domain === "library") return $t("library");
  return (
    api.getProvider(item.provider)?.name ??
    api.getProviderManifest(domain)?.name ??
    item.provider
  );
}

const {
  onHold: onItemHold,
  onTouchStart: onItemTouchStart,
  swallowClickAfterHold: swallowClickAfterItemHold,
} = useHoldToOpenMenu<[RowItem]>((evt, item) => onItemMenu(evt, item));

const { isStarting } = useStartingItems();

// an item that is not available has nothing to play, whatever its flag says
const canPlay = (item: RowItem) => item.is_playable && itemIsAvailable(item);

const playLabel = (item: RowItem) => `${$t("play")} ${item.name}`;

const onPlayClick = function (event: MouseEvent, item: RowItem) {
  handlePlayBtnClick(item, event.clientX, event.clientY, props.parentItem);
};

const isNowPlaying = function (item: RowItem): boolean {
  if (store.activePlayer?.playback_state != PlaybackState.PLAYING) return false;
  const current = store.curQueueItem?.media_item;
  return (
    !!current &&
    current.media_type === item.media_type &&
    current.item_id === item.item_id
  );
};

const subtitle = function (item: RowItem): string {
  if ("artists" in item && item.artists.length) {
    return getArtistsString(item.artists);
  }
  const parts: string[] = [];
  if ("album_type" in item && item.album_type !== AlbumType.UNKNOWN) {
    parts.push($t(`album_type.${item.album_type}`));
  }
  if ("year" in item && item.year) parts.push(String(item.year));
  return parts.join(" · ");
};

const isExplicit = function (item: RowItem): boolean {
  return (
    "metadata" in item &&
    !!item.metadata &&
    parseBool(item.metadata.explicit || false)
  );
};

const onItemClick = function (
  event: MouseEvent | KeyboardEvent,
  item: RowItem,
) {
  const x = "clientX" in event ? event.clientX : 0;
  const y = "clientY" in event ? event.clientY : 0;
  handleMediaItemClick(item, x, y, props.parentItem);
};

const onItemMenu = function (event: Event, item: RowItem) {
  const { x, y } = getEventPosition(event);
  handleMenuBtnClick(item, x, y, props.parentItem, true);
};

/** The item's duration in seconds, for the media types that carry one. */
function itemDuration(item: RowItem): number | undefined {
  return "duration" in item && item.duration ? item.duration : undefined;
}
</script>

<style scoped>
.media-rows {
  padding: 26px 28px 0;
}
.media-rows__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

/* the rows' hover area extends past the text, so they line up with the title */
.media-rows__list {
  margin: 0 -8px;
}
.media-rows__row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  padding: 0 8px;
  border-radius: 8px;
  cursor: pointer;
  min-width: 0;
}
/* the divider spans the text, not the hover area that reaches past it */
.media-rows__row + .media-rows__row::before {
  content: "";
  position: absolute;
  top: 0;
  inset-inline: 8px;
  height: 1px;
  background: color-mix(in srgb, var(--foreground) 8%, transparent);
}
.media-rows__row:hover {
  background: color-mix(in srgb, var(--foreground) 5%, transparent);
}
.media-rows__art {
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: 6px;
  overflow: hidden;
}
.media-rows__art--unavailable {
  opacity: 0.5;
}
.media-rows__text {
  display: block;
  flex: 1;
  min-width: 0;
}
.media-rows__name {
  display: block;
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.media-rows__row--playing .media-rows__name {
  color: var(--primary);
}
.media-rows__version {
  color: color-mix(in srgb, var(--foreground) 60%, transparent);
}
.media-rows__subtitle {
  display: block;
  font-size: 13px;
  color: color-mix(in srgb, var(--foreground) 60%, transparent);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.media-rows__explicit {
  flex: none;
}
.media-rows__tag {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--foreground) 12%, transparent);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.media-rows__duration {
  width: 44px;
  flex: none;
  text-align: right;
  font-size: 13px;
  color: color-mix(in srgb, var(--foreground) 60%, transparent);
  font-variant-numeric: tabular-nums;
}
.media-rows__button {
  width: 28px;
  height: 28px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 999px;
  background: none;
  color: color-mix(in srgb, var(--foreground) 60%, transparent);
  cursor: pointer;
}
.media-rows__button:hover {
  background: color-mix(in srgb, var(--foreground) 8%, transparent);
}
.media-rows__skeleton-text {
  height: 16px;
  flex: 1;
}

@media (max-width: 768px) {
  .media-rows {
    padding: 20px 16px 0;
  }
  .media-rows__list {
    margin: 0;
  }
  .media-rows__row {
    padding: 0;
    border-radius: 0;
  }
  .media-rows__row + .media-rows__row::before {
    inset-inline: 0;
  }
  .media-rows__row:hover {
    background: none;
  }
  .media-rows__name {
    font-size: 14px;
  }
  .media-rows__subtitle {
    font-size: 12px;
  }
  /* the tag, name and duration do not all fit a 390px row */
  .media-rows__row:has(.media-rows__tag:not(.max-\[769px\]\:hidden))
    .media-rows__duration {
    display: none;
  }
}
</style>
