/**
 * Shared WebSocket plumbing for the player-facing visualizer relays
 * (`milkdrop_visualizer`, `ma_eq_bars`): URL building, the auth handshake,
 * the NTP-style time-sync burst, auth-failure close handling and the
 * reconnect loop. Subclasses implement only their message parsing and
 * connection-state cleanup, so the two clients cannot drift apart.
 */

import { ClockSync, computeTimeSample } from "@/helpers/visualizer/timeSync";
import api from "@/plugins/api";
import { authManager } from "@/plugins/auth";
import { store } from "@/plugins/store";

const RECONNECT_DELAY_MS = 3000;
const TIME_SYNC_BURST = 8;
const TIME_SYNC_BURST_INTERVAL_MS = 250;
const TIME_SYNC_INTERVAL_MS = 5000;
// Close code the relay uses to reject authentication (mirrors the Sendspin proxy).
const AUTH_FAILED_CODE = 4001;

export type RelayState = "connecting" | "streaming" | "waiting" | "closed";

export interface RelayMessage {
  type?: string;
  message?: string;
  payload?: Record<string, unknown>;
}

export interface TimedRelayCallbacks {
  onState?: (state: RelayState) => void;
}

export interface TimedRelayOptions {
  /** WebSocket route under the server root, e.g. "milkdrop_visualizer". */
  route: string;
  /** Console prefix, e.g. "[visualizer]". */
  logTag: string;
  /** Set the socket's binaryType to arraybuffer for binary frame relays. */
  binary?: boolean;
  /** Payload of the client/goodbye sent on a clean close. */
  goodbyePayload?: Record<string, unknown>;
}

function relayUrl(route: string, playerQuery?: string): string {
  const baseUrl = api.baseUrl;
  if (!baseUrl) return "";
  const wsScheme = baseUrl.startsWith("https") ? "wss" : "ws";
  const host = baseUrl.replace(/^https?:\/\//, "");
  const query = playerQuery ? `?player=${encodeURIComponent(playerQuery)}` : "";
  return `${wsScheme}://${host}/${route}${query}`;
}

export abstract class TimedRelayClient {
  protected readonly clock = new ClockSync();
  private ws: WebSocket | null = null;
  private closed = false;
  private reconnectTimer: number | null = null;
  private timeSyncTimer: number | null = null;
  private state: RelayState = "connecting";

  constructor(
    protected readonly callbacks: TimedRelayCallbacks = {},
    private readonly playerQuery: string | undefined,
    private readonly options: TimedRelayOptions,
  ) {}

  connect(): void {
    this.closed = false;
    this.openSocket();
  }

  close(): void {
    this.closed = true;
    this.clearTimers();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: "client/goodbye",
          ...(this.options.goodbyePayload
            ? { payload: this.options.goodbyePayload }
            : {}),
        }),
      );
    }
    this.ws?.close();
    this.ws = null;
    this.clock.clear();
    this.resetConnectionState();
    this.setState("closed");
  }

  protected clientNowUs(): number {
    return Math.round(performance.now() * 1000);
  }

  protected setState(state: RelayState): void {
    if (state === this.state) return;
    this.state = state;
    this.callbacks.onState?.(state);
  }

  private openSocket(): void {
    const url = relayUrl(this.options.route, this.playerQuery);
    if (!url) {
      this.scheduleReconnect();
      return;
    }
    this.setState("connecting");
    const ws = new WebSocket(url);
    if (this.options.binary) ws.binaryType = "arraybuffer";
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
    ws.onmessage = (event) => this.handleEvent(event);
    ws.onclose = (event) => {
      this.clearTimers();
      this.clock.clear();
      this.resetConnectionState();
      if (this.closed) return;
      if (event.code === AUTH_FAILED_CODE) {
        console.warn(`${this.options.logTag} relay authentication rejected`);
        this.closed = true;
        this.setState("closed");
        return;
      }
      this.setState("waiting");
      this.scheduleReconnect();
    };
  }

  private handleEvent(event: MessageEvent): void {
    if (typeof event.data !== "string") {
      this.handleBinary(event.data);
      return;
    }
    let message: RelayMessage;
    try {
      message = JSON.parse(event.data) as RelayMessage;
    } catch {
      console.warn(`${this.options.logTag} ignoring malformed relay message`);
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
          console.warn(
            `${this.options.logTag} ignoring malformed time sync payload`,
          );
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
        this.onTimeSample();
        return;
      }
      case "error":
        console.warn(`${this.options.logTag} relay error:`, message.message);
        this.setState("waiting");
        return;
      default:
        this.handleMessage(message);
        return;
    }
  }

  /** Relay-specific messages, after auth_ok, server/time and error are handled. */
  protected abstract handleMessage(message: RelayMessage): void;

  /** Non-text payloads; text-only relays log and drop them. */
  protected handleBinary(_data: unknown): void {
    console.warn(`${this.options.logTag} ignoring non-text relay message`);
  }

  /** Stream state to clear when a socket closes or close() runs. */
  protected resetConnectionState(): void {}

  /** Runs after each accepted time-sync sample. */
  protected onTimeSample(): void {}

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
