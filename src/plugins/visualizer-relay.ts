/**
 * Client for the MilkDrop Visualizer plugin's relay endpoint.
 *
 * The relay (provided by the `milkdrop_visualizer` server plugin) taps the
 * audio the server already decodes for the player's playback and streams
 * timestamped waveform (and beat) frames over a plain WebSocket. This client
 * keeps a clock sync against the server, buffers frames in a FrameScheduler,
 * and exposes a pull API for the render loop. Connection plumbing (auth,
 * time sync, reconnect) lives in TimedRelayClient.
 */

import { parseVisualizerBinary } from "@/helpers/visualizer/binaryFrames";
import { FrameScheduler } from "@/helpers/visualizer/frameScheduler";
import { isVisualizerSupported } from "@/composables/visualizer/useVisualizerEngine";
import api from "@/plugins/api";
import { authManager } from "@/plugins/auth";
import {
  TimedRelayClient,
  type RelayMessage,
  type RelayState,
  type TimedRelayCallbacks,
} from "@/plugins/relay-client";
import router from "@/plugins/router";
import { store } from "@/plugins/store";

const N_SAMPLES = 1024; // matches butterchurn's fixed internal buffers

export type { RelayState };

// color@v1 fields (see aiosendspin.models.color.SessionUpdateColor).
const COLOR_PALETTE_FIELDS = [
  "background_dark",
  "background_light",
  "primary",
  "accent",
  "on_dark",
  "on_light",
] as const;
export type ColorPaletteField = (typeof COLOR_PALETTE_FIELDS)[number];
export type ColorPalette = Partial<
  Record<ColorPaletteField, [number, number, number] | null>
>;

// Palette entries come off the wire; only a numeric 3-tuple may pass as one.
const isRgbTuple = (value: unknown): value is [number, number, number] =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((channel) => Number.isFinite(channel));

export interface VisualizerRelayCallbacks extends TimedRelayCallbacks {
  onDownbeat?: (timestampUs: number) => void;
  // Fired with the full merged palette, not just what changed.
  onColor?: (palette: ColorPalette) => void;
}

/**
 * Whether the MilkDrop Visualizer server plugin is loaded and available.
 */
export function visualizerProviderAvailable(): boolean {
  return store.enabledPlugins.has("milkdrop_visualizer");
}

/**
 * Whether this session can actually render the visualizer.
 *
 * The plugin being available is not enough: the canvas needs WebGL2, and a
 * remote (WebRTC) session cannot reach the relay route at all. Views gate their
 * "visualizer is on" state on this so the dark-palette / album-art-swap styling
 * is never applied over a canvas that stays transparent.
 */
export function visualizerCanRender(): boolean {
  if (api.isRemoteConnection.value) return false;
  return isVisualizerSupported();
}

// The dashboard id the server put in the launched url. Reports carry it so a
// server with several displays can tell whose report it is logging.
function reportingDashboardId(): string | undefined {
  const value = router.currentRoute.value.query.dashboard_id;
  return typeof value === "string" ? value : undefined;
}

let capabilityReported = false;

/**
 * Report this display's render capabilities to the server, once per page load.
 *
 * Cast and TV receivers vary wildly in graphics support and have no reachable
 * console; the server logs this report so it is knowable which devices can
 * render MilkDrop and which cannot. Sent over the main API socket, so a
 * display that cannot render (and thus never opens a relay connection) still
 * gets its probe result recorded.
 *
 * :param renderer: Which renderer the display ended up with.
 * :param gpu: What the GL context reports it draws with.
 * :param error: Why the engine failed to start, if it did.
 */
export async function reportVisualizerCapability(
  renderer: "butterchurn" | "none",
  gpu?: string,
  error?: string,
): Promise<void> {
  if (capabilityReported || !authManager.isDashboardViewer()) return;
  capabilityReported = true;
  try {
    await api.sendCommand(
      "milkdrop_visualizer/report_capability",
      {
        webgl2: isVisualizerSupported(),
        renderer,
        user_agent: navigator.userAgent,
        gpu,
        error,
        dashboard_id: reportingDashboardId(),
      },
      // a failing report would otherwise toast on a display nobody can reach
      { suppressGlobalError: true },
    );
  } catch (reportError) {
    console.warn("[visualizer] could not report capability:", reportError);
  }
}

export class VisualizerRelayClient extends TimedRelayClient {
  readonly scheduler = new FrameScheduler();
  private beatTimers = new Set<number>();
  private pendingBeats: number[] = [];
  private colorPalette: ColorPalette = {};

  constructor(callbacks: VisualizerRelayCallbacks = {}, playerQuery?: string) {
    super(callbacks, playerQuery, {
      route: "milkdrop_visualizer",
      logTag: "[visualizer]",
      binary: true,
      goodbyePayload: { reason: "user_request" },
    });
  }

  private get visualizerCallbacks(): VisualizerRelayCallbacks {
    return this.callbacks as VisualizerRelayCallbacks;
  }

  /**
   * The waveform frame that belongs to "now", or null while unsynchronized
   * or starved. Call once per animation tick.
   */
  currentFrame(): Uint8Array | null {
    const offset = this.clock.offsetUs;
    if (offset === null) return null;
    const serverNowUs = this.clientNowUs() + offset;
    return this.scheduler.pickAt(serverNowUs)?.samples ?? null;
  }

  protected resetConnectionState(): void {
    this.clearBeatTimers();
    this.scheduler.clear();
    // No onColor: the canvas keeps its palette across a reconnect on purpose.
    this.colorPalette = {};
  }

  protected handleMessage(message: RelayMessage): void {
    const payload = message.payload;
    if (
      message.type === "color" &&
      typeof payload === "object" &&
      payload !== null &&
      !Array.isArray(payload)
    ) {
      // Merge known fields only; the payload is unvalidated wire data, so it
      // has to be an object before `in` may be used on it at all, and a
      // malformed value becomes null so onColor honours the palette type.
      const merged: ColorPalette = { ...this.colorPalette };
      for (const field of COLOR_PALETTE_FIELDS) {
        if (!(field in payload)) continue;
        const value = payload[field];
        merged[field] = isRgbTuple(value) ? value : null;
      }
      this.colorPalette = merged;
      this.visualizerCallbacks.onColor?.(merged);
    } else if (message.type === "stream/start") {
      this.setState("streaming");
    } else if (
      message.type === "stream/clear" ||
      message.type === "stream/end"
    ) {
      // Color is not reset here: stream/clear also fires on a plain seek.
      this.scheduler.clear();
      this.clearBeatTimers();
    }
  }

  protected handleBinary(data: unknown): void {
    const frame = parseVisualizerBinary(data as ArrayBuffer, N_SAMPLES);
    if (!frame) return;
    if (frame.kind === "waveform") {
      this.scheduler.push({
        timestampUs: frame.timestampUs,
        samples: frame.samples,
      });
      this.setState("streaming");
    } else if (frame.isDownbeat) {
      this.scheduleDownbeat(frame.timestampUs);
    }
  }

  protected onTimeSample(): void {
    // Beat schedules often arrive before the first time-sync sample; flush
    // what was held once the clock is available.
    if (this.pendingBeats.length === 0) return;
    const pending = this.pendingBeats;
    this.pendingBeats = [];
    for (const ts of pending) this.scheduleDownbeat(ts);
  }

  // Beat frames carry SCHEDULED timestamps (the server pushes a whole
  // track's beat schedule ahead of time); fire the callback at each beat's
  // translated local time, not on arrival.
  private scheduleDownbeat(timestampUs: number): void {
    if (!this.visualizerCallbacks.onDownbeat) return;
    const offset = this.clock.offsetUs;
    if (offset === null) {
      // Schedule bursts often arrive before the first time-sync sample;
      // hold them until the clock is available.
      this.pendingBeats.push(timestampUs);
      return;
    }
    const delayMs = (timestampUs - (this.clientNowUs() + offset)) / 1000;
    if (delayMs < -500) return; // already in the past
    const timer = window.setTimeout(
      () => {
        this.beatTimers.delete(timer);
        this.visualizerCallbacks.onDownbeat?.(timestampUs);
      },
      Math.max(0, delayMs),
    );
    this.beatTimers.add(timer);
  }

  private clearBeatTimers(): void {
    for (const timer of this.beatTimers) clearTimeout(timer);
    this.beatTimers.clear();
    this.pendingBeats = [];
  }
}
