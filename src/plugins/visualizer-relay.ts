/**
 * Client for the server's visualizer relay.
 *
 * The relay taps the audio the server already decodes for the player's playback
 * and streams timestamped frames of it (waveform, spectrum, loudness, peaks and
 * beats) and what it knows of the whole track over a plain WebSocket, or over a
 * data channel the server bridges to it in a remote (WebRTC) session. This
 * client keeps a clock sync against the server, buffers frames in a
 * FrameScheduler, and exposes a pull API for the render loop.
 */

import { ref, watch, type WatchStopHandle } from "vue";
import {
  parseVisualizerBinary,
  type VisualizerBinaryFrame,
} from "@/helpers/visualizer/binaryFrames";
import { FrameScheduler } from "@/helpers/visualizer/frameScheduler";
import { ClockSync, computeTimeSample } from "@/helpers/visualizer/timeSync";
import { parseTrackInfo, type TrackInfo } from "@/helpers/visualizer/trackInfo";
import { isVisualizerSupported } from "@/composables/visualizer/useVisualizerEngine";
import api, { ConnectionState } from "@/plugins/api";
import { authManager } from "@/plugins/auth";
import {
  type ChannelSocket,
  SOCKET_OPEN,
  wrapDataChannel,
} from "@/plugins/remote/data-channel-socket";
import router from "@/plugins/router";
import { store } from "@/plugins/store";

const N_SAMPLES = 1024; // matches butterchurn's fixed internal buffers
// The beats of a whole track arrive at once, for tracks of up to half an hour;
// the other frames arrive a few seconds before they are due.
const FRAME_CAPACITY = 8192;
// Frames later than this are skipped, so they never come in a burst after the
// render loop stood still.
const MAX_LATE_US = 100_000;
const RECONNECT_DELAY_MS = 3000;
const TIME_SYNC_BURST = 8;
const TIME_SYNC_BURST_INTERVAL_MS = 250;
const TIME_SYNC_INTERVAL_MS = 5000;
// Close code the relay uses to reject authentication (mirrors the Sendspin proxy).
const AUTH_FAILED_CODE = 4001;
// The server bridges channels with this label prefix to the relay route; the
// suffix is unique per open, so a new channel never collides with one closing.
const CHANNEL_LABEL_PREFIX = "ws:visualizer:";
const CHANNEL_ID_BYTES = 16;

/** What a client can ask the relay for. */
export const VISUALIZER_TYPES = [
  "waveform",
  "spectrum",
  "loudness",
  "peak",
  "beat",
  "color",
  "track",
] as const;
export type VisualizerType = (typeof VISUALIZER_TYPES)[number];
export const DEFAULT_VISUALIZER_TYPES: readonly VisualizerType[] = [
  "waveform",
  "beat",
  "color",
];

export type RelayState = "connecting" | "streaming" | "waiting" | "closed";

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

export interface VisualizerRelayCallbacks {
  onState?: (state: RelayState) => void;
  // Fired at each downbeat; without it, beats come with the other due frames.
  onDownbeat?: (timestampUs: number) => void;
  // Fired with the full merged palette, not just what changed.
  onColor?: (palette: ColorPalette) => void;
  // Fired when a timeline starts, and again when more gets known of what plays
  // or its start moves. Each takes the place of the one before.
  onTrack?: (track: TrackInfo) => void;
  // Fired when playback starts on a new timeline, with the sample rate of its
  // waveform, and with null when it ends or the connection drops. Frames
  // received before it are gone.
  onStream?: (sampleRate: number | null) => void;
  // Fired when the server refused the channel of a remote session. The client
  // tries again in the next session.
  onRefused?: () => void;
}

function relayUrl(
  types: readonly VisualizerType[],
  playerQuery?: string,
): string {
  const baseUrl = api.baseUrl;
  if (!baseUrl) return "";
  const wsScheme = baseUrl.startsWith("https") ? "wss" : "ws";
  const host = baseUrl.replace(/^https?:\/\//, "");
  const player = playerQuery
    ? `&player=${encodeURIComponent(playerQuery)}`
    : "";
  return `${wsScheme}://${host}/visualizer?types=${types.join(",")}${player}`;
}

// Set when the server refused MilkDrop's relay channel; cleared by the next API
// session.
const relayRefused = ref(false);
let stopRefusalReset: WatchStopHandle | null = null;

/**
 * Whether the MilkDrop Visualizer server plugin is loaded and available.
 */
export function visualizerProviderAvailable(): boolean {
  return store.enabledPlugins.has("milkdrop_visualizer");
}

/**
 * Whether this session can actually render the visualizer.
 *
 * The plugin being available is not enough: the canvas needs WebGL2, and the
 * server must accept the relay channel of a remote session. Views gate their
 * "visualizer is on" state on this so the dark-palette / album-art-swap styling
 * is never applied over a canvas that stays transparent.
 */
export function visualizerCanRender(): boolean {
  return isVisualizerSupported() && !relayRefused.value;
}

/**
 * Have the views drop the canvas and its styling until the next API session, as
 * the server refused MilkDrop's relay channel in this one.
 */
export function markRelayRefused(): void {
  relayRefused.value = true;
  if (stopRefusalReset) return;
  stopRefusalReset = watch(
    () => api.state.value,
    (state, previous) => {
      if (state !== ConnectionState.INITIALIZED || previous === state) return;
      stopRefusalReset?.();
      stopRefusalReset = null;
      relayRefused.value = false;
    },
  );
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

export class VisualizerRelayClient {
  readonly scheduler = new FrameScheduler<VisualizerBinaryFrame>(
    FRAME_CAPACITY,
  );
  private clock = new ClockSync();
  private ws: ChannelSocket | null = null;
  // Invalidates a data channel still opening when its session or client ends.
  private openAttempt = 0;
  private authenticated = false;
  private sessionWatch: WatchStopHandle | null = null;
  private closed = false;
  private reconnectTimer: number | null = null;
  private timeSyncTimer: number | null = null;
  private beatTimers = new Set<number>();
  private pendingBeats: number[] = [];
  private state: RelayState = "connecting";
  private colorPalette: ColorPalette = {};

  constructor(
    private readonly callbacks: VisualizerRelayCallbacks = {},
    private readonly playerQuery?: string,
    private readonly types: readonly VisualizerType[] = DEFAULT_VISUALIZER_TYPES,
  ) {}

  connect(): void {
    this.closed = false;
    if (api.isRemoteConnection.value) this.watchSessions();
    this.openSocket();
  }

  /**
   * The waveform frame that belongs to "now", or null while unsynchronized
   * or starved. Call once per animation tick.
   */
  currentFrame(): Uint8Array | null {
    const serverNowUs = this.serverNowUs();
    if (serverNowUs === null) return null;
    const frame = this.scheduler.pickAt(serverNowUs);
    return frame?.kind === "waveform" ? frame.samples : null;
  }

  /**
   * Every frame that became due since the last call, oldest first; none while
   * unsynchronized. For a render loop that needs them all, instead of
   * currentFrame.
   */
  dueFrames(): VisualizerBinaryFrame[] {
    const serverNowUs = this.serverNowUs();
    if (serverNowUs === null) return [];
    return this.scheduler.takeDue(serverNowUs, MAX_LATE_US);
  }

  /**
   * How many seconds ago a moment on the server's clock was, negative for one
   * that is still to come. Null while unsynchronized.
   */
  secondsSince(timestampUs: number): number | null {
    const serverNowUs = this.serverNowUs();
    return serverNowUs === null
      ? null
      : (serverNowUs - timestampUs) / 1_000_000;
  }

  /** Whether the client is connected and knows the server's clock. */
  get synchronized(): boolean {
    return this.clock.synchronized;
  }

  close(): void {
    this.closed = true;
    this.openAttempt += 1;
    this.stopSessionWatch();
    this.clearTimers();
    this.clearBeatTimers();
    if (this.ws && this.ws.readyState === SOCKET_OPEN) {
      this.ws.send(
        JSON.stringify({
          type: "client/goodbye",
          payload: { reason: "user_request" },
        }),
      );
    }
    this.ws?.close();
    this.ws = null;
    this.scheduler.clear();
    this.setState("closed");
  }

  private clientNowUs(): number {
    return Math.round(performance.now() * 1000);
  }

  private serverNowUs(): number | null {
    const offset = this.clock.offsetUs;
    return offset === null ? null : this.clientNowUs() + offset;
  }

  private setState(state: RelayState): void {
    if (state === this.state) return;
    this.state = state;
    this.callbacks.onState?.(state);
  }

  private openSocket(): void {
    if (api.isRemoteConnection.value) {
      void this.openChannel();
      return;
    }
    const url = relayUrl(this.types, this.playerQuery);
    if (!url) {
      this.scheduleReconnect();
      return;
    }
    this.setState("connecting");
    const ws = new WebSocket(url);
    ws.binaryType = "arraybuffer";
    this.attach(ws, false);

    ws.onopen = () => {
      // Ingress sessions are authenticated by Home Assistant via headers;
      // everything else must send the session token first and wait for
      // auth_ok before the relay will serve frames.
      if (store.isIngressSession) {
        this.startTimeSync(ws);
        return;
      }
      ws.send(JSON.stringify({ type: "auth", token: authManager.getToken() }));
    };
  }

  private async openChannel(): Promise<void> {
    // The server only accepts the channel once the API session has signed in;
    // the session watch opens it then.
    if (api.state.value !== ConnectionState.INITIALIZED) {
      this.setState("waiting");
      return;
    }
    this.setState("connecting");
    const attempt = ++this.openAttempt;
    const channel = await api.openDataChannel(
      `${CHANNEL_LABEL_PREFIX}${channelId()}`,
    );
    if (attempt !== this.openAttempt) {
      // the client closed or a new session started while the channel was opening
      channel?.close();
      return;
    }
    if (!channel) {
      this.refused();
      return;
    }
    const socket = wrapDataChannel(channel);
    this.attach(socket, true);
    // No URL to carry the player and the types here, so the auth message does.
    socket.send(
      JSON.stringify({
        type: "auth",
        token: authManager.getToken(),
        player: this.playerQuery,
        types: this.types,
      }),
    );
  }

  private attach(socket: ChannelSocket, overChannel: boolean): void {
    this.ws = socket;
    this.authenticated = false;
    socket.onmessage = (event) => this.handleMessage(event);
    socket.onclose = (event) => {
      // a data channel reports an error and then its close
      if (this.ws !== socket) return;
      this.ws = null;
      this.resetStream();
      if (this.closed) return;
      if (event.code === AUTH_FAILED_CODE) {
        console.warn("[visualizer] relay authentication rejected");
        this.closed = true;
        this.setState("closed");
        return;
      }
      // A data channel carries no close code, so one that closes before
      // auth_ok was refused (no relay, or authentication failed).
      if (overChannel && !this.authenticated) {
        this.refused();
        return;
      }
      this.setState("waiting");
      this.scheduleReconnect();
    };
  }

  // Retrying on the same session only gets refused again.
  private refused(): void {
    console.warn("[visualizer] relay channel refused");
    this.setState("closed");
    this.callbacks.onRefused?.();
  }

  // Every new API session gets a fresh channel: one from an earlier session is
  // dead, and one refused there may be accepted now.
  private watchSessions(): void {
    this.sessionWatch = watch(
      () => api.state.value,
      (state, previous) => {
        if (state !== ConnectionState.INITIALIZED || previous === state) return;
        if (this.closed) return;
        this.openAttempt += 1;
        const stale = this.ws;
        this.ws = null;
        stale?.close();
        this.resetStream();
        this.openSocket();
      },
    );
  }

  private stopSessionWatch(): void {
    this.sessionWatch?.();
    this.sessionWatch = null;
  }

  private resetStream(): void {
    this.clearTimers();
    this.clearBeatTimers();
    this.clock.clear();
    this.scheduler.clear();
    // No onColor: the canvas keeps its palette across a reconnect on purpose.
    this.colorPalette = {};
    this.callbacks.onStream?.(null);
  }

  private handleMessage(event: MessageEvent): void {
    if (typeof event.data === "string") {
      let message: {
        type?: string;
        message?: string;
        payload?: Record<string, unknown>;
      };
      try {
        message = JSON.parse(event.data);
      } catch {
        console.warn("[visualizer] ignoring malformed relay message");
        return;
      }
      if (message.type === "auth_ok") {
        this.authenticated = true;
        if (this.ws) this.startTimeSync(this.ws);
      } else if (
        message.type === "color" &&
        typeof message.payload === "object" &&
        message.payload !== null &&
        !Array.isArray(message.payload)
      ) {
        // Merge known fields only; the payload is unvalidated wire data, so it
        // has to be an object before `in` may be used on it at all, and a
        // malformed value becomes null so onColor honours the palette type.
        const payload = message.payload as Record<string, unknown>;
        const merged: ColorPalette = { ...this.colorPalette };
        for (const field of COLOR_PALETTE_FIELDS) {
          if (!(field in payload)) continue;
          const value = payload[field];
          merged[field] = isRgbTuple(value) ? value : null;
        }
        this.colorPalette = merged;
        this.callbacks.onColor?.(merged);
      } else if (message.type === "track" && message.payload) {
        this.callbacks.onTrack?.(parseTrackInfo(message.payload));
      } else if (message.type === "server/time" && message.payload) {
        const p = message.payload as Record<string, number>;
        // A missing/non-numeric field would produce a NaN sample, which
        // ClockSync's lowest-delay compare can keep as "best" for the whole
        // sliding window — stalling sync for minutes.
        if (
          !Number.isFinite(p.client_transmitted) ||
          !Number.isFinite(p.server_received) ||
          !Number.isFinite(p.server_transmitted)
        ) {
          console.warn("[visualizer] ignoring malformed time sync payload");
          return;
        }
        this.clock.addSample(
          computeTimeSample(
            p.client_transmitted,
            p.server_received,
            p.server_transmitted,
            this.clientNowUs(),
          ),
        );
        if (this.pendingBeats.length > 0) {
          const pending = this.pendingBeats;
          this.pendingBeats = [];
          for (const ts of pending) this.scheduleDownbeat(ts);
        }
      } else if (message.type === "stream/start") {
        this.setState("streaming");
      } else if (
        message.type === "stream/clear" ||
        message.type === "stream/end"
      ) {
        // Color is not reset here: stream/clear also fires on a plain seek.
        this.scheduler.clear();
        this.clearBeatTimers();
        this.callbacks.onStream?.(
          message.type === "stream/clear"
            ? (message.payload?.sample_rate as number)
            : null,
        );
      } else if (message.type === "error") {
        console.warn("[visualizer] relay error:", message.message);
        this.setState("waiting");
      }
      return;
    }
    const frame = parseVisualizerBinary(event.data as ArrayBuffer, N_SAMPLES);
    if (!frame) return;
    if (frame.kind === "beat" && this.callbacks.onDownbeat) {
      if (frame.isDownbeat) this.scheduleDownbeat(frame.timestampUs);
      return;
    }
    this.scheduler.push(frame);
    this.setState("streaming");
  }

  private startTimeSync(ws: ChannelSocket): void {
    let burst = 0;
    const sendPing = () => {
      if (ws.readyState !== SOCKET_OPEN) return;
      ws.send(
        JSON.stringify({
          type: "client/time",
          payload: { client_transmitted: this.clientNowUs() },
        }),
      );
    };
    this.timeSyncTimer = window.setInterval(() => {
      sendPing();
      burst += 1;
      if (burst >= TIME_SYNC_BURST && this.timeSyncTimer !== null) {
        clearInterval(this.timeSyncTimer);
        this.timeSyncTimer = window.setInterval(
          sendPing,
          TIME_SYNC_INTERVAL_MS,
        );
      }
    }, TIME_SYNC_BURST_INTERVAL_MS);
  }

  // Beat frames carry SCHEDULED timestamps (the server pushes a whole
  // track's beat schedule ahead of time); fire the callback at each beat's
  // translated local time, not on arrival.
  private scheduleDownbeat(timestampUs: number): void {
    const serverNowUs = this.serverNowUs();
    if (serverNowUs === null) {
      // Schedule bursts often arrive before the first time-sync sample;
      // hold them until the clock is available.
      this.pendingBeats.push(timestampUs);
      return;
    }
    const delayMs = (timestampUs - serverNowUs) / 1000;
    if (delayMs < -500) return; // already in the past
    const timer = window.setTimeout(
      () => {
        this.beatTimers.delete(timer);
        this.callbacks.onDownbeat?.(timestampUs);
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

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closed) this.openSocket();
    }, RECONNECT_DELAY_MS);
  }

  private clearTimers(): void {
    if (this.timeSyncTimer !== null) {
      clearInterval(this.timeSyncTimer);
      this.timeSyncTimer = null;
    }
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

// Not crypto.randomUUID, which needs a secure context (https).
function channelId(): string {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(CHANNEL_ID_BYTES)),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
}
