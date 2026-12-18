/**
 * Client for the ma_eq_bars plugin's relay endpoint.
 *
 * The relay (provided by the `ma_eq_bars` server plugin) taps the PCM the
 * server already decodes for the player's playback and streams timestamped
 * log-spaced FFT band levels as text JSON over a plain WebSocket. This client
 * keeps a clock sync against the server, buffers band frames in a
 * BandScheduler, and exposes a pull API for the render loop.
 *
 * Wire format (all text JSON):
 * - server -> client: {"type":"stream/start","payload":{"bands":N,"min_freq":Hz,"max_freq":Hz}}
 * - server -> client: {"type":"bands","payload":{"ts_us":int,"levels":[0..1 x N]}}
 * - server -> client: {"type":"stream/clear"} / {"type":"stream/end"} / {"type":"error","message":...}
 * - server -> client: {"type":"auth_ok"} after a successful auth handshake
 * - server -> client: {"type":"server/time","payload":{"client_transmitted":int,"server_received":int,"server_transmitted":int}} in reply to client/time
 * - client -> server: {"type":"auth","token":...} / {"type":"client/time","payload":{"client_transmitted":int}} / {"type":"client/goodbye"}
 */

import { BandScheduler } from "@/helpers/eqbars/bandScheduler";
import { ClockSync, computeTimeSample } from "@/helpers/visualizer/timeSync";
import api from "@/plugins/api";
import { authManager } from "@/plugins/auth";
import { store } from "@/plugins/store";

const RECONNECT_DELAY_MS = 3000;
const TIME_SYNC_BURST = 8;
const TIME_SYNC_BURST_INTERVAL_MS = 250;
const TIME_SYNC_INTERVAL_MS = 5000;
// Close code the relay uses to reject authentication (same as the MilkDrop relay).
const AUTH_FAILED_CODE = 4001;

export type EqBarsRelayState =
  "connecting" | "streaming" | "waiting" | "closed";

export interface EqBarsStreamInfo {
  bands: number;
  minFreq: number;
  maxFreq: number;
}

export interface EqBarsRelayCallbacks {
  onState?: (state: EqBarsRelayState) => void;
  onStreamStart?: (info: EqBarsStreamInfo) => void;
}

function relayUrl(playerQuery?: string): string {
  const baseUrl = api.baseUrl;
  if (!baseUrl) return "";
  const wsScheme = baseUrl.startsWith("https") ? "wss" : "ws";
  const host = baseUrl.replace(/^https?:\/\//, "");
  const query = playerQuery ? `?player=${encodeURIComponent(playerQuery)}` : "";
  return `${wsScheme}://${host}/ma_eq_bars${query}`;
}

/**
 * Whether the ma_eq_bars server plugin is loaded and available.
 */
export function eqBarsProviderAvailable(): boolean {
  return store.enabledPlugins.has("ma_eq_bars");
}

/**
 * Whether this session can render the EQ bars visualizer. Unlike MilkDrop it
 * needs only a 2D canvas, so anything but a remote (WebRTC) session — which
 * cannot reach the relay route at all — qualifies.
 */
export function eqBarsCanRender(): boolean {
  if (api.isRemoteConnection.value) return false;
  return typeof document.createElement("canvas").getContext === "function";
}

interface RelayMessage {
  type?: string;
  message?: string;
  payload?: Record<string, unknown>;
}

export class EqBarsRelayClient {
  readonly scheduler = new BandScheduler();
  private clock = new ClockSync();
  private ws: WebSocket | null = null;
  private closed = false;
  private reconnectTimer: number | null = null;
  private timeSyncTimer: number | null = null;
  private state: EqBarsRelayState = "connecting";
  private streamInfo: EqBarsStreamInfo | null = null;

  constructor(
    private readonly callbacks: EqBarsRelayCallbacks = {},
    private readonly playerQuery?: string,
  ) {}

  /**
   * The band levels that belong to "now", or null while unsynchronized or
   * starved. Call once per animation tick.
   */
  currentLevels(): number[] | null {
    const offset = this.clock.offsetUs;
    if (offset === null) return null;
    const serverNowUs = this.clientNowUs() + offset;
    return this.scheduler.pickAt(serverNowUs)?.levels ?? null;
  }

  get info(): EqBarsStreamInfo | null {
    return this.streamInfo;
  }

  connect(): void {
    this.closed = false;
    this.openSocket();
  }

  close(): void {
    this.closed = true;
    this.clearTimers();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "client/goodbye" }));
    }
    this.ws?.close();
    this.ws = null;
    this.scheduler.clear();
    this.clock.clear();
    this.streamInfo = null;
    this.setState("closed");
  }

  private clientNowUs(): number {
    return Math.round(performance.now() * 1000);
  }

  private setState(state: EqBarsRelayState): void {
    if (state === this.state) return;
    this.state = state;
    this.callbacks.onState?.(state);
  }

  private openSocket(): void {
    const url = relayUrl(this.playerQuery);
    if (!url) {
      this.scheduleReconnect();
      return;
    }
    this.setState("connecting");
    const ws = new WebSocket(url);
    this.ws = ws;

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
    ws.onmessage = (event) => this.handleMessage(event);
    ws.onclose = (event) => {
      this.clearTimers();
      this.clock.clear();
      this.scheduler.clear();
      this.streamInfo = null;
      if (this.closed) return;
      if (event.code === AUTH_FAILED_CODE) {
        console.warn("[eqbars] relay authentication rejected");
        this.closed = true;
        this.setState("closed");
        return;
      }
      this.setState("waiting");
      this.scheduleReconnect();
    };
  }

  private handleMessage(event: MessageEvent): void {
    if (typeof event.data !== "string") {
      console.warn("[eqbars] ignoring non-text relay message");
      return;
    }
    let message: RelayMessage;
    try {
      message = JSON.parse(event.data) as RelayMessage;
    } catch {
      console.warn("[eqbars] ignoring malformed relay message");
      return;
    }
    const payload = message.payload;
    switch (message.type) {
      case "auth_ok":
        if (this.ws) this.startTimeSync(this.ws);
        return;
      case "server/time": {
        // A missing/non-numeric field would produce a NaN sample, which
        // ClockSync's lowest-delay compare can keep as "best" for the whole
        // sliding window — stalling sync for minutes.
        if (
          !payload ||
          !Number.isFinite(payload.client_transmitted as number) ||
          !Number.isFinite(payload.server_received as number) ||
          !Number.isFinite(payload.server_transmitted as number)
        ) {
          console.warn("[eqbars] ignoring malformed time sync payload");
          return;
        }
        this.clock.addSample(
          computeTimeSample(
            payload.client_transmitted as number,
            payload.server_received as number,
            payload.server_transmitted as number,
            this.clientNowUs(),
          ),
        );
        return;
      }
      case "stream/start": {
        if (
          !payload ||
          !Number.isFinite(payload.bands as number) ||
          !Number.isFinite(payload.min_freq as number) ||
          !Number.isFinite(payload.max_freq as number)
        ) {
          console.warn("[eqbars] ignoring malformed stream/start payload");
          return;
        }
        this.streamInfo = {
          bands: payload.bands as number,
          minFreq: payload.min_freq as number,
          maxFreq: payload.max_freq as number,
        };
        this.scheduler.clear();
        this.setState("streaming");
        this.callbacks.onStreamStart?.(this.streamInfo);
        return;
      }
      case "bands": {
        if (
          !payload ||
          !Number.isFinite(payload.ts_us as number) ||
          !Array.isArray(payload.levels)
        ) {
          console.warn("[eqbars] ignoring malformed bands payload");
          return;
        }
        const levels = payload.levels.map((level) =>
          Number.isFinite(level)
            ? Math.min(1, Math.max(0, level as number))
            : 0,
        );
        this.scheduler.push({
          timestampUs: payload.ts_us as number,
          levels,
        });
        this.setState("streaming");
        return;
      }
      case "stream/clear":
      case "stream/end":
        this.scheduler.clear();
        return;
      case "error":
        console.warn("[eqbars] relay error:", message.message);
        this.setState("waiting");
        return;
      default:
        return;
    }
  }

  private startTimeSync(ws: WebSocket): void {
    let burst = 0;
    const sendPing = () => {
      if (ws.readyState !== WebSocket.OPEN) return;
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
