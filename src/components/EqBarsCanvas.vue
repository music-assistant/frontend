<!--
  EQ bars visualizer layer (ma_eq_bars plugin).

  Same presentation contract as VisualizerCanvas: renders behind the view
  content (absolute, z-index 0, no pointer events), fed by the ma_eq_bars
  relay over WebSocket. The renderer draws Canvas 2D bouncing bars with peak
  hold; a subtle scrim keeps overlaid text legible. Renders nothing
  (transparent) while disconnected, so the regular gradient background
  underneath stays visible. Pausing or stopping the player winds the bars down
  and suspends the render loop.
-->
<template>
  <div class="eqbars-layer" aria-hidden="true" :style="layerStyle">
    <div class="eqbars-layer__stack">
      <canvas
        ref="canvasRef"
        class="eqbars-layer__canvas"
        :style="canvasStyle"
      ></canvas>
    </div>
    <div v-if="streaming" class="eqbars-layer__scrim" :style="scrimStyle"></div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useEqBarsRenderer } from "@/composables/visualizer/useEqBarsRenderer";
import {
  VISUALIZER_BLUR_DEFAULT,
  VISUALIZER_OPACITY_DEFAULT,
} from "@/composables/visualizer/state";
import api from "@/plugins/api";
import { PlaybackState } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";

// Settle time before winding down: track changes and buffer stalls drop a
// player out of "playing" for a moment, and halting on those reads as a stutter.
const PAUSE_SETTLE_MS = 1000;
const PAUSED_OPACITY = 0;
const WIND_DOWN_MS = 1500;
const ATTACK_MS = 1000;

const props = withDefaults(
  defineProps<{
    // blur radius in px, 0 = off
    blur?: number;
    // visualizer opacity 0-100; below 100 the background gradient blends through
    opacity?: number;
    // MA player id to visualize. Empty means the hosting view has not resolved
    // its player yet: no relay connection is made until it does.
    playerId?: string;
    // Suspend while another view covers this one (e.g. the fullscreen player
    // opened on top of a dashboard), so only one renderer runs at a time.
    coveredWhenFullscreen?: boolean;
  }>(),
  {
    blur: VISUALIZER_BLUR_DEFAULT,
    opacity: VISUALIZER_OPACITY_DEFAULT,
    playerId: "",
    coveredWhenFullscreen: false,
  },
);

const canvasRef = ref<HTMLCanvasElement>();
const covered = computed(
  () => props.coveredWhenFullscreen && store.showFullscreenPlayer,
);

const playbackPaused = computed(() => {
  const player = props.playerId ? api.players?.[props.playerId] : undefined;
  return !!player && player.playback_state !== PlaybackState.PLAYING;
});

// Debounce the pause signal: track changes and buffer stalls drop a player
// out of "playing" for a moment, and halting on those reads as a stutter.
const pausedSettled = ref(false);
let settleTimer: number | null = null;
watch(
  playbackPaused,
  (isPaused) => {
    if (settleTimer !== null) clearTimeout(settleTimer);
    settleTimer = window.setTimeout(
      () => {
        pausedSettled.value = isPaused;
      },
      isPaused ? PAUSE_SETTLE_MS : 0,
    );
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  if (settleTimer !== null) clearTimeout(settleTimer);
});

const { streaming, faded } = useEqBarsRenderer({
  canvas: canvasRef,
  playerId: () => props.playerId,
  covered: () => covered.value,
  paused: () => pausedSettled.value,
});

const canvasStyle = computed(() => ({
  filter: props.blur > 0 ? `blur(${props.blur}px)` : undefined,
  // Oversize slightly when blurred so the edge vignette stays off-screen.
  transform: props.blur > 0 ? "scale(1.12)" : undefined,
  opacity: props.opacity < 100 ? String(props.opacity / 100) : undefined,
}));

const scrimStyle = computed(() => ({
  opacity: String(props.opacity / 100),
}));

const layerStyle = computed(() => ({
  opacity: faded.value ? String(PAUSED_OPACITY) : "1",
  transition: faded.value
    ? `opacity ${WIND_DOWN_MS}ms ease-out`
    : `opacity ${ATTACK_MS}ms ease-in`,
}));
</script>

<style scoped>
.eqbars-layer {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}

.eqbars-layer__stack {
  position: absolute;
  inset: 0;
}

.eqbars-layer__canvas {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.eqbars-layer__scrim {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.25);
}
</style>
