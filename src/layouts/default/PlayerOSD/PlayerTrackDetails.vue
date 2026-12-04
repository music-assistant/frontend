<template>
  <!-- now playing media -->
  <v-list-item
    class="player-track-details"
    :class="{ 'player-track-details--compact': props.compact }"
    style="height: auto; margin: 0px; padding: 0px"
    lines="two"
  >
    <template #prepend>
      <div
        class="media-thumb player-media-thumb"
        :style="`cursor: pointer; height: ${outerThumbSizePx}px; width: ${outerThumbSizePx}px;`"
        @click.stop="openPlayer"
      >
        <!-- player.current_media has content loaded (will work for all sources)  -->
        <div
          v-if="store.activePlayer?.powered != false && artworkUrl"
          class="w-full h-full"
        >
          <v-img
            class="media-thumb"
            style="border-radius: 4px"
            :src="artworkUrl"
            :alt="$t('tooltip.artwork')"
            @error="markArtworkFailed"
          />
        </div>
        <!-- fallback: display player icon -->
        <div
          v-else
          class="icon-thumb"
          :style="`height: ${fallbackThumbSizePx}px; width: ${fallbackThumbSizePx}px;`"
        >
          <PlayerIcon
            :icon="store.activePlayer?.icon"
            :grouped="
              isSpeakerPlayer(store.activePlayer) &&
              !!store.activePlayer?.group_members.length
            "
            :size="props.compact ? 22 : 32"
          />
        </div>
      </div>
    </template>

    <!-- title -->
    <template #title>
      <div
        :style="{
          cursor: 'pointer',
          color: primaryColor,
        }"
        class="d-flex align-center"
        @click.stop="openPlayer"
      >
        <!-- no player selected message -->
        <div v-if="!store.activePlayer">
          {{ $t("no_player") }}
        </div>
        <!-- player powered off: show the name so it's clear which player is off -->
        <div
          v-else-if="store.activePlayer.powered == false"
          class="ma-line-clamp-1"
        >
          {{ getPlayerDisplayName(store.activePlayer) }}
        </div>
        <!-- track title -->
        <div
          v-else-if="store.activePlayer.current_media?.title"
          class="ma-line-clamp-1"
          style="min-width: 0"
          @click.stop="onTitleClick"
        >
          <MarqueeText :sync="marqueeSync">
            {{
              currentChapter?.chapter.name ??
              store.activePlayer.current_media.title
            }}
          </MarqueeText>
        </div>
        <!-- queue ended message: the queue is still there, it just finished -->
        <div v-else-if="queueEnded" class="ma-line-clamp-1">
          {{ $t("queue_ended") }}
        </div>
        <!-- queue empty message -->
        <div
          v-else-if="
            store.activePlayerQueue && store.activePlayerQueue.items == 0
          "
          class="ma-line-clamp-1"
        >
          {{ $t("queue_empty") }}
        </div>
        <!-- fallback: player name, so the title never renders blank -->
        <div v-else class="ma-line-clamp-1">
          {{ getPlayerDisplayName(store.activePlayer) }}
        </div>
      </div>
    </template>
    <!-- append chip(s): quality -->
    <template #append>
      <!-- format -->
      <div
        v-if="
          hasActiveAudioPath &&
          !getBreakpointValue({ breakpoint: 'phone' }) &&
          showQualityDetailsBtn
        "
        class="pl-4"
      >
        <QualityDetailsBtn />
      </div>
    </template>
    <!-- subtitle: off state or artist(s) + album, led by the active source -->
    <template #subtitle>
      <div class="player-track-subtitle" :style="{ color: primaryColor }">
        <div class="player-track-subtitle-line">
          <!-- the external source; the compact bar only has room for its icon -->
          <NowPlayingSourceBadge
            v-if="props.compact"
            icon-only
            plain
            class="player-track-source"
          />
          <!-- player powered off -->
          <div
            v-if="store.activePlayer?.powered == false"
            style="cursor: pointer"
            @click.stop="store.showPlayersMenu = true"
          >
            {{ $t("off") }}
          </div>
          <button
            v-else-if="currentChapter"
            type="button"
            class="player-track-chapter-button"
            @click.stop="store.showFullscreenPlayer = true"
          >
            <div class="ma-line-clamp-1">
              <MarqueeText :sync="marqueeSync">
                {{ chapterSubtitle }}
              </MarqueeText>
            </div>
          </button>
          <div
            v-else-if="
              store.activePlayer?.current_media?.title &&
              (store.activePlayer?.current_media?.artist || albumSubtitle)
            "
            class="player-track-subtitle-text"
            style="cursor: pointer"
            @click.stop="store.showFullscreenPlayer = true"
          >
            <div class="ma-line-clamp-1">
              <MarqueeText :sync="marqueeSync">
                <!-- artists(s) + album -->
                <span
                  v-if="
                    store.activePlayer?.current_media?.artist &&
                    albumSubtitle &&
                    !props.showOnlyArtist
                  "
                >
                  {{ store.activePlayer?.current_media?.artist }} •
                  {{ albumSubtitle }}
                </span>
                <!-- artists(s) only -->
                <span v-else-if="store.activePlayer?.current_media?.artist">
                  {{ store.activePlayer?.current_media?.artist }}
                </span>
                <!-- album only -->
                <span v-else-if="albumSubtitle">
                  {{ albumSubtitle }}
                </span>
              </MarqueeText>
            </div>
          </div>
        </div>
        <!-- the full bar has the height for the source to take a line of its
             own under the track metadata; plain, so it aligns with the text
             above instead of hanging indented in its pill -->
        <NowPlayingSourceBadge
          v-if="!props.compact"
          plain
          class="player-track-source"
        />
      </div>
    </template>
  </v-list-item>
  <PlayerFullscreen :color-palette="colorPalette" />
</template>

<script setup lang="ts">
import MarqueeText from "@/components/MarqueeText.vue";
import PlayerIcon from "@/components/PlayerIcon.vue";
import QualityDetailsBtn from "@/components/QualityDetailsBtn.vue";
import { MarqueeTextSync } from "@/helpers/marquee_text_sync";
import { openCurrentTrackDetails } from "@/helpers/now_playing";
import { getPlayerDisplayName, isSpeakerPlayer } from "@/helpers/players";
import { isQueueEnded } from "@/helpers/queue_position";
import { resolveActiveElapsedTime } from "@/helpers/activeElapsedTime";
import {
  isChapteredMediaType,
  resolveCurrentChapter,
} from "@/helpers/chapters";
import { ImageColorPalette } from "@/helpers/utils";
import { MediaType, PlaybackState } from "@/plugins/api/interfaces";
import { getBreakpointValue } from "@/plugins/breakpoint";
import { store } from "@/plugins/store";
import { computed, onUnmounted, ref, watch } from "vue";
import { useActiveAudioPath } from "@/composables/useActiveAudioPath";
import { useNowPlayingSource } from "@/composables/nowPlayingSource";
import { useNowPlayingArtwork } from "@/composables/nowPlayingArtwork";
import NowPlayingSourceBadge from "./NowPlayingSourceBadge.vue";
import PlayerFullscreen from "./PlayerFullscreen.vue";

const marqueeSync = new MarqueeTextSync();

const { artworkUrl, markArtworkFailed } = useNowPlayingArtwork();

const nowTick = ref(0);
let chapterTimer: ReturnType<typeof setInterval> | null = null;
const currentChapter = computed(() => {
  void nowTick.value;
  const media = store.activePlayer?.current_media;
  const queueItem = store.curQueueItem;
  if (
    !isChapteredMediaType(media?.media_type) ||
    (media.queue_item_id !== null &&
      media.queue_item_id !== queueItem?.queue_item_id)
  ) {
    return undefined;
  }
  return resolveCurrentChapter(
    queueItem?.media_item?.metadata?.chapters,
    resolveActiveElapsedTime(),
    media.duration,
  );
});

// under the chapter: author (or podcast) and the book or episode
const chapterSubtitle = computed(() => {
  const media = store.activePlayer?.current_media;
  return [media?.artist, media?.title].filter(Boolean).join(" • ");
});

const chapterTimerNeeded = computed(
  () =>
    store.activePlayer?.playback_state === PlaybackState.PLAYING &&
    !!currentChapter.value,
);

const updateChapterTimer = (needed: boolean) => {
  if (needed && chapterTimer === null) {
    chapterTimer = setInterval(() => {
      nowTick.value = Date.now();
    }, 1000);
  } else if (!needed && chapterTimer !== null) {
    clearInterval(chapterTimer);
    chapterTimer = null;
  }
};

watch(chapterTimerNeeded, updateChapterTimer, { immediate: true });

onUnmounted(() => updateChapterTimer(false));

const queueEnded = computed(() => isQueueEnded(store.activePlayerQueue));

const { albumSubtitle } = useNowPlayingSource();
const { hasActiveAudioPath } = useActiveAudioPath();

// properties
interface Props {
  showOnlyArtist?: boolean;
  showQualityDetailsBtn?: boolean;
  colorPalette: ImageColorPalette;
  primaryColor?: string;
  /** Smaller artwork and a shallower row, for the floating mobile player. */
  compact?: boolean;
  /**
   * Send the track title to its detail page rather than to the full screen
   * player. The floating mobile bar leaves it off: the title is most of the
   * card there, and the card as a whole is what opens the player.
   */
  titleOpensDetails?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  showOnlyArtist: false,
  showQualityDetailsBtn: true,
  primaryColor: "",
  compact: false,
  titleOpensDetails: false,
});

// size of the clickable artwork area; cover art fills this via its
// w-full h-full wrapper, so this is also the real artwork size
const outerThumbSizePx = computed(() => {
  if (props.compact) return 40;
  return getBreakpointValue({ breakpoint: "phone" }) ? 60 : 64;
});

// the icon fallback (no cover art) has its own fixed size, independent of
// the breakpoint-driven outer container
const fallbackThumbSizePx = computed(() => (props.compact ? 40 : 60));

function openPlayer() {
  if (!store.activePlayer || store.activePlayer.powered == false) {
    store.showPlayersMenu = true;
  } else {
    store.showFullscreenPlayer = true;
  }
}

function onTitleClick() {
  if (props.titleOpensDetails) {
    openCurrentTrackDetails();
    return;
  }
  openPlayer();
}
</script>

<style scoped>
.player-media-thumb {
  margin-right: 10px;
}

.player-track-subtitle {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

/* the icon badge leads the line and keeps its width; the track metadata
   beside it is what gives way as the bar narrows */
.player-track-subtitle-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.player-track-source {
  flex-shrink: 0;
  max-width: 100%;
}

/* on the line itself (compact bar) an icon-less source shows its name, which
   must leave the metadata beside it half the width */
.player-track-subtitle-line .player-track-source {
  max-width: 50%;
}

.player-track-subtitle-text {
  min-width: 0;
}

/* the floating player keeps both text lines but drops below the two-line
   height Vuetify reserves, so the bar stays shallow */
.player-track-details.player-track-details--compact {
  min-height: 44px;
}

.player-track-chapter-button {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
}

.player-track-content-type {
  height: 20px !important;
  padding: 5px !important;
  padding-right: 9px !important;
  padding-left: 9px !important;
  font-weight: 500;
  font-size: 10px !important;
  letter-spacing: 0.1em;
  border-radius: 2px;
  margin-right: 30px;
}

.icon-thumb {
  width: 60px;
  height: 60px;
  border-radius: 3px;
  background-color: rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>

<style>
/* this fixes missing subtitle items on webkit*/
.player-track-details .v-list-item-subtitle {
  -webkit-line-clamp: unset !important;
  line-clamp: unset !important;
}
</style>
