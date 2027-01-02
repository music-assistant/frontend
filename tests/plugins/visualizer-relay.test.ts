/**
 * VisualizerRelayClient over a WebSocket.
 *
 * Color payloads accumulate into a merged palette that survives a reconnect
 * and a stream/start. Frames are buffered until the server's clock says that
 * their audio is heard.
 */
import {
  VisualizerRelayClient,
  type VisualizerRelayCallbacks,
  type VisualizerType,
} from "@/plugins/visualizer-relay";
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
  store: { isIngressSession: true },
}));

vi.mock("@/composables/visualizer/useVisualizerEngine", () => ({
  isVisualizerSupported: () => true,
}));

class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];
  binaryType = "";
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code?: number }) => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send() {}
  close() {}
}

function connectClient(onColor: (palette: unknown) => void) {
  const client = new VisualizerRelayClient({ onColor }, "kitchen");
  client.connect();
  const ws = FakeWebSocket.instances.at(-1);
  if (!ws) throw new Error("relay opened no socket");
  const receive = (message: object) =>
    ws.onmessage?.({ data: JSON.stringify(message) });
  return { client, receive };
}

describe("VisualizerRelayClient color handling", () => {
  let client: VisualizerRelayClient | null = null;

  beforeEach(() => {
    vi.stubGlobal("WebSocket", FakeWebSocket);
    FakeWebSocket.instances = [];
  });

  afterEach(() => {
    client?.close();
    client = null;
    vi.unstubAllGlobals();
  });

  it("accumulates color payloads into a merged palette", () => {
    const onColor = vi.fn();
    let receive: (message: object) => void;
    ({ client, receive } = connectClient(onColor));

    receive({ type: "color", payload: { on_dark: [1, 2, 3] } });
    receive({ type: "color", payload: { on_light: [4, 5, 6] } });

    expect(onColor).toHaveBeenLastCalledWith({
      on_dark: [1, 2, 3],
      on_light: [4, 5, 6],
    });
  });

  it("nulls malformed palette values instead of forwarding them", () => {
    // onColor's type promises numeric 3-tuples or null; wire data that is
    // neither must not leak through to consumers trusting that contract.
    const onColor = vi.fn();
    let receive: (message: object) => void;
    ({ client, receive } = connectClient(onColor));

    receive({ type: "color", payload: { on_dark: [1, 2, 3] } });
    receive({
      type: "color",
      payload: { on_dark: [100, 180], on_light: "red", primary: [10, 20, 30] },
    });

    expect(onColor).toHaveBeenLastCalledWith({
      on_dark: null,
      on_light: null,
      primary: [10, 20, 30],
    });
  });

  it("keeps the palette across stream/start", () => {
    const onColor = vi.fn();
    let receive: (message: object) => void;
    ({ client, receive } = connectClient(onColor));

    receive({ type: "color", payload: { on_dark: [1, 2, 3] } });
    receive({
      type: "stream/start",
      payload: { visualizer: { types: ["waveform", "beat", "color"] } },
    });

    expect(onColor).toHaveBeenCalledTimes(1);
  });
});

describe("VisualizerRelayClient frames", () => {
  // the server's clock runs this far ahead of the client's
  const CLOCK_OFFSET_US = 50_000_000;
  let client: VisualizerRelayClient;

  const open = (
    callbacks: VisualizerRelayCallbacks = {},
    types?: VisualizerType[],
  ) => {
    client = new VisualizerRelayClient(callbacks, "living room&x", types);
    client.connect();
    return FakeWebSocket.instances.at(-1)!;
  };
  const receive = (message: object) =>
    FakeWebSocket.instances.at(-1)!.onmessage?.({
      data: JSON.stringify(message),
    });
  const synchronize = () => {
    const now = performance.now() * 1000;
    receive({
      type: "server/time",
      payload: {
        client_transmitted: now,
        server_received: now + CLOCK_OFFSET_US,
        server_transmitted: now + CLOCK_OFFSET_US,
      },
    });
  };
  // a frame whose audio is heard this many milliseconds from now
  const receiveFrame = (type: number, inMs: number, payload: number[]) => {
    const buffer = new ArrayBuffer(9 + payload.length);
    const view = new DataView(buffer);
    view.setUint8(0, type);
    const at = (performance.now() + inMs) * 1000 + CLOCK_OFFSET_US;
    view.setBigInt64(1, BigInt(Math.round(at)));
    new Uint8Array(buffer, 9).set(payload);
    FakeWebSocket.instances.at(-1)!.onmessage?.({ data: buffer });
  };
  const beat = (inMs: number, downbeat = false) =>
    receiveFrame(17, inMs, [downbeat ? 1 : 0]);
  const peak = (inMs: number) => receiveFrame(20, inMs, [255]);
  const waveform = (inMs: number, sample = 128) =>
    receiveFrame(
      22,
      inMs,
      Array.from({ length: 1024 }, () => sample),
    );
  const dueKinds = () => client.dueFrames().map((frame) => frame.kind);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeWebSocket);
    FakeWebSocket.instances = [];
  });

  afterEach(() => {
    client.close();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("asks for the player, and for what the canvas draws unless told otherwise", () => {
    expect(open().url).toBe(
      "ws://ma.local:8095/visualizer?types=waveform,beat,color&player=living%20room%26x",
    );
    client.close();
    expect(open({}, ["spectrum", "peak"]).url).toBe(
      "ws://ma.local:8095/visualizer?types=spectrum,peak&player=living%20room%26x",
    );
  });

  it("hands over every frame once it is due, oldest first", () => {
    open();
    synchronize();
    waveform(20);
    waveform(40);
    waveform(60);
    // the beats of the whole track arrive ahead of the rest
    beat(30);
    beat(5000);
    peak(50);

    expect(dueKinds()).toEqual([]);
    vi.advanceTimersByTime(45);
    expect(dueKinds()).toEqual(["waveform", "beat", "waveform"]);
    expect(dueKinds()).toEqual([]);
    vi.advanceTimersByTime(20);
    expect(dueKinds()).toEqual(["peak", "waveform"]);
  });

  it("skips what became due while nobody asked", () => {
    open();
    synchronize();
    for (let at = 100; at <= 1000; at += 100) peak(at);

    vi.advanceTimersByTime(950);
    expect(client.dueFrames()).toHaveLength(1);
  });

  it("hands over nothing before it knows the server's clock", () => {
    open();
    waveform(10);
    vi.advanceTimersByTime(20);
    expect(client.synchronized).toBe(false);
    expect(dueKinds()).toEqual([]);

    synchronize();
    expect(client.synchronized).toBe(true);
    expect(dueKinds()).toEqual(["waveform"]);
  });

  it("fires downbeats at their moment for who listens to them, apart from the frames", () => {
    const onDownbeat = vi.fn();
    open({ onDownbeat });
    synchronize();
    waveform(10, 200);
    beat(20);
    beat(40, true);

    vi.advanceTimersByTime(39);
    expect(onDownbeat).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onDownbeat).toHaveBeenCalledOnce();
    expect(client.currentFrame()?.[0]).toBe(200);
    expect(dueKinds()).toEqual(["waveform"]);
  });

  it("tells when a timeline starts and ends, and drops the frames before it", () => {
    const onStream = vi.fn();
    open({ onStream });
    synchronize();
    receive({ type: "stream/clear", payload: { sample_rate: 44100 } });
    waveform(10);
    receive({ type: "stream/clear", payload: { sample_rate: 48000 } });
    peak(10);
    vi.advanceTimersByTime(10);
    expect(dueKinds()).toEqual(["peak"]);

    beat(10);
    receive({ type: "stream/end" });
    vi.advanceTimersByTime(10);
    expect(dueKinds()).toEqual([]);
    expect(onStream.mock.calls).toEqual([[44100], [48000], [null]]);
  });

  it("tells what is known of the track, and how long ago it started", () => {
    const onTrack = vi.fn();
    open({ onTrack }, ["track"]);
    const startUs = performance.now() * 1000 + CLOCK_OFFSET_US;
    receive({
      type: "track",
      payload: { start_us: startUs, duration: 200, energy: [255] },
    });
    expect(onTrack).toHaveBeenCalledOnce();
    expect(onTrack).toHaveBeenCalledWith(
      expect.objectContaining({
        startUs,
        duration: 200,
        bpm: null,
        energy: Float32Array.of(1),
      }),
    );

    vi.advanceTimersByTime(1500);
    expect(client.secondsSince(startUs)).toBeNull();
    synchronize();
    expect(client.secondsSince(startUs)).toBeCloseTo(1.5);
    expect(client.secondsSince(startUs + 2_000_000)).toBeCloseTo(-0.5);
  });

  it("tells when the connection drops, and not when it is closed", () => {
    const onStream = vi.fn();
    const socket = open({ onStream });
    synchronize();
    socket.onclose?.({});
    expect(onStream.mock.calls).toEqual([[null]]);
    expect(client.synchronized).toBe(false);

    vi.advanceTimersByTime(3000);
    const next = FakeWebSocket.instances.at(-1)!;
    expect(next).not.toBe(socket);
    client.close();
    next.onclose?.({});
    expect(onStream).toHaveBeenCalledOnce();
  });
});
