<!-- eslint-disable vue/no-template-shadow -->
<template>
  <Item
    v-hold="onHold"
    tabindex="0"
    class="list-item-main min-h-10 cursor-pointer flex-nowrap gap-0 rounded border-0 p-[7px] pe-0 hover:bg-foreground/[0.04]"
    :aria-busy="busy || undefined"
    :class="{
      unavailable: !isAvailable && !notInLibrary,
      'not-in-library': unmatched,
      'album-track-row': albumTrackView,
      'bg-primary/10 hover:bg-primary/15': isMenuItem,
    }"
    @touchstart.passive="onTouchStart"
    @click.capture="swallowClickAfterHold"
    @click.stop="onClick"
    @keydown.enter.self.prevent="onRowKeydown"
    @keydown.space.self.prevent="onRowKeydown"
    @contextmenu.stop.prevent="onMenu"
  >
    <!-- the checkbox takes the artwork's place, so the title keeps its two lines -->
    <div
      v-if="showCheckboxes"
      class="me-2.5 flex w-[50px] shrink-0 items-center justify-center"
    >
      <Checkbox
        :model-value="isSelected"
        :aria-labelledby="titleId"
        @click.stop
        @update:model-value="
          (x: boolean | 'indeterminate') => {
            if (x != 'indeterminate') emit('select', item, x);
          }
        "
      />
    </div>
    <div v-else class="listitem-prepend">
      <!-- ===== TOUCH (phone/tablet): number / art stay on the left; play moves to the right (see #append) ===== -->
      <template v-if="isTouch">
        <div
          v-if="albumTrackView && startingWithoutButton"
          class="track-number"
        >
          <Spinner class="size-5" />
        </div>
        <div
          v-else-if="
            albumTrackView &&
            showTrackNumber &&
            'track_number' in item &&
            item.track_number
          "
          class="track-number"
        >
          {{ item.track_number }}
        </div>
        <div
          v-else-if="!albumTrackView"
          class="media-thumb listitem-media-thumb"
        >
          <div
            v-if="item.media_type == MediaType.COLLECTION && item != undefined"
          >
            <MediaCollectionThumb
              size="50"
              :item="item as MediaCollection<MediaItemType>"
            />
          </div>
          <div v-else>
            <MediaItemThumb
              size="50"
              :item="isAvailable || notInLibrary ? item : undefined"
              alt=""
            />
          </div>
          <ArtworkSpinner
            v-if="opening || startingWithoutButton"
            class="rounded"
            spinner-class="size-5"
          />
        </div>
      </template>
      <!-- ===== DESKTOP (hover-capable): blue play reveals on hover ===== -->
      <!-- the click lives on the (always hit-testable) slot, not on the
             hover-revealed disc: gating clicks on :hover-driven pointer-events
             drops them whenever the browser invalidates the hover chain (e.g.
             a row re-render under a stationary mouse), sending the click to
             the row instead -->
      <template v-else>
        <!-- album view: track number that swaps to the blue play on hover -->
        <div
          v-if="albumTrackView"
          class="track-number-play"
          :class="{ 'is-playable': showPlay, 'is-starting': starting }"
          @click="onPlayAreaClick"
        >
          <div
            v-if="
              showTrackNumber && 'track_number' in item && item.track_number
            "
            class="track-number"
          >
            {{ item.track_number }}
          </div>
          <span v-if="showPlay" class="listitem-play-blue">
            <Spinner v-if="starting" class="size-5" />
            <Play
              v-else
              :size="16"
              fill="currentColor"
              :stroke-width="0"
              class="play-icon-centered"
            />
          </span>
        </div>
        <!-- other rows: blue play overlays the art on hover -->
        <div v-else class="listitem-thumb-area">
          <!-- clips the hover blur to the artwork -->
          <div
            class="media-thumb listitem-media-thumb overflow-hidden rounded"
            :class="{ 'is-playable': showPlay, 'is-starting': starting }"
            @click="onPlayAreaClick"
          >
            <div
              v-if="
                item.media_type == MediaType.COLLECTION && item != undefined
              "
            >
              <MediaCollectionThumb
                size="50"
                :item="item as MediaCollection<MediaItemType>"
              />
            </div>
            <div v-else>
              <MediaItemThumb
                size="50"
                :item="isAvailable || notInLibrary ? item : undefined"
                alt=""
              />
            </div>
            <ArtworkSpinner
              v-if="opening"
              class="rounded"
              spinner-class="size-5"
            />
            <span v-if="showPlay && !opening" class="listitem-play-blue">
              <Spinner v-if="starting" class="size-5" />
              <Play
                v-else
                :size="16"
                fill="currentColor"
                :stroke-width="0"
                class="play-icon-centered"
              />
            </span>
          </div>
        </div>
      </template>
    </div>

    <!-- title -->
    <ItemContent class="min-w-0 gap-0 ps-1 pe-2.5">
      <!-- also names the selection checkbox -->
      <ItemTitle :id="titleId" class="block w-full truncate leading-5">
        <ListviewItemTitle
          :display-name="displayName"
          :item="item"
          :parent-item="parentItem"
          :is-playing="isPlaying"
        />
      </ItemTitle>

      <!-- subtitle -->
      <div class="subtitle text-muted-foreground text-sm leading-5">
        <!-- album track view: only show collaborating artist(s), if any -->
        <template v-if="albumTrackView">
          <div v-if="collabArtists" class="ma-line-clamp-1">
            {{ $t("with_artists", { artists: collabArtists }) }}
          </div>
        </template>
        <!-- track: artists(s) + album (check for provider_mappings to filter out ItemMapping) -->
        <div
          v-else-if="
            item.media_type == MediaType.TRACK && 'provider_mappings' in item
          "
          class="ma-line-clamp-1"
        >
          <span v-if="'artists' in item">
            {{ getArtistsString(item.artists, 2) }}
          </span>
          <span v-if="showAlbum && 'album' in item && item.album">
            • {{ item.album.name
            }}<span v-if="'year' in item.album && item.album.year">
              • {{ item.album.year }}</span
            >
          </span>
          <span
            v-if="showDiscNumber && 'disc_number' in item && item.disc_number"
          >
            <Disc class="ms-[5px] inline-block size-4 align-text-bottom" />
            {{ item.disc_number }}
          </span>
        </div>

        <!-- album: albumtype + artists + year, or that it is not in the library -->
        <div
          v-else-if="item.media_type == MediaType.ALBUM"
          class="ma-line-clamp-1"
        >
          {{ albumSubtitle }}
        </div>
        <!-- track fallback: artist present -->
        <div v-else-if="'artists' in item && item.artists">
          {{ getArtistsString(item.artists) }}
        </div>
        <!-- playlist owner -->
        <div v-else-if="'owner' in item && item.owner">
          {{ item.owner }}
        </div>
        <!-- audiobook author(s) -->
        <div v-else-if="'authors' in item && item.authors">
          {{ getAuthorsNarratorsArray(item.authors).join(" / ") }}
        </div>
        <!-- audiobook publisher -->
        <div v-else-if="'publisher' in item && item.publisher">
          {{ item.publisher }}
        </div>
        <!-- podcast episode: the publisher's season and episode number -->
        <div v-else-if="episodeNumber" :title="episodeNumber.label">
          <span aria-hidden="true">{{ episodeNumber.short }}</span>
          <span class="sr-only">{{ episodeNumber.label }}</span>
        </div>
        <div v-else-if="item.media_type == MediaType.COLLECTION">
          {{ $t(collectionLabelKey(item)) }}
        </div>
        <!-- live source: the player it belongs to, or its provider -->
        <div v-else-if="liveSourceSubtitle" class="ma-line-clamp-1">
          {{ liveSourceSubtitle }}
        </div>
        <!-- description -->
        <div
          v-else-if="
            'metadata' in item &&
            item.metadata?.description &&
            [MediaType.RADIO, MediaType.PLAYLIST].includes(item.media_type)
          "
        >
          {{ truncateString(item.metadata.description, 150) }}
        </div>
        <!-- media type label -->
        <div v-else-if="!('provider_mappings' in item)">
          {{ $t(item.media_type) }}
        </div>
      </div>
    </ItemContent>

    <!-- actions -->
    <ItemActions class="shrink-0 gap-0">
      <!-- Now Playing Badge -->
      <NowPlayingBadge
        v-if="isPlaying"
        :show-badge="getBreakpointValue('bp7')"
      />
      <DolbyAtmosLogo
        v-if="hasDolbyAtmos(item) && getBreakpointValue('bp3')"
        :compact="!getBreakpointValue('bp7')"
        class="mx-2"
      />
      <!-- hi res icon -->
      <Tooltip v-if="HiResDetails && getBreakpointValue('bp3')">
        <TooltipTrigger as-child>
          <img
            :src="iconHiRes"
            width="30"
            alt=""
            :class="isDark ? 'hiresicondark' : 'hiresicon'"
          />
        </TooltipTrigger>
        <TooltipContent side="bottom">{{ HiResDetails }}</TooltipContent>
      </Tooltip>

      <!-- track duration -->
      <span
        v-if="
          showDuration &&
          'duration' in item &&
          item.duration &&
          getBreakpointValue('bp2')
        "
        class="track-duration"
      >
        {{ formatDuration(item.duration) }}
      </span>

      <!-- provider icon: tells folders of the same name apart, also on a phone -->
      <provider-icon
        v-if="
          showProvider && (getBreakpointValue('bp2') || isPlaylistFolder(item))
        "
        :domain="getListItemProviderIconDomain(item)"
        :size="24"
        class="mx-[10px]"
      />

      <!-- fully played or in progress icon -->
      <!-- only used for podcast-episodes, audiobooks and series; the slot
      stays when unplayed so the durations line up across rows -->
      <span
        v-if="
          'fully_played' in item ||
          (item.media_type == MediaType.COLLECTION && !isPlaylistFolder(item))
        "
        class="listitem-played-state"
        :role="playedStateLabel ? 'img' : undefined"
        :title="playedStateLabel"
        :aria-label="playedStateLabel"
      >
        <Check v-if="playedState === 'fully_played'" />
        <ClockFading v-else-if="playedState === 'in_progress'" />
      </span>

      <!-- favorite (heart) icon -->
      <div
        v-if="
          getBreakpointValue('bp3') &&
          showFavorite &&
          canEditLibrary &&
          (item.media_type == MediaType.COLLECTION || canHoldFavorite(item))
        "
        class="favorite-button-wrapper flex min-w-6 items-center"
      >
        <!-- a collection leaves it empty, to line up with the rows around it -->
        <FavouriteButton v-if="canHoldFavorite(item)" :item="item" />
      </div>

      <!-- touch devices: play button on the right, just left of the ⋮ menu, so
           tapping the album art never triggers (possibly remote) playback -->
      <Button
        v-if="showTouchPlay"
        variant="ghost"
        size="icon-lg"
        class="listitem-mobile-play rounded-full"
        :class="{ 'opacity-50': opening }"
        :aria-label="playButtonLabel"
        :aria-disabled="busy || undefined"
        @click.stop="onPlayClick"
      >
        <span class="listitem-play-blue-mobile">
          <Spinner v-if="starting" class="size-3.5" />
          <Play
            v-else
            :size="11"
            fill="currentColor"
            :stroke-width="0"
            class="play-icon-centered size-[11px]"
          />
        </span>
      </Button>
      <Button
        v-if="showMenu"
        variant="ghost-icon"
        class="relative size-12 rounded-full opacity-60 hover:opacity-100"
        :aria-label="menuButtonLabel"
        @click.stop="onMenu"
      >
        <EllipsisVertical class="size-6" />
      </Button>
    </ItemActions>
  </Item>
</template>

<script setup lang="ts">
import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import DolbyAtmosLogo from "@/components/DolbyAtmosLogo.vue";
import FavouriteButton from "@/components/FavoriteButton.vue";
import NowPlayingBadge from "@/components/NowPlayingBadge.vue";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemTitle,
} from "@/components/ui/item";
import { podcastEpisodeNumber } from "@/components/podcast/podcastEpisodeData";
import { clickPlaysItem } from "@/composables/clickActions";
import {
  getEventPosition,
  useHoldToOpenMenu,
} from "@/composables/useHoldToOpenMenu";
import { audioSourceSubtitle } from "@/composables/useLiveSources";
import { useResolvingItems } from "@/composables/useResolvingItems";
import { useStartingItems } from "@/composables/useStartingItems";
import { isDark } from "@/composables/useThemePreference";
import { hasDolbyAtmos } from "@/helpers/dolby_atmos";
import { canHoldFavorite } from "@/helpers/favorites";
import {
  handleMediaItemClick,
  handleMenuBtnClick,
  handlePlayBtnClick,
} from "@/helpers/media_item_actions";
import { getPlayedState } from "@/helpers/played_state";
import {
  formatDuration,
  getArtistsString,
  getAuthorsNarratorsArray,
  truncateString,
} from "@/helpers/utils";
import {
  getListItemProviderIconDomain,
  isAudioSource,
  isExternalItem,
  isUnmatchedExternalItem,
} from "@/plugins/api/helpers";
import {
  AlbumType,
  ContentType,
  MediaType,
  Scope,
  type MediaCollection,
  type MediaItemType,
  type PodcastEpisode,
  SortDirection,
  SortField,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { getBreakpointValue } from "@/plugins/breakpoint";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { useMediaQuery } from "@vueuse/core";
import { Check, ClockFading, Disc, EllipsisVertical, Play } from "@lucide/vue";
import { computed, useId } from "vue";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import MediaItemThumb from "./MediaItemThumb.vue";
import ProviderIcon from "./ProviderIcon.vue";
import { iconHiRes } from "./QualityDetailsBtn.vue";

import { Checkbox } from "@/components/ui/checkbox";
import { Spinner } from "@/components/ui/spinner";
import ListviewItemTitle from "./ListviewItemTitle.vue";
import { collectionLabelKey, isPlaylistFolder } from "@/helpers/collection";
import MediaCollectionThumb from "./MediaCollectionThumb.vue";

// properties
export interface Props {
  item: MediaItemType;
  albumTrackView?: boolean;
  showTrackNumber?: boolean;
  showDiscNumber?: boolean;
  showProvider?: boolean;
  showAlbum?: boolean;
  showMenu?: boolean;
  showFavorite?: boolean;
  showDuration?: boolean;
  isSelected: boolean;
  isDisabled?: boolean;
  isAvailable?: boolean;
  isPlaying?: boolean;
  showCheckboxes?: boolean;
  showDetails?: boolean;
  parentItem?: MediaItemType;
  sortBy?: string;
  sortField?: SortField;
  sortDirection?: SortDirection;
}

// touch devices (phones + tablets like iPad) can't hover, so they get an
// explicit play button; only hover-capable desktops use the hover-reveal play.
const isTouch = useMediaQuery("(hover: none)");

const displayName = computed(() => compProps.item.name);
const playButtonLabel = computed(() => `${$t("play")} ${displayName.value}`);
const titleId = useId();
const menuButtonLabel = computed(
  () => `${$t("more_options")}: ${displayName.value}`,
);

const compProps = withDefaults(defineProps<Props>(), {
  albumTrackView: false,
  showTrackNumber: true,
  showDiscNumber: true,
  showProvider: true,
  showAlbum: true,
  showMenu: true,
  showFavorite: false,
  showDuration: true,
  showCheckboxes: false,
  isDisabled: false,
  isAvailable: true,
  parentItem: undefined,
  sortBy: undefined,
  sortField: undefined,
  sortDirection: undefined,
});

// computed properties
// an item known only by an external id: not shown as unavailable, since it
// can be opened and added to the library
const notInLibrary = computed(() => isExternalItem(compProps.item));
// muted while none of the user's music services is known to have it
const unmatched = computed(() => isUnmatchedExternalItem(compProps.item));
// the item of the open item menu, or the one used last, keeps the user's place
const isMenuItem = computed(
  () => store.contextMenuItemUri === compProps.item.uri,
);

const { isResolving } = useResolvingItems();
const { isStarting } = useStartingItems();
const opening = computed(() => isResolving(compProps.item.uri));
const starting = computed(() => isStarting(compProps.item.uri));
const busy = computed(() => opening.value || starting.value);

const episodeNumber = computed(() =>
  compProps.item.media_type === MediaType.PODCAST_EPISODE
    ? podcastEpisodeNumber(compProps.item as PodcastEpisode)
    : undefined,
);

const liveSourceSubtitle = computed(() =>
  isAudioSource(compProps.item)
    ? audioSourceSubtitle(compProps.item)
    : undefined,
);

// a row that is not available has nothing to play, whatever its flag says;
// an external item is looked up when played
const showPlay = computed(
  () =>
    compProps.item.is_playable && (compProps.isAvailable || notInLibrary.value),
);

// tapping the row already plays it when its click-action is "play"
const showTouchPlay = computed(
  () =>
    isTouch.value &&
    showPlay.value &&
    !compProps.showCheckboxes &&
    !clickPlaysItem(compProps.item),
);
// a row that plays when tapped has no play button to show progress on
const startingWithoutButton = computed(
  () => starting.value && !showTouchPlay.value,
);

// favouring an item changes the library
const canEditLibrary = computed(() =>
  authManager.hasScope(Scope.LIBRARY_WRITE),
);
// an album can also be a slim mapping (e.g. a track's album) without type or artists
const albumSubtitle = computed(() => {
  const item = compProps.item;
  const parts: string[] = [];
  if (notInLibrary.value) {
    parts.push($t("not_in_library"));
  } else {
    const albumType = "album_type" in item ? item.album_type : undefined;
    if (albumType && albumType !== AlbumType.UNKNOWN) {
      parts.push($t(`album_type.${albumType}`));
    }
    if ("artists" in item && item.artists.length) {
      parts.push(getArtistsString(item.artists));
    }
  }
  if ("year" in item && item.year) parts.push(String(item.year));
  return parts.join(" • ");
});
const collabArtists = computed(() => {
  if (!("artists" in compProps.item) || !compProps.item.artists) return "";
  const albumArtists =
    compProps.parentItem && "artists" in compProps.parentItem
      ? compProps.parentItem.artists
      : [];
  const albumNames = new Set(albumArtists.map((a) => a.name.toLowerCase()));
  const collab = compProps.item.artists.filter(
    (a) => !albumNames.has(a.name.toLowerCase()),
  );
  return collab.map((a) => a.name).join(" | ");
});
const playedState = computed(() => getPlayedState(compProps.item));
// undefined while unplayed, when the played state shows nothing
const playedStateLabel = computed(() => {
  if (playedState.value === "fully_played") return $t("item_fully_played");
  return playedState.value ? $t("item_in_progress") : undefined;
});

const HiResDetails = computed(() => {
  if (!("provider_mappings" in compProps.item)) return "";
  for (const prov of compProps.item.provider_mappings) {
    if (prov.audio_format.content_type == undefined) continue;
    if (
      ![
        ContentType.DSF,
        ContentType.FLAC,
        ContentType.AIFF,
        ContentType.WAV,
      ].includes(prov.audio_format.content_type)
    )
      continue;
    if (
      prov.audio_format.sample_rate > 48000 ||
      prov.audio_format.bit_depth > 16
    ) {
      return `${prov.audio_format.sample_rate / 1000}kHz ${
        prov.audio_format.bit_depth
      } bits`;
    }
  }
  return "";
});

// emits
const emit = defineEmits<{
  (e: "select", item: MediaItemType, selected: boolean): void;
}>();

const onMenu = function (evt: Event) {
  const { x, y } = getEventPosition(evt);
  handleMenuBtnClick(
    compProps.item,
    x,
    y,
    compProps.parentItem,
    true,
    compProps.sortBy,
    compProps.sortField,
    compProps.sortDirection,
  );
};

const { onHold, onTouchStart, swallowClickAfterHold } =
  useHoldToOpenMenu(onMenu);

const onRowKeydown = (evt: KeyboardEvent) => {
  (evt.currentTarget as HTMLElement).click();
};

const onClick = function (evt: Event) {
  if (evt.defaultPrevented) return;
  if (compProps.showCheckboxes) {
    emit("select", compProps.item, !compProps.isSelected);
    return;
  }
  const mouseEvt = evt as MouseEvent;
  handleMediaItemClick(
    compProps.item,
    mouseEvt.clientX,
    mouseEvt.clientY,
    compProps.parentItem,
    compProps.sortBy,
    compProps.sortField,
    compProps.sortDirection,
  );
};

// non-playable rows fall through to the row click (navigation)
const onPlayAreaClick = function (evt: PointerEvent) {
  if (!showPlay.value) return;
  evt.stopPropagation();
  onPlayClick(evt);
};

const onPlayClick = function (evt: PointerEvent) {
  if (busy.value) return;
  handlePlayBtnClick(
    compProps.item,
    evt.clientX,
    evt.clientY,
    compProps.parentItem,
    undefined,
    compProps.sortBy,
    undefined,
    compProps.sortField,
    compProps.sortDirection,
  );
};
</script>

<style scoped>
.unavailable {
  opacity: 0.3;
}

/* a release not found on a music service yet: muted artwork, readable text */
.not-in-library .listitem-media-thumb :deep(.media-item-thumb) {
  opacity: 0.55;
  filter: grayscale(1);
}

.listitem-prepend {
  display: flex;
  align-items: center;
}

.track-number {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  /* spacing after the number so the title isn't cramped on mobile;
     desktop resets this to 0 via .track-number-play > .track-number */
  margin-right: 16px;
  font-size: 0.875rem;
  opacity: 0.7;
  font-variant-numeric: tabular-nums;
  transition: opacity 0.18s ease;
}

/* album view: track number and play button share one slot */
.track-number-play {
  display: flex;
  align-items: center;
}

/* other rows: album art with the outline play to its right on touch */
.listitem-thumb-area {
  display: flex;
  align-items: center;
}

.listitem-media-thumb {
  position: relative;
}

.listitem-media-thumb :deep(.media-item-thumb) {
  transition: filter 0.15s ease;
}

/* discover-style blue play button: desktop hover only */
.listitem-play-blue {
  display: none;
}

/* mobile: tighten the gap between the play button and the ⋮ menu */
.listitem-mobile-play {
  margin-right: -10px;
}

/* mobile: small blue play disc on the right, sized to match the old icon */
.listitem-play-blue-mobile {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: var(--primary);
  color: #fff;
}

@media (hover: hover) {
  /* the disc is purely visual; its parent slot handles the click */
  .listitem-play-blue {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 999px;
    background: var(--primary);
    color: #fff;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.18s ease;
  }

  .track-number-play.is-playable,
  .listitem-media-thumb.is-playable {
    cursor: pointer;
  }

  /* album view: overlay the number and the blue play in one centered cell.
     The extra right margin (more breathing room for the title) is desktop-only
     and exclusive to this view, where the prepend is just the narrow slot. */
  .track-number-play {
    display: grid;
    place-items: center;
    margin-right: 12px;
  }

  .track-number-play > .track-number,
  .track-number-play > .listitem-play-blue {
    grid-area: 1 / 1;
  }

  .track-number-play > .track-number {
    margin-right: 0;
  }

  .list-item-main:hover .track-number-play.is-playable > .track-number,
  .track-number-play.is-playable.is-starting > .track-number {
    opacity: 0;
  }

  /* other rows: blue play overlays the dimmed album art on row hover */
  .listitem-media-thumb .listitem-play-blue {
    position: absolute;
    inset: 0;
    margin: auto;
    z-index: 1;
  }

  .list-item-main:hover
    .listitem-media-thumb.is-playable
    :deep(.media-item-thumb) {
    filter: blur(4px) brightness(0.35);
  }

  .list-item-main:hover .listitem-play-blue,
  .is-starting > .listitem-play-blue {
    opacity: 1;
  }
}

.album-track-row :deep([data-slot="item-content"]) {
  margin-bottom: 1px;
}

.favorite-button-wrapper {
  margin-inline: 10px;
}

.listitem-played-state {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
}
.track-duration {
  font-size: 0.875rem;
  opacity: 0.7;
  /* 16px + the now-playing bars' 6px margin = 22px, matching the gap on the
     duration's right (12px here + the provider icon's 10px) so it sits evenly */
  margin-left: 16px;
  margin-right: 12px;
  white-space: nowrap;
}

.dimmed {
  opacity: 0.3;
}

.hidden {
  opacity: 0;
}

.hiresicon {
  margin-top: 5px;
  margin-right: 15px;
  margin-left: 15px;
  filter: invert(100%);
}

.hiresicondark {
  margin-top: 5px;
  margin-right: 15px;
  margin-left: 15px;
}
</style>
