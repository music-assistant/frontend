/**
 * EqBarsRelayClient message handling.
 *
 * The client keeps an NTP-style clock sync against the relay and buffers
 * band frames; these tests cover which wire messages feed each of those and
 * which malformed payloads get dropped on the floor.
 */
import { EqBarsRelayClient } from "@/plugins/eqbars-relay";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/api", () => ({
  default: {
    baseUrl: "http://ma.local:8095",
    providers: {},
    isRemoteConnection: { value: false },
  },
}));

vi.mock("@/plugins/auth", () => ({
  authManager: { getToken: () => "test-token" },
}));

vi.mock("@/plugins/store", () => ({
  store: { isIngressSession: true, enabledPlugins: new Set<string>() },
}));

class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];
  binaryType = "";
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code?: number }) => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 3;
  }
}

function connectClient(callbacks = {}) {
  const client = new EqBarsRelayClient(callbacks, "kitchen");
  client.connect();
  const ws = FakeWebSocket.instances.at(-1);
  if (!ws) throw new Error("relay opened no socket");
  ws.readyState = FakeWebSocket.OPEN;
  const receive = (message: object | string) =>
    ws.onmessage?.({
      data: typeof message === "string" ? message : JSON.stringify(message),
    });
  return { client, ws, receive };
}

describe("EqBarsRelayClient", () => {
  let client: EqBarsRelayClient | null = null;

  beforeEach(() => {
    vi.stubGlobal("WebSocket", FakeWebSocket);
    FakeWebSocket.instances = [];
  });

  afterEach(() => {
    client?.close();
    client = null;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("opens the relay route for the player, already in connecting state", () => {
    const onState = vi.fn();
    ({ client } = connectClient({ onState }));
    expect(FakeWebSocket.instances[0].url).toBe(
      "ws://ma.local:8095/ma_eq_bars?player=kitchen",
    );
    // the initial state IS connecting; onState only fires on a change
    expect(onState).not.toHaveBeenCalled();
  });

  it("parses stream/start into stream info and flips to streaming", () => {
    const onState = vi.fn();
    const onStreamStart = vi.fn();
    let receive: (message: object) => void;
    ({ client, receive } = connectClient({ onState, onStreamStart }));

    receive({
      type: "stream/start",
      payload: { bands: 32, min_freq: 30, max_freq: 16000 },
    });

    expect(client.info).toEqual({ bands: 32, minFreq: 30, maxFreq: 16000 });
    expect(onStreamStart).toHaveBeenCalledWith(client.info);
    expect(onState).toHaveBeenLastCalledWith("streaming");
  });

  it("drops malformed stream/start and bands payloads", () => {
    let receive: (message: object) => void;
    ({ client, receive } = connectClient());

    receive({ type: "stream/start", payload: { bands: "32" } });
    expect(client.info).toBeNull();

    receive({ type: "bands", payload: { ts_us: 1000 } });
    receive({ type: "bands", payload: { levels: [0.5] } });
    expect(client.scheduler.size).toBe(0);
  });

  it("buffers band frames, clamping levels into 0..1", () => {
    let receive: (message: object) => void;
    ({ client, receive } = connectClient());

    receive({
      type: "bands",
      payload: { ts_us: 1000, levels: [2, 0.5, -1, "loud"] },
    });

    expect(client.scheduler.size).toBe(1);
    expect(client.scheduler.pickAt(1000)?.levels).toEqual([1, 0.5, 0, 0]);
  });

  it("clears buffered frames on stream/clear and stream/end", () => {
    let receive: (message: object) => void;
    ({ client, receive } = connectClient());

    receive({ type: "bands", payload: { ts_us: 1000, levels: [0.5] } });
    receive({ type: "stream/clear" });
    expect(client.scheduler.size).toBe(0);

    receive({ type: "bands", payload: { ts_us: 2000, levels: [0.5] } });
    receive({ type: "stream/end" });
    expect(client.scheduler.size).toBe(0);
  });

  it("returns no levels before the clock has synced", () => {
    let receive: (message: object) => void;
    ({ client, receive } = connectClient());

    receive({ type: "bands", payload: { ts_us: 1000, levels: [0.5] } });
    expect(client.currentLevels()).toBeNull();
  });

  it("serves levels for a due frame once a time sample lands", () => {
    let receive: (message: object) => void;
    ({ client, receive } = connectClient());

    receive({
      type: "server/time",
      payload: {
        client_transmitted: 1,
        server_received: 2,
        server_transmitted: 3,
      },
    });
    receive({ type: "bands", payload: { ts_us: 1, levels: [0.5, 0.25] } });

    expect(client.currentLevels()).toEqual([0.5, 0.25]);
    // the scheduler consumes frames: a stalled stream reads null, not stale
    expect(client.currentLevels()).toBeNull();
  });

  it("ignores a malformed time sync payload", () => {
    let receive: (message: object) => void;
    ({ client, receive } = connectClient());

    receive({
      type: "server/time",
      payload: { client_transmitted: 1, server_received: 2 },
    });
    receive({ type: "bands", payload: { ts_us: 1, levels: [0.5] } });

    expect(client.currentLevels()).toBeNull();
  });

  it("ignores non-text and unparseable messages", () => {
    let ws: FakeWebSocket;
    ({ client, ws } = connectClient());

    ws.onmessage?.({ data: new Uint8Array([1, 2, 3]) });
    ws.onmessage?.({ data: "not json" });
    expect(client.scheduler.size).toBe(0);
  });

  it("reports an error message as waiting", () => {
    const onState = vi.fn();
    let receive: (message: object) => void;
    ({ client, receive } = connectClient({ onState }));

    receive({ type: "error", message: "no buffer" });
    expect(onState).toHaveBeenLastCalledWith("waiting");
  });

  it("sends client/time pings once sync starts and goodbye on close", () => {
    vi.useFakeTimers();
    let ws: FakeWebSocket;
    ({ client, ws } = connectClient());

    // an ingress session skips the auth message: open starts the sync burst
    ws.onopen?.();
    vi.advanceTimersByTime(300);
    const pings = ws.sent.filter((data) =>
      data.includes('"type":"client/time"'),
    );
    expect(pings.length).toBeGreaterThan(0);
    const payload = JSON.parse(pings[0]);
    expect(Number.isFinite(payload.payload.client_transmitted)).toBe(true);

    client.close();
    expect(ws.sent.at(-1)).toBe(JSON.stringify({ type: "client/goodbye" }));
  });
});
