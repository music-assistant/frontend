/**
 * Client for the ma_eq_bars plugin's relay endpoint.
 *
 * The relay (provided by the `ma_eq_bars` server plugin) taps the PCM the
 * server already decodes for the player's playback and streams timestamped
 * log-spaced FFT band levels as text JSON over a plain WebSocket. This client
 * keeps a clock sync against the server, buffers band frames in a
 * BandScheduler, and exposes a pull API for the render loop. Connection
 * plumbing (auth, time sync, reconnect) lives in TimedRelayClient.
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
import api from "@/plugins/api";
import {
  TimedRelayClient,
  type RelayMessage,
  type RelayState,
  type TimedRelayCallbacks,
} from "@/plugins/relay-client";
import { store } from "@/plugins/store";

export type EqBarsRelayState = RelayState;

export interface EqBarsStreamInfo {
  bands: number;
  minFreq: number;
  maxFreq: number;
}

export interface EqBarsRelayCallbacks extends TimedRelayCallbacks {
  onStreamStart?: (info: EqBarsStreamInfo) => void;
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

export class EqBarsRelayClient extends TimedRelayClient {
  readonly scheduler = new BandScheduler();
  private streamInfo: EqBarsStreamInfo | null = null;

  constructor(callbacks: EqBarsRelayCallbacks = {}, playerQuery?: string) {
    super(callbacks, playerQuery, {
      route: "ma_eq_bars",
      logTag: "[eqbars]",
    });
  }

  private get eqBarsCallbacks(): EqBarsRelayCallbacks {
    return this.callbacks as EqBarsRelayCallbacks;
  }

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

  protected resetConnectionState(): void {
    this.scheduler.clear();
    this.streamInfo = null;
  }

  protected handleMessage(message: RelayMessage): void {
    const payload = message.payload;
    switch (message.type) {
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
        this.eqBarsCallbacks.onStreamStart?.(this.streamInfo);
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
      default:
        return;
    }
  }
}
