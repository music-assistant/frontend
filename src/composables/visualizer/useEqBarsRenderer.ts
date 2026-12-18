/**
 * EQ bars render engine: a Canvas 2D layer fed by the ma_eq_bars relay's
 * timestamped band frames. Runs a requestAnimationFrame loop that asks the
 * relay "which bands belong to now", smooths them (fast attack, slow decay),
 * holds a decaying peak per bar, and draws classic bouncing equalizer bars.
 * Pausing the player winds the bars down to silence and suspends the loop.
 */

import { onBeforeUnmount, ref, watch, type Ref } from "vue";
import {
  EqBarsRelayClient,
  type EqBarsRelayState,
} from "@/plugins/eqbars-relay";

// A frame older than this means the tap is starved (idle player, read-ahead);
// the bars wind down instead of freezing on stale levels.
const STARVATION_MS = 300;
// Per-tick smoothing: how much of the gap to the target level a bar closes.
const ATTACK = 0.55;
const DECAY = 0.12;
// Peak caps sit above the bar by this fraction of full scale, and fall at
// this rate per second.
const PEAK_HOLD_FRACTION = 0.04;
const PEAK_FALL_PER_SEC = 0.35;
// Wind-down time when playback pauses, matching the MilkDrop layer fade.
const WIND_DOWN_MS = 1500;
// Gamma on incoming levels: quiet content sits at ~0.05 amplitude, and a
// sub-1 exponent lifts it to a visible height while loud content still peaks.
const LEVEL_GAMMA = 0.6;
const DEFAULT_BARS = 32;
// Cap the drawing buffer so a 4K TV does not allocate a giant canvas.
const MAX_BUFFER_PIXELS = 2560;

export interface EqBarsRendererOptions {
  canvas: Ref<HTMLCanvasElement | undefined>;
  playerId: () => string;
  covered: () => boolean;
  paused: () => boolean;
}

export function useEqBarsRenderer(options: EqBarsRendererOptions) {
  const streaming = ref(false);
  const faded = ref(false);

  let relay: EqBarsRelayClient | null = null;
  let rafId: number | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let themeObserver: MutationObserver | null = null;
  let displayed: number[] = [];
  let peaks: number[] = [];
  let lastLevels: number[] | null = null;
  let lastFrameAt = 0;
  let windDownStart: number | null = null;
  let running = false;
  const colors: [string, string] = ["#888888", "#cccccc"];

  const setState = (state: EqBarsRelayState) => {
    streaming.value = state === "streaming";
  };

  const refreshColors = () => {
    const style = getComputedStyle(document.documentElement);
    const primary = style.getPropertyValue("--primary").trim();
    const accent = style.getPropertyValue("--accent").trim();
    if (primary) colors[0] = primary;
    if (accent) colors[1] = accent;
  };

  const resize = () => {
    const canvas = options.canvas.value;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(
      1,
      MAX_BUFFER_PIXELS / Math.max(1, rect.width * dpr),
    );
    canvas.width = Math.max(1, Math.round(rect.width * dpr * scale));
    canvas.height = Math.max(1, Math.round(rect.height * dpr * scale));
  };

  const ensureBarArrays = (bands: number) => {
    if (displayed.length === bands) return;
    displayed = Array.from({ length: bands }, () => 0);
    peaks = Array.from({ length: bands }, () => 0);
  };

  const draw = (nowMs: number) => {
    const canvas = options.canvas.value;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const bands = displayed.length || DEFAULT_BARS;
    ensureBarArrays(bands);
    // pickAt consumes frames, so most ticks return null; draw holds the last
    // levels while the stream stays fresh, and starved winds the bars down
    // once no new frame has arrived for STARVATION_MS.
    const levels = relay?.currentLevels() ?? null;
    if (levels) {
      lastLevels = levels;
      lastFrameAt = nowMs;
    }
    const starved = nowMs - lastFrameAt > STARVATION_MS;

    for (let i = 0; i < bands; i++) {
      const target =
        !starved && lastLevels && i < lastLevels.length
          ? Math.pow(lastLevels[i], LEVEL_GAMMA)
          : 0;
      const rate = target > displayed[i] ? ATTACK : DECAY;
      displayed[i] += (target - displayed[i]) * rate;
      if (displayed[i] > peaks[i]) {
        peaks[i] = displayed[i] + PEAK_HOLD_FRACTION;
      } else {
        peaks[i] = Math.max(displayed[i], peaks[i] - PEAK_FALL_PER_SEC / 60);
      }
    }

    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    const gap = Math.max(1, Math.round(width / bands / 8));
    const barWidth = (width - gap * (bands + 1)) / bands;
    const gradient = ctx.createLinearGradient(0, height, 0, 0);
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(1, colors[1]);
    ctx.fillStyle = gradient;
    for (let i = 0; i < bands; i++) {
      const x = gap + i * (barWidth + gap);
      const barHeight = Math.max(0, Math.min(1, displayed[i])) * height;
      const peakY = height - Math.max(0, Math.min(1, peaks[i])) * height;
      if (barHeight > 0) {
        ctx.fillRect(x, height - barHeight, barWidth, barHeight);
      }
      // peak cap line
      ctx.fillRect(x, peakY, barWidth, Math.max(1, height * 0.008));
    }
  };

  const tick = (nowMs: number) => {
    if (!running) return;
    rafId = requestAnimationFrame(tick);
    if (options.covered()) return;
    if (options.paused()) {
      if (windDownStart === null) windDownStart = nowMs;
      const progress = Math.min(1, (nowMs - windDownStart) / WIND_DOWN_MS);
      faded.value = progress >= 1;
      if (progress >= 1) {
        running = false;
        return;
      }
      // wind all bars toward zero
      const factor = 1 - 0.2 * progress;
      for (let i = 0; i < displayed.length; i++) {
        displayed[i] *= factor;
        peaks[i] = Math.min(peaks[i], displayed[i]);
      }
    } else {
      windDownStart = null;
      faded.value = false;
    }
    draw(nowMs);
  };

  const start = () => {
    if (running) return;
    running = true;
    windDownStart = null;
    rafId = requestAnimationFrame(tick);
  };

  const stopLoop = () => {
    running = false;
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
  };

  const connect = (playerId: string) => {
    relay = new EqBarsRelayClient(
      {
        onState: setState,
        onStreamStart: (info) => ensureBarArrays(info.bands),
      },
      playerId,
    );
    relay.connect();
    start();
  };

  const disconnect = () => {
    stopLoop();
    relay?.close();
    relay = null;
    streaming.value = false;
    faded.value = false;
    displayed = [];
    peaks = [];
    lastLevels = null;
    lastFrameAt = 0;
  };

  // The wind-down stops the rAF loop; resume must restart it or the bars stay
  // invisible until the view remounts. start() is a no-op while running.
  watch(
    () => options.paused(),
    (isPaused) => {
      if (!isPaused && relay) start();
    },
  );

  // (Re)connect when the host view resolves a (different) player; an empty id
  // means no player yet, so no relay connection is made until there is one.
  watch(
    () => options.playerId(),
    (playerId, previous) => {
      if (playerId === previous) return;
      disconnect();
      if (playerId) connect(playerId);
    },
    { immediate: true },
  );

  // Size the buffer to the element and keep it sized; recolor on theme change.
  watch(
    options.canvas,
    (canvas) => {
      resizeObserver?.disconnect();
      resizeObserver = null;
      if (canvas && typeof ResizeObserver !== "undefined") {
        resize();
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(canvas);
      }
    },
    { immediate: true },
  );
  refreshColors();
  themeObserver = new MutationObserver(refreshColors);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "style"],
  });

  onBeforeUnmount(() => {
    resizeObserver?.disconnect();
    themeObserver?.disconnect();
    disconnect();
  });

  return { streaming, faded };
}
