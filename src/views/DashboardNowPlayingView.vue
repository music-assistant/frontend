<template>
  <div
    class="now-playing-view"
    :class="{ 'cursor-pointer': onDevice }"
    :style="{ background: backgroundGradient }"
    @click="leave"
  >
    <!-- the click-anywhere and Escape exits are invisible to screen readers,
         so a touch user who relies on one needs a labelled control as well -->
    <Button
      v-if="onDevice"
      variant="ghost"
      size="icon-sm"
      class="absolute top-[max(1rem,2vh)] left-[max(1rem,2vw)] z-2"
      :aria-label="$t('close')"
      @click.stop="leave"
    >
      <X class="size-5" />
    </Button>
    <VisualizerCanvas
      v-if="visualizerActive && activeVisualizerType === 'milkdrop'"
      :preset="visualizerPresetPref"
      :blur="visualizerBlurPref"
      :opacity="visualizerOpacityPref"
      :player-id="store.activePlayer?.player_id"
      covered-when-fullscreen
    />
    <EqBarsCanvas
      v-else-if="visualizerActive"
      :blur="visualizerBlurPref"
      :opacity="visualizerOpacityPref"
      :player-id="store.activePlayer?.player_id"
      covered-when-fullscreen
    />
    <div v-if="!store.activePlayer" class="now-playing-empty">
      {{ $t("no_player") }}
    </div>
    <template v-else>
      <div class="now-playing-artwork">
        <img
          v-if="artworkUrl"
          :src="artworkUrl"
          :alt="$t('tooltip.artwork')"
          class="now-playing-artwork-image"
        />
        <div v-else class="now-playing-artwork-fallback">
          <PlayerIcon :icon="store.activePlayer.icon" :size="160" />
        </div>
      </div>

      <div class="now-playing-info">
        <div
          v-if="store.activePlayer.powered === false"
          class="now-playing-title"
        >
          {{ getPlayerDisplayName(store.activePlayer) }}
        </div>
        <template v-else>
          <MarqueeText :sync="marqueeSync" class="now-playing-title">
            {{
              store.activePlayer.current_media?.title ||
              getPlayerDisplayName(store.activePlayer)
            }}
          </MarqueeText>
          <!-- placeholder when no artist, so the artwork position stays fixed -->
          <MarqueeText :sync="marqueeSync" class="now-playing-subtitle">
            {{ store.activePlayer.current_media?.artist || " " }}
          </MarqueeText>
        </template>
      </div>

      <!-- seeking or switching the time display is not a way out -->
      <div class="now-playing-timeline" @click.stop>
        <PlayerTimeline
          :show-labels="true"
          :color="timelineColor"
          :waveform="waveformData"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import MarqueeText from "@/components/MarqueeText.vue";
import EqBarsCanvas from "@/components/EqBarsCanvas.vue";
import VisualizerCanvas from "@/components/VisualizerCanvas.vue";
import PlayerIcon from "@/components/PlayerIcon.vue";
import { Button } from "@/components/ui/button";
import { useActiveTrackWaveform } from "@/composables/useActiveTrackWaveform";
import { useDashboardPreferences } from "@/composables/useDashboardPreferences";
import { useEscapeBack } from "@/composables/useEscapeBack";
import { useVisualizer } from "@/composables/visualizer/useVisualizer";
import {
  DASHBOARD_SHOW_WAVEFORM,
  DASHBOARD_SHOW_WAVEFORM_DEFAULT,
} from "@/constants";
import { MarqueeTextSync } from "@/helpers/marquee_text_sync";
import { getPlayerDisplayName, resolvePlayer } from "@/helpers/players";
import {
  type ImageColorPalette,
  getMediaImageUrl,
  paletteFromServer,
} from "@/helpers/utils";
import PlayerTimeline from "@/layouts/default/PlayerOSD/PlayerTimeline.vue";
import { authManager } from "@/plugins/auth";
import { $t } from "@/plugins/i18n";
import router from "@/plugins/router";
import { store } from "@/plugins/store";
import { useColorMode } from "@vueuse/core";
import Color from "color";
import { X } from "@lucide/vue";
import { computed, onMounted, onUnmounted } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();

// Pin the active player to whichever one this dashboard was cast for.
onMounted(() => {
  const playerId = route.query.player;
  if (typeof playerId === "string" && playerId) {
    // an id the player had before a merge pins the player it was merged into
    store.activePlayerId = resolvePlayer(playerId)?.player_id ?? playerId;
  }
});

// Opened from the player on this device, rather than cast to a display or
// opened as a kiosk link (?frameless), the view hides the app's chrome while it
// is shown and leaves on Escape, the close button, or a click, back to the
// player it was opened from.
const onDevice =
  !authManager.isDashboardViewer?.() && route.query.frameless === undefined;
const framelessBefore = store.frameless;
// Only a leave this view itself asked for reopens the player it came from; an
// unmount for another reason, e.g. the command center navigating elsewhere,
// must not pop the player up over that destination.
let leftExplicitly = false;

const leave = () => {
  if (!onDevice) return;
  leftExplicitly = true;
  if (router.options.history.state.back) router.back();
  else void router.push("/");
};

// Escape already has a job while a dialog, menu or popover is open above this
// view, so useEscapeBack defers to those (and to an editable field) before
// leaving here.
useEscapeBack(leave, () => onDevice);

onMounted(() => {
  if (!onDevice) return;
  store.frameless = true;
  // Browser Forward can remount this view with the flag a previous visit's
  // leave() set, which would wrongly reserve Escape for a fullscreen player
  // that isn't actually covering this one and suspend the visualizer under it.
  store.showFullscreenPlayer = false;
});

onUnmounted(() => {
  if (!onDevice) return;
  store.frameless = framelessBefore;
  if (leftExplicitly) store.showFullscreenPlayer = true;
});

// Synced marquee scrolling for the title/artist, same as the fullscreen player.
const marqueeSync = new MarqueeTextSync();

// Profile → Dashboards decides, not the waveform setting of the ordinary UI;
// without the waveform the timeline is a plain progress bar.
const { dashboardPreference } = useDashboardPreferences();
const showWaveform = dashboardPreference(
  DASHBOARD_SHOW_WAVEFORM,
  DASHBOARD_SHOW_WAVEFORM_DEFAULT,
);
const { waveformBins: waveformData } = useActiveTrackWaveform({
  show: showWaveform,
});

const artworkUrl = computed(
  () => getMediaImageUrl(store.activePlayer?.current_media?.image_url) || null,
);

const {
  visualizerPresetPref,
  activeVisualizerType,
  visualizerBlurPref,
  visualizerOpacityPref,
  visualizerActive,
} = useVisualizer(() => store.activePlayer?.player_id, "now_playing");

const colorMode = useColorMode();
const isDark = computed(() => colorMode.value === "dark");

const colorPalette = computed<ImageColorPalette>(() =>
  paletteFromServer(store.activePlayer?.current_media?.palette),
);

const timelineColor = computed(() => (isDark.value ? "#ffffff" : "#000000"));

// Same gradient treatment as the fullscreen player background.
const backgroundGradient = computed(() => {
  const bgHex = isDark.value
    ? colorPalette.value.darkColor || "#000"
    : colorPalette.value.lightColor || "#fff";
  const bgColor = Color(bgHex);
  const topColor = bgColor.lighten(0.25);
  const bottomColor = bgColor.darken(0.25);
  return `linear-gradient(to bottom, ${topColor.hex()}, ${bottomColor.hex()})`;
});
</script>

<style scoped>
.now-playing-view {
  position: relative;
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3vh;
  /* Deeper bottom padding lifts the timeline clear of the screen edge. */
  padding: 5vh 5vw 9vh;
  box-sizing: border-box;
  color: var(--text-color, #fff);
}

/* Lift content above the visualizer layer (z-index 0). Tailwind's utilities
   carry !important (src/styles/style.css), so the close button's own
   `absolute`/`z-2` utilities still win over this. */
.now-playing-view > *:not(.visualizer-layer):not(.eqbars-layer) {
  position: relative;
  z-index: 1;
}

/* Keep the vh fallback in a separate rule: the minifier collapses duplicate
   declarations, which would drop it and leave Android TV without a height. */
@supports (height: 100dvh) {
  .now-playing-view {
    height: 100dvh;
  }
}

.now-playing-empty {
  font-size: 1.5rem;
  opacity: 0.7;
}

/* The row hugs the artwork rather than growing, so the leftover height is
   shared with the auto margins below instead of pooling under the artwork. */
.now-playing-artwork {
  flex: 0 0 auto;
  margin-top: auto;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.now-playing-artwork-image {
  /* flex-basis auto with no shrink: the square must never be squashed to fit */
  flex: 0 0 auto;
  width: min(52vh, 85vw);
  height: min(52vh, 85vw);
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
}

.now-playing-artwork-fallback {
  flex: 0 0 auto;
  width: min(52vh, 85vw);
  height: min(52vh, 85vw);
  aspect-ratio: 1;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.08);
}

.now-playing-info {
  flex: 0 0 auto;
  /* Centres the text between the artwork and the timeline. */
  margin-block: auto;
  width: 100%;
  max-width: 900px;
  text-align: center;
  overflow: hidden;
}

/* A Nest Hub (1024x600) and a Chromecast on a TV (1280x720) report almost the
   same viewport, so the steep slope plus a cap that bites around 1070px is what
   lets the Hub catch up without the TV growing much. */
.now-playing-title {
  font-size: clamp(1.25rem, 3vw, 2rem);
  font-weight: 600;
}

.now-playing-subtitle {
  font-size: clamp(1rem, 2.2vw, 1.5rem);
  opacity: 0.8;
  margin-top: 0.25rem;
}

.now-playing-timeline {
  flex: 0 0 auto;
  width: 100%;
  max-width: 900px;
}

/* The timeline's elapsed/total labels come from a shared Vuetify caption class;
   scale them here only, so the rest of the app keeps its 12px captions. */
.now-playing-timeline :deep(.text-caption) {
  font-size: clamp(0.75rem, 1.3vw, 0.9375rem);
}
</style>
