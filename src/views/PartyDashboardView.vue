<template>
  <div class="party-view" :style="gradientBackgroundStyle">
    <!-- MilkDrop visualizer takes over the backdrop when enabled -->
    <VisualizerCanvas
      v-if="visualizerActive"
      :preset="visualizerPresetPref"
      :blur="visualizerBlurPref"
      :opacity="visualizerOpacityPref"
      :player-id="store.activePlayer?.player_id"
      covered-when-fullscreen
      :force-dark-palette="useLightChrome"
    />
    <!-- Blurred album art background: separate element so the browser can cache the texture -->
    <div
      v-else-if="useAlbumArtBackground && albumArtUrl"
      class="background-image"
      :style="{ backgroundImage: `url(${albumArtUrl})` }"
    ></div>
    <!-- Access Error -->
    <div v-if="accessError" class="party-content access-error-content">
      <div class="access-error">
        <Speaker :size="80" class="text-destructive" />
        <h2 class="access-error-title">
          {{ $t("providers.party.no_player_access") }}
        </h2>
        <p class="access-error-message">
          {{ $t("providers.party.no_player_access_detail") }}
        </p>
      </div>
    </div>

    <div
      v-else
      :class="[
        'party-content',
        {
          'party-content--karaoke': karaokeMode,
          'party-content--album-art':
            visualizerActive || (useAlbumArtBackground && !!albumArtUrl),
          'party-content--light-text': useLightChrome,
        },
      ]"
    >
      <!-- Topbar -->
      <div
        class="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-4 py-2"
        style="background: transparent"
      >
        <!-- Left: party name -->
        <span
          class="font-semibold select-none truncate min-w-0 mr-3"
          :style="{
            color: chromeTextColor,
            fontSize: 'clamp(0.85rem, 1.5vw, 1.5rem)',
          }"
        >
          {{ partyName }}
        </span>

        <!-- Right: controls -->
        <div class="flex items-center gap-2 shrink-0">
          <!-- Guest access badge sits ahead of the icon cluster -->
          <template v-if="!isFullscreen">
            <Badge
              v-if="qrAvailable"
              variant="warning"
              :class="{ 'cursor-pointer': canManageParty }"
              @click="openGuestAccessDialog"
            >
              <WifiIcon :size="11" />
              <span class="max-md:sr-only">
                {{ $t("providers.party.guest_access_enabled") }}
              </span>
            </Badge>
            <Badge
              v-else
              variant="info"
              :class="{ 'cursor-pointer': canManageParty }"
              @click="openGuestAccessDialog"
            >
              <WifiOff :size="11" />
              <span class="max-md:sr-only">
                {{ $t("providers.party.guest_access_disabled") }}
              </span>
            </Badge>
          </template>

          <!-- Visualizer toggle; also available in fullscreen, where the
               party screen normally runs -->
          <Button
            v-if="visualizerAvailable && !authManager.isDashboardViewer()"
            variant="ghost-icon"
            size="icon-sm"
            :aria-label="$t('visualizer.toggle')"
            @click="toggleVisualizer"
          >
            <Droplet
              class="size-[13px]"
              :fill="visualizerEnabledPref ? 'currentColor' : 'none'"
            />
          </Button>

          <!-- Fullscreen: minimize button -->
          <Button
            v-if="isFullscreen && !hideBackButton"
            variant="ghost-icon"
            size="icon-sm"
            :aria-label="$t('tooltip.exit_fullscreen')"
            @click="goFullscreen(false)"
          >
            <Minimize2 class="size-[13px]" />
          </Button>

          <!-- Non-fullscreen: actions -->
          <template v-if="!isFullscreen">
            <Button
              v-if="partyInstanceId && canManageParty"
              variant="ghost-icon"
              size="icon-sm"
              :aria-label="$t('tooltip.party_settings')"
              :title="$t('tooltip.party_settings')"
              @click="goToSettings"
            >
              <Settings class="size-[13px]" />
            </Button>
            <ShowDashboardButton dashboard="party" />
            <Button
              variant="ghost-icon"
              size="icon-sm"
              :aria-label="$t('tooltip.enter_fullscreen')"
              :title="$t('tooltip.enter_fullscreen')"
              @click="goFullscreen(true)"
            >
              <Maximize2 class="size-[13px]" />
            </Button>
          </template>
        </div>
      </div>
      <!-- Karaoke Mode: QR top-left, lyrics center, track stack bottom -->
      <template v-if="karaokeMode">
        <div
          v-show="qrAvailable"
          class="karaoke-qr"
          :style="swapped ? { left: 'auto', right: '2vw' } : undefined"
        >
          <PartyQR :qr-dark="qrDarkColor" @available="qrAvailable = $event" />
        </div>

        <div
          class="karaoke-lyrics"
          :style="{
            '--karaoke-pad-left': !qrAvailable
              ? 'clamp(1rem, 2vw, 2rem)'
              : swapped
                ? 'clamp(1rem, 2vw, 2rem)'
                : 'clamp(6rem, 22vw, 20rem)',
            '--karaoke-pad-right': !qrAvailable
              ? 'clamp(1rem, 2vw, 2rem)'
              : swapped
                ? 'clamp(6rem, 22vw, 20rem)'
                : 'clamp(1rem, 2vw, 2rem)',
          }"
        >
          <LyricsViewer
            :media-item="store.curQueueItem?.media_item"
            :active="lyricsEnabled"
            :stream-details="store.curQueueItem?.streamdetails"
            :lyrics="currentLyrics.plain"
            :lrc-lyrics="currentLyrics.synced"
            :word-lyrics="currentLyrics.words"
            :accurate-time="accurateTime"
            :anticipation="10"
            :highlight-ahead="highlightAhead"
          />
        </div>

        <div class="karaoke-track-stack">
          <div
            v-if="!store.curQueueItem && !visibleItems.length"
            class="empty-state empty-state--karaoke"
          >
            <Music :size="60" class="empty-icon" />
            <h2 class="empty-title">
              {{ $t("providers.party.nothing_playing") }}
            </h2>
          </div>
          <TransitionGroup
            v-else
            name="track-slide"
            tag="div"
            class="track-list track-list--karaoke"
          >
            <PartyTrackCard
              v-for="item in visibleItems"
              :key="item.queue_item_id"
              :queue-item="item"
              :position="getPosition(item)"
              :is-playing="isPlaying"
              :request-badge-color="requestBadgeColor"
              :boost-badge-color="boostBadgeColor"
              :force-white-text="useLightChrome"
            />
          </TransitionGroup>
        </div>
      </template>

      <!-- Normal Mode -->
      <!-- on a phone it fills the space between the top bar and "Powered by" and scrolls -->
      <div
        v-else
        class="contents [@media(max-width:768px)]:absolute [@media(max-width:768px)]:top-12 [@media(max-width:768px)]:right-2 [@media(max-width:768px)]:bottom-[calc(var(--party-player-bottom,0px)+2rem)] [@media(max-width:768px)]:left-2 [@media(max-width:768px)]:flex [@media(max-width:768px)]:flex-col [@media(max-width:768px)]:gap-1 [@media(max-width:768px)]:overflow-y-auto"
      >
        <!-- QR Code and Lyrics -->
        <div
          v-show="qrAvailable || displayLyrics"
          :class="[
            'qr-section',
            {
              'qr-section--with-lyrics': displayLyrics,
              'qr-section--lyrics-only': displayLyrics && !qrAvailable,
            },
          ]"
        >
          <div
            v-show="qrAvailable"
            class="qr-wrapper"
            :style="swapped && displayLyrics ? { order: 1 } : undefined"
          >
            <PartyQR :qr-dark="qrDarkColor" @available="qrAvailable = $event" />
          </div>
          <div
            v-if="displayLyrics"
            :class="[
              'lyrics-section',
              { 'lyrics-section--full': !qrAvailable },
            ]"
          >
            <LyricsViewer
              :media-item="store.curQueueItem?.media_item"
              :active="lyricsEnabled"
              :stream-details="store.curQueueItem?.streamdetails"
              :lyrics="currentLyrics.plain"
              :lrc-lyrics="currentLyrics.synced"
              :word-lyrics="currentLyrics.words"
              :accurate-time="accurateTime"
              :highlight-ahead="highlightAhead"
              :text-color="lyricsTextColor"
            />
          </div>
        </div>

        <!-- Track Stack or Empty State -->
        <div
          class="track-stack"
          :style="swapped && !displayLyrics ? { order: -1 } : undefined"
        >
          <!-- Empty State -->
          <div
            v-if="!store.curQueueItem && !visibleItems.length"
            class="empty-state"
          >
            <Music :size="120" class="empty-icon" />
            <h2 class="empty-title">
              {{ $t("providers.party.nothing_playing") }}
            </h2>
            <p class="empty-message">
              {{ $t("providers.party.get_started") }}
            </p>
          </div>

          <!-- Track List -->
          <TransitionGroup
            v-else
            name="track-slide"
            tag="div"
            class="track-list"
          >
            <PartyTrackCard
              v-for="item in visibleItems"
              :key="item.queue_item_id"
              :queue-item="item"
              :position="getPosition(item)"
              :is-playing="isPlaying"
              :request-badge-color="requestBadgeColor"
              :boost-badge-color="boostBadgeColor"
              :force-white-text="useLightChrome"
            />
          </TransitionGroup>
        </div>
      </div>
    </div>
    <div
      class="absolute flex items-center gap-2 opacity-50 font-medium"
      :style="{
        color: chromeTextColor,
        bottom: 'var(--party-player-bottom)',
        right: 'var(--party-player-right)',
      }"
    >
      <span>{{ $t("providers.party.powered_by") }}</span>
      <img :src="maLogoSrc" alt="Music Assistant" class="h-5 w-auto" />
    </div>

    <!-- Guest Access Toggle Dialog -->
    <AlertDialog v-model:open="showGuestAccessDialog">
      <AlertDialogContent class="sm:max-w-[480px]">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{
              qrAvailable
                ? $t("providers.party.disable_guest_access")
                : $t("providers.party.enable_guest_access")
            }}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {{
              qrAvailable
                ? $t("providers.party.confirm_disable_guest_access")
                : $t("providers.party.confirm_enable_guest_access")
            }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ $t("cancel") }}</AlertDialogCancel>
          <Button :disabled="guestAccessSaving" @click="toggleGuestAccess">
            {{
              qrAvailable
                ? $t("providers.party.disable_guest_access")
                : $t("providers.party.enable_guest_access")
            }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<script setup lang="ts">
import ShowDashboardButton from "@/components/ShowDashboardButton.vue";
import LyricsViewer from "@/components/LyricsViewer.vue";
import PartyQR from "@/components/party/PartyQR.vue";
import VisualizerCanvas from "@/components/VisualizerCanvas.vue";
import PartyTrackCard from "@/components/party/PartyTrackCard.vue";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useWordLyricsClock } from "@/composables/lyrics/useWordLyricsClock";
import { usePartyConfig } from "@/composables/usePartyConfig";
import { isDark } from "@/composables/useThemePreference";
import { useVisualizer } from "@/composables/visualizer/useVisualizer";
import {
  ImageColorPalette,
  getMediaItemImage,
  getMediaItemImageUrl,
  paletteFromServer,
} from "@/helpers/utils";
import api from "@/plugins/api";
import {
  EventMessage,
  EventType,
  MediaItemLyrics,
  MediaType,
  PlaybackState,
  QueueItem,
  Scope,
  Track,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { store } from "@/plugins/store";
import {
  Droplet,
  Maximize2,
  Minimize2,
  Music,
  Settings,
  Speaker,
  WifiIcon,
  WifiOff,
} from "@lucide/vue";
import Color from "color";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";

const router = useRouter();
const { config: partyConfig, fetchConfig } = usePartyConfig();
const logoSrc = new URL("@/assets/logo/logo.svg", import.meta.url).href;
const logoDarkSrc = new URL("@/assets/logo/logo-dark.svg", import.meta.url)
  .href;

// Set by the unmount hook, so the async work below can tell that the view it
// belongs to is gone before it acts on a result.
let unmounted = false;

const refreshPartyPlayer = async () => {
  const partyPlayerId = await api.sendCommand<string | null>("party/player");
  // Leaving the view mid-request would otherwise hand the whole app the party
  // player, over whatever the next route picked.
  if (unmounted) return;
  accessError.value = "";
  if (partyPlayerId) {
    store.activePlayerId = partyPlayerId;
    if (!api.players[partyPlayerId]) {
      accessError.value = "no_access";
    }
  }
};

const qrAvailable = ref(true); // Optimistic default; PartyQR emits false if guest access disabled
const displayLyrics = computed(() => karaokeMode.value); // Lyrics shown whenever karaoke mode is on
const karaokeMode = ref(false); // Whether karaoke mode layout is active
const highlightAhead = ref(true); // Whether lyric highlight finishes at LRC time
const antiBurnIn = ref(false); // Swap QR/track sides periodically
const swapped = ref(false); // Current swap state for anti burn-in
let burnInInterval: ReturnType<typeof setInterval> | null = null;
const accessError = ref("");
const showGuestAccessDialog = ref(false);
const guestAccessSaving = ref(false);

// guest access is saved with the party's provider settings, which take
// config.providers.write
const canManageParty = computed(() =>
  authManager.hasScope(Scope.CONFIG_PROVIDERS_WRITE),
);

const openGuestAccessDialog = () => {
  if (canManageParty.value) showGuestAccessDialog.value = true;
};

const toggleGuestAccess = async () => {
  if (!partyInstanceId.value) return;
  guestAccessSaving.value = true;
  try {
    await api.saveProviderConfig(
      "party",
      { enable_guest_access: !qrAvailable.value },
      partyInstanceId.value,
    );
    showGuestAccessDialog.value = false;
  } catch (error) {
    console.error("Failed to toggle guest access:", error);
  } finally {
    guestAccessSaving.value = false;
  }
};

// Badge colors (hex values from config)
const requestBadgeColor = ref("");
const boostBadgeColor = ref("");
const isFullscreen = computed(() => store.frameless);
const darkBackground = computed(
  () => useAlbumArtBackground.value && !!albumArtUrl.value,
);
const gradientNeedsLightText = computed(() => {
  if (darkBackground.value) return false;
  const coverImageColorCode = isDark.value
    ? colorPalette.value.darkColor || "#1a1a1a"
    : colorPalette.value.lightColor || "#f5f5f5";
  const bgColor = Color(coverImageColorCode);
  return Color("white").contrast(bgColor) >= Color("black").contrast(bgColor);
});
const useLightChrome = computed(
  () => darkBackground.value || gradientNeedsLightText.value,
);
const chromeTextColor = computed(() =>
  useLightChrome.value ? "#FFFFFF" : "rgba(var(--foreground-rgb), 0.9)",
);
const maLogoSrc = computed(() =>
  useLightChrome.value ? logoSrc : logoDarkSrc,
);
const qrDarkColor = computed(() =>
  useLightChrome.value ? "#FFFFFF" : "#000000",
);

const partyName = computed(() => partyConfig.value?.party_name ?? null);
const hideBackButton = computed(
  () => partyConfig.value?.hide_back_button ?? false,
);
const partyInstanceId = computed(
  () =>
    Object.values(api.providers).find((p) => p.domain === "party")?.instance_id,
);

const goToSettings = () => {
  if (partyInstanceId.value) {
    router.push({
      name: "editprovider",
      params: { instanceId: partyInstanceId.value },
    });
  }
};

// A frameless session can also be started elsewhere (a dashboard viewer login,
// a ?frameless deep link) and is meant to last, so this view only switches back
// off the fullscreen it switched on itself.
let enteredFullscreen = false;

const goFullscreen = (frameless: boolean) => {
  enteredFullscreen = frameless;
  store.frameless = frameless;
  if (frameless) {
    document.documentElement.requestFullscreen?.();
  } else if (document.fullscreenElement) {
    document.exitFullscreen?.();
  }
};

// Sync frameless state when user exits browser fullscreen via Escape
const onFullscreenChange = () => {
  if (!document.fullscreenElement && store.frameless) {
    store.frameless = false;
    enteredFullscreen = false;
  }
};
onMounted(() => {
  if (typeof document !== "undefined") {
    document.addEventListener("fullscreenchange", onFullscreenChange);
  }
});
onBeforeUnmount(() => {
  if (typeof document !== "undefined") {
    document.removeEventListener("fullscreenchange", onFullscreenChange);
  }
  // Leaving without the minimize button — browser back, a redirect — takes the
  // listener above with it, so the rest of the app would be left with no
  // navigation and no player bar.
  if (enteredFullscreen) goFullscreen(false);
});

// Compact mode: hide previous tracks on small screens to reclaim space
const compactQuery = window.matchMedia("(max-width: 768px)");
const isCompact = ref(compactQuery.matches);
const handleCompactChange = (e: MediaQueryListEvent) => {
  isCompact.value = e.matches;
};
compactQuery.addEventListener("change", handleCompactChange);
onBeforeUnmount(() => {
  compactQuery.removeEventListener("change", handleCompactChange);
});

// Album art background is always active
const useAlbumArtBackground = computed(() => true);

const {
  visualizerEnabledPref,
  visualizerPresetPref,
  visualizerBlurPref,
  visualizerOpacityPref,
  visualizerAvailable,
  visualizerActive,
  toggleVisualizer,
} = useVisualizer(() => store.activePlayer?.player_id, "party");

// The track cards show the queue's position, so their play state comes from
// the queue too.
const isPlaying = computed(
  () => store.activePlayerQueue?.state === PlaybackState.PLAYING,
);

// Queue items state
const queueItems = ref<QueueItem[]>([]);
const lastFetchedOffset = ref<number>(0);

// Lyrics state
const currentLyrics = ref<{
  plain: string | null;
  synced: string | null;
  words: MediaItemLyrics[] | null;
}>({
  plain: null,
  synced: null,
  words: null,
});

let lyricsLoadGeneration = 0;
const fetchLyrics = async () => {
  const generation = ++lyricsLoadGeneration;
  currentLyrics.value = { plain: null, synced: null, words: null };

  const mediaItem = store.curQueueItem?.media_item;
  if (!mediaItem || mediaItem.media_type !== MediaType.TRACK) return;

  const track = mediaItem as Track;
  const existingPlain = track.metadata.lyrics?.trim() || null;
  const existingSynced = track.metadata.lrc_lyrics?.trim() || null;
  const existingWords = track.metadata.word_lyrics ?? null;

  if (existingPlain || existingSynced || existingWords?.length) {
    currentLyrics.value = {
      plain: existingPlain,
      synced: existingSynced,
      words: existingWords,
    };
    if (existingWords?.length) return;
    // show the lyrics we have now, but still ask for missing word timings
    const wordLyrics = await api.getTrackWordLyrics(track).catch((error) => {
      console.error("Failed to fetch word lyrics:", error);
      return null;
    });
    if (generation !== lyricsLoadGeneration) return;
    if (wordLyrics?.length) {
      currentLyrics.value = { ...currentLyrics.value, words: wordLyrics };
      track.metadata = { ...track.metadata, word_lyrics: wordLyrics };
    }
    return;
  }

  try {
    const [lyrics, lrcLyrics] = await api.getTrackLyrics(track);
    // asked second, so the server answers it from what the first lookup cached
    const wordLyrics = await api.getTrackWordLyrics(track).catch((error) => {
      console.error("Failed to fetch word lyrics:", error);
      return null;
    });
    // a newer track change started while awaiting; this result is stale
    if (generation !== lyricsLoadGeneration) return;
    currentLyrics.value = {
      plain: lyrics,
      synced: lrcLyrics,
      words: wordLyrics,
    };
    if (lyrics || lrcLyrics || wordLyrics?.length) {
      track.metadata = {
        ...track.metadata,
        ...(lyrics && { lyrics }),
        ...(lrcLyrics && { lrc_lyrics: lrcLyrics }),
        ...(wordLyrics?.length && { word_lyrics: wordLyrics }),
      };
    }
  } catch (error) {
    if (generation !== lyricsLoadGeneration) return;
    console.error("Failed to fetch track lyrics:", error);
  }
};

const lyricsEnabled = computed(() => karaokeMode.value);
const lyricsTextColor = computed(() =>
  albumArtUrl.value ? "#FFFFFF" : isDark.value ? "#FFFFFF" : "#000000",
);
const { accurateTime } = useWordLyricsClock(
  computed(() => currentLyrics.value.words),
);

const colorPalette = computed<ImageColorPalette>(() =>
  paletteFromServer(store.activePlayer?.current_media?.palette),
);

// Single list of visible items for the unified TransitionGroup
const visibleItems = computed(() => {
  if (!store.activePlayerQueue) return [];
  const currentIndex = store.activePlayerQueue.current_index || 0;
  const offset = lastFetchedOffset.value;

  // Karaoke mode: current + next only; compact: current + 2 next; normal: 2 prev + current + 2 next
  const isKaraokeCompact = karaokeMode.value && isCompact.value;
  const isKaraoke = karaokeMode.value && !isCompact.value;
  const startDelta = isCompact.value || karaokeMode.value ? 0 : -2;
  const count = isKaraokeCompact ? 1 : isKaraoke ? 2 : isCompact.value ? 3 : 5;
  const items: QueueItem[] = [];

  for (let i = 0; i < count; i++) {
    const queuePosition = currentIndex + startDelta + i;
    const relativeIdx = queuePosition - offset;

    if (relativeIdx >= 0 && relativeIdx < queueItems.value.length) {
      const item = queueItems.value[relativeIdx];
      if (item) {
        items.push(item);
      }
    }
  }

  return items;
});

// Helper to compute position for each item
const getPosition = (item: QueueItem) => {
  if (!store.activePlayerQueue) return "current";
  const currentIndex = store.activePlayerQueue.current_index || 0;
  const offset = lastFetchedOffset.value;

  // Find the queue position of this item
  const relativeIdx = queueItems.value.findIndex(
    (q) => q?.queue_item_id === item.queue_item_id,
  );

  if (relativeIdx === -1) return "current";

  const queuePosition = offset + relativeIdx;
  const delta = queuePosition - currentIndex;

  if (delta === -2) return "previous-2";
  if (delta === -1) return "previous-1";
  if (delta === 0) return "current";
  if (delta === 1) return "next-1";
  if (delta === 2) return "next-2";

  return "current";
};

// Queue data fetching with identity preservation
const fetchQueueItems = async (force = false) => {
  if (!store.activePlayerQueue) {
    queueItems.value = [];
    lastFetchedOffset.value = 0;
    return;
  }

  const currentIndex = store.activePlayerQueue.current_index || 0;
  const offset = Math.max(0, currentIndex - 2);
  // Fetch 6 items: 2 previous + current + 2 next + 1 buffer for smooth transitions
  const limit = 6;

  // Only fetch if we've moved outside our current buffer (unless forced)
  // Check if current position is still within our fetched range
  const isWithinBuffer =
    queueItems.value.length > 0 &&
    currentIndex >= lastFetchedOffset.value &&
    currentIndex < lastFetchedOffset.value + queueItems.value.length - 2;

  if (!force && isWithinBuffer) {
    return;
  }

  try {
    const newItems = await api.getPlayerQueueItems(
      store.activePlayerQueue.queue_id,
      limit,
      offset,
    );

    // Preserve object identity for items that haven't changed
    // This is critical for Vue's transition system to detect moves vs add/remove
    const merged: QueueItem[] = [];
    for (let i = 0; i < newItems.length; i++) {
      const newItem = newItems[i];
      // Find if this item already exists in our current array
      const existing = queueItems.value.find(
        (item) => item?.queue_item_id === newItem?.queue_item_id,
      );
      if (existing) {
        // Merge all new fields into the existing object to keep data fresh
        Object.assign(existing, newItem);
        merged.push(existing);
      } else {
        merged.push(newItem);
      }
    }

    queueItems.value = merged;
    lastFetchedOffset.value = offset;
  } catch (error) {
    console.error("Failed to fetch queue items:", error);
    queueItems.value = [];
    lastFetchedOffset.value = 0;
  }
};

// Album art URL for the blurred background element. Resolved the same way as
// the track cards, so a radio stream blurs its live artwork rather than the
// station logo sitting on the queue item.
const albumArtUrl = computed(() => {
  const img = getMediaItemImage(store.curQueueItem);
  return img ? getMediaItemImageUrl(img) || "" : "";
});

// Gradient background style (used when album art is disabled, or as fallback)
// oxlint false positive: every code path returns (early `{}` + final object),
// which ESLint's vue/return-in-computed-property correctly accepts.
// oxlint-disable-next-line vue/return-in-computed-property
const gradientBackgroundStyle = computed(() => {
  // When using album art, the .background-image element handles visuals
  if (useAlbumArtBackground.value && albumArtUrl.value) {
    return {};
  }

  const LIGHT_TEXT_COLOR = Color("white");
  const DARK_TEXT_COLOR = Color("black");
  const MIN_CONTRAST = 5;
  const ADJUSTMENT_INCREMENT = 0.05;

  const coverImageColorCode = isDark.value
    ? colorPalette.value.darkColor || "#1a1a1a"
    : colorPalette.value.lightColor || "#f5f5f5";

  let bgColor = Color(coverImageColorCode);

  const lightContrast = LIGHT_TEXT_COLOR.contrast(bgColor);
  const darkContrast = DARK_TEXT_COLOR.contrast(bgColor);

  const isLight = lightContrast >= darkContrast;
  let contrast = Math.max(lightContrast, darkContrast);

  if (contrast < MIN_CONTRAST) {
    let adjustment = ADJUSTMENT_INCREMENT;

    while (contrast < MIN_CONTRAST && adjustment <= 0.5) {
      if (isLight) {
        bgColor = bgColor.darken(ADJUSTMENT_INCREMENT);
      } else {
        bgColor = bgColor.lighten(ADJUSTMENT_INCREMENT);
      }

      contrast = isLight
        ? LIGHT_TEXT_COLOR.contrast(bgColor)
        : DARK_TEXT_COLOR.contrast(bgColor);
      adjustment += ADJUSTMENT_INCREMENT;
    }
  }

  return {
    background: `linear-gradient(135deg, ${bgColor.hex()} 0%, ${bgColor.darken(0.2).hex()} 100%)`,
    transition: "background 0.8s ease-in-out",
  };
});

// Screen Wake Lock to prevent display from sleeping
let wakeLock: WakeLockSentinel | null = null;

const requestWakeLock = async () => {
  if ("wakeLock" in navigator) {
    try {
      const sentinel = await navigator.wakeLock.request("screen");
      // The request can outlive the view, and the unmount hook has no way to
      // reach a sentinel that did not exist while it ran.
      if (unmounted) {
        sentinel.release();
        return;
      }
      wakeLock = sentinel;
      sentinel.addEventListener("release", () => {
        console.debug("Wake lock released");
        wakeLock = null;
        // Re-acquire wake lock if document is still visible
        // This handles cases where the system releases it unexpectedly
        if (!unmounted && document.visibilityState === "visible") {
          requestWakeLock();
        }
      });
      console.debug("Wake lock acquired");
    } catch (err) {
      console.debug("Wake lock request failed:", err);
    }
  }
};

const handleVisibilityChange = () => {
  if (document.visibilityState === "visible" && !wakeLock) {
    // Re-acquire wake lock when page becomes visible again
    requestWakeLock();
  }
};

// Lifecycle and event subscriptions
const BURN_IN_SWAP_MS = 10 * 60 * 1000; // 10 minutes

// onMounted subscribes after its awaits, where the component is no longer the
// active instance and onBeforeUnmount would be a no-op, so the subscriptions
// are collected here for the unmount hook registered at setup level.
const unsubscribers: Array<() => void> = [];

watch(antiBurnIn, (enabled) => {
  if (burnInInterval) {
    clearInterval(burnInInterval);
    burnInInterval = null;
  }
  if (enabled) {
    swapped.value = false;
    burnInInterval = setInterval(() => {
      swapped.value = !swapped.value;
    }, BURN_IN_SWAP_MS);
  } else {
    swapped.value = false;
  }
});

onMounted(async () => {
  // Registered before the first await, so that leaving the view while one is
  // still pending cannot attach the listener after the unmount hook has
  // already removed it.
  document.addEventListener("visibilitychange", handleVisibilityChange);

  // Request wake lock to keep screen on
  await requestWakeLock();

  // Set active player from party config (needed when opened in a new tab
  // where the Default layout's player selection logic doesn't run)
  await refreshPartyPlayer();

  // Fetch party configuration via shared composable
  const config = await fetchConfig();

  // Leaving the view while the awaits above are still in flight runs the
  // unmount hook before anything below has been registered, so bail out
  // rather than subscribe to events nothing will clean up.
  if (unmounted) return;

  if (config) {
    if (config.karaoke_mode !== undefined) {
      karaokeMode.value = config.karaoke_mode;
    }
    if (config.highlight_ahead !== undefined) {
      highlightAhead.value = config.highlight_ahead;
    }
    requestBadgeColor.value = config.request_badge_color ?? "#2196F3";
    boostBadgeColor.value = config.boost_badge_color ?? "#FF5722";
    antiBurnIn.value = config.anti_burn_in ?? false;
  } else {
    requestBadgeColor.value = "#2196F3";
    boostBadgeColor.value = "#FF5722";
  }

  // Initial fetch
  fetchQueueItems();

  // Subscribe to queue item updates
  unsubscribers.push(
    api.subscribe(EventType.QUEUE_ITEMS_UPDATED, (evt: EventMessage) => {
      if (evt.object_id !== store.activePlayerQueue?.queue_id) return;
      // Force refetch when items are added/removed (e.g., Play Next)
      // This ensures the view updates even if we're "within buffer"
      fetchQueueItems(true);
    }),
  );

  // Subscribe to queue updates (for index changes)
  unsubscribers.push(
    api.subscribe(EventType.QUEUE_UPDATED, (evt: EventMessage) => {
      if (evt.object_id !== store.activePlayerQueue?.queue_id) return;
      // Don't force refetch for index changes - let buffer optimization work
      fetchQueueItems();
    }),
  );

  // Subscribe to provider updates to detect party player config changes
  unsubscribers.push(
    api.subscribe(EventType.PROVIDERS_UPDATED, async () => {
      await refreshPartyPlayer();
      fetchQueueItems(true);
    }),
  );

  // Re-resolve party player when a different queue starts playing (auto mode)
  unsubscribers.push(
    api.subscribe(EventType.QUEUE_UPDATED, async (evt: EventMessage) => {
      if (evt.object_id !== store.activePlayerQueue?.queue_id) {
        const updatedQueue = api.queues[evt.object_id as string];
        if (updatedQueue?.state === PlaybackState.PLAYING) {
          await refreshPartyPlayer();
          fetchQueueItems(true);
        }
      }
    }),
  );
});

// Cleanup when leaving the party view
onBeforeUnmount(() => {
  unmounted = true;
  unsubscribers.forEach((unsubscribe) => unsubscribe());
  // Release wake lock
  if (wakeLock) {
    wakeLock.release();
    wakeLock = null;
  }
  if (burnInInterval) {
    clearInterval(burnInInterval);
    burnInInterval = null;
  }
  document.removeEventListener("visibilitychange", handleVisibilityChange);
});

// React to party config changes (e.g., admin toggles player controls)
watch(partyConfig, (newConfig) => {
  if (newConfig) {
    karaokeMode.value = newConfig.karaoke_mode ?? false;
    highlightAhead.value = newConfig.highlight_ahead ?? true;
    requestBadgeColor.value = newConfig.request_badge_color ?? "#2196F3";
    boostBadgeColor.value = newConfig.boost_badge_color ?? "#FF5722";
    antiBurnIn.value = newConfig.anti_burn_in ?? false;
  } else {
    karaokeMode.value = false;
    highlightAhead.value = true;
    requestBadgeColor.value = "#2196F3";
    boostBadgeColor.value = "#FF5722";
    antiBurnIn.value = false;
  }
});

// Watch for active player queue changes
watch(
  () => store.activePlayerQueue?.queue_id,
  () => {
    fetchQueueItems();
  },
);

// Fetch lyrics when track changes, and pre-fetch next track lyrics
watch(
  () => store.curQueueItem?.media_item?.item_id,
  async () => {
    await fetchLyrics();
    // Pre-fetch next track lyrics so they're cached when it starts playing
    const nextItem = store.activePlayerQueue?.next_item;
    if (nextItem?.media_item?.media_type === MediaType.TRACK) {
      api.getTrackLyrics(nextItem.media_item as Track).catch(() => {});
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.party-view {
  width: 100%;
  height: 100vh;
  overflow: hidden;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Keep the vh fallback in a separate rule: the minifier collapses duplicate
   declarations, which would drop it and leave Android TV without a height. */
@supports (height: 100dvh) {
  .party-view {
    height: 100dvh;
  }
}

.background-image {
  position: absolute;
  top: -5%;
  left: -5%;
  width: 110%;
  height: 110%;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  filter: blur(2vw) brightness(0.5);
  z-index: 0;
  transition: background-image 0.8s ease-in-out;
}

.party-content--album-art,
.party-content--album-art *,
.party-content--light-text,
.party-content--light-text * {
  color: white !important;
}

.party-content {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  display: flex;
  padding: 2vw;
  gap: 2vw;
  overflow: hidden;
  box-sizing: border-box;
}

.qr-section {
  flex: 0 0 42vw;
  display: flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  height: 60vh;
}

.qr-wrapper {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.qr-section--with-lyrics {
  flex-direction: column;
  height: 100%;
  align-self: stretch;
}

.qr-section--with-lyrics .qr-wrapper {
  flex: 0 0 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  max-height: 50%;
}

.lyrics-section {
  flex: 0 0 50%;
  overflow: hidden;
  max-height: 50%;
}

.lyrics-section--full {
  flex: 1 1 100%;
  max-height: 100%;
}

.qr-section--lyrics-only {
  flex: 1 1 100%;
}

.lyrics-section :deep(.synced-content) {
  padding: 15vh 0;
}

.track-stack {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  min-width: 0;
}

.track-list {
  position: relative;
  width: 100%;
  height: 80%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
}

/* Empty State - same dimensions as .track-list for consistent layout */
.empty-state {
  position: relative;
  width: 100%;
  height: 80%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 3rem;
  box-sizing: border-box;
  overflow: hidden;
  animation: fadeIn 0.6s ease-in-out;
}

.empty-icon {
  opacity: 0.5;
  margin-bottom: 1.5rem;
}

.empty-title {
  font-size: 2rem;
  font-weight: 600;
  margin-bottom: 1rem;
  color: rgba(var(--foreground-rgb), 0.9);
}

.empty-message {
  font-size: 1.25rem;
  color: rgba(var(--foreground-rgb), 0.7);
  max-width: 500px;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* ==================== Karaoke Mode Layout ==================== */
.party-content--karaoke {
  flex-direction: column;
  align-items: center;
  justify-content: center;
  position: relative;
}

.karaoke-qr {
  position: absolute;
  top: 5vw;
  left: 2vw;
  z-index: 6;
  max-width: 20vw;
}

.karaoke-qr :deep(.qr-display) {
  padding: clamp(0.5rem, 1vw, 1.5rem);
}

.karaoke-lyrics {
  flex: 1;
  width: 100%;
  max-width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  min-height: 0;
  position: relative;
  z-index: 2;
  box-sizing: border-box;
  padding-left: var(--karaoke-pad-left);
  padding-right: var(--karaoke-pad-right);
}

.karaoke-lyrics :deep(.synced-content) {
  padding: 20vh 0;
}

.karaoke-lyrics :deep(.lyrics-line) {
  font-size: clamp(2rem, 4vw, 4rem);
}

.karaoke-track-stack {
  flex: 0 0 auto;
  width: 100%;
  max-width: 60vw;
  display: flex;
  justify-content: center;
  padding-bottom: calc(1rem + var(--party-player-bottom, 0px));
}

.karaoke-track-stack :deep(.track-artwork) {
  width: 10vh;
  height: 10vh;
}

.track-list--karaoke {
  flex-direction: column;
  gap: 0;
  height: auto;
  width: 100%;
  justify-content: center;
  align-items: center;
}

.empty-state--karaoke {
  height: auto;
  padding: 1rem;
}

/* Transition animations */
.track-slide-move {
  transition: transform 0.8s cubic-bezier(0.4, 0, 0.2, 1);
}

.track-slide-enter-active,
.track-slide-leave-active {
  transition: opacity 0.8s cubic-bezier(0.4, 0, 0.2, 1);
}

.track-slide-leave-active {
  position: absolute;
  width: 95%;
}

.track-slide-enter-from,
.track-slide-leave-to {
  opacity: 0;
}

/* Access error state */
.access-error-content {
  justify-content: center;
}

.access-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 1rem;
  padding: 2rem;
}

.access-error-title {
  font-size: 1.5rem;
  font-weight: 600;
  color: rgba(var(--foreground-rgb), 0.9);
}

.access-error-message {
  font-size: 1rem;
  color: rgba(var(--foreground-rgb), 0.7);
  max-width: 400px;
}

/* Responsive adjustments */
@media (max-width: 1024px) {
  /* Karaoke */
  .karaoke-qr {
    max-width: 25vw;
  }

  .karaoke-lyrics {
    max-width: 100%;
  }

  .karaoke-track-stack {
    max-width: 80vw;
  }

  /* General layout */
  .party-content {
    flex-direction: column;
    justify-content: center;
    padding: 1rem;
    gap: 1rem;
  }

  .qr-section {
    flex: 0 1 auto;
    height: auto;
    align-self: auto;
    overflow: hidden;
  }

  .qr-section--with-lyrics {
    flex-direction: row;
    flex: 1 1 0;
    min-height: 0;
    gap: 1rem;
  }

  .qr-section--with-lyrics .qr-wrapper {
    flex: 1 1 50%;
    min-height: 0;
  }

  .qr-section--with-lyrics .lyrics-section {
    flex: 1 1 50%;
    min-height: 0;
    overflow: hidden;
  }

  .track-stack {
    flex: 0 0 auto;
    min-height: 0;
    overflow: hidden;
  }

  .track-list {
    height: 100%;
  }

  .empty-state {
    height: 100%;
  }

  .qr-box {
    width: 12vh;
    height: 12vh;
  }

  .qr-icon {
    font-size: 40px !important;
  }

  .qr-text {
    font-size: 0.875rem;
  }

  .qr-subtext {
    font-size: 0.75rem;
  }

  .empty-icon {
    font-size: 80px !important;
  }

  .empty-title {
    font-size: 1.5rem;
  }

  .empty-message {
    font-size: 1rem;
  }
}

@media (max-width: 768px) {
  .karaoke-qr {
    display: none;
  }

  .karaoke-lyrics {
    max-width: 100%;
    padding-left: 0;
    padding-right: 0;
  }

  .karaoke-lyrics :deep(.synced-content) {
    padding: 10vh 0;
  }

  .karaoke-track-stack {
    max-width: 100%;
  }

  .party-content {
    justify-content: stretch;
    padding: 0.5rem;
    gap: 0.25rem;
  }

  .qr-section {
    flex: 1 0 auto;
    max-height: none;
  }

  .qr-section--with-lyrics {
    flex-direction: column;
    height: auto;
    align-self: auto;
  }

  .qr-section--with-lyrics .qr-wrapper {
    flex: 1 1 auto;
    max-height: none;
  }

  .lyrics-section {
    display: none;
  }

  .track-stack {
    flex: 0 0 auto;
  }

  .empty-state {
    padding: 1rem;
  }

  .empty-icon {
    font-size: 60px !important;
    width: 60px;
    height: 60px;
  }

  .empty-title {
    font-size: 1.25rem;
  }

  .empty-message {
    font-size: 0.875rem;
  }
}
</style>

<style>
/* .party-view-active is set by layouts/default/View.vue for the party route */
.content-section.party-view-active {
  overflow: hidden !important;
  display: flex;
  flex-direction: column;
  padding-bottom: 0 !important;
  /* bottom offset for overlays (here, "Powered by"): the page already ends at
     the player bar, so only the tailwind spacing-1 gap is left */
  --party-player-bottom: 4px;
  /* the player bar runs the full width here, so there is no edge to line up
     with and the overlay keeps its own gap from the side */
  --party-player-right: 4px;
}

.content-section--mobile.party-view-active {
  padding-bottom: 0 !important;
  /* the player card sits on the dock, whose surface shows a rim further above
     it, so the same gap is measured from there */
  --party-player-bottom: calc(
    var(--bottom-bars-height) + var(--mobile-dock-rim) + 4px
  );
  /* takes the floating player card's inset, so the two right edges line up. The
     device inset is left out: this positions inside the layout, which is padded
     by it already, unlike the fixed bars that have to add it themselves */
  --party-player-right: var(--mobile-player-inset-x);
}

.content-section--frameless.party-view-active {
  --party-player-bottom: 4px; /* no player bar; tw spacing-1 gap from screen edge */
  --party-player-right: 4px; /* nothing to line up with either */
}
</style>
