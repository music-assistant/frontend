/**
 * VisualizerRelayClient over a remote (WebRTC) connection, where the relay is
 * reached through a data channel the server bridges to its route.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    baseUrl: "",
    isRemoteConnection: { value: true },
    openDataChannel: vi.fn(),
    // replaced with a real ref in beforeEach, so the client's watch can react
    state: null as unknown as { value: string },
  },
}));

vi.mock("@/plugins/api", () => ({
  default: apiMock,
  ConnectionState: { INITIALIZED: "initialized", RECONNECTING: "reconnecting" },
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { getToken: () => "test-token" },
}));
vi.mock("@/plugins/store", () => ({ store: { isIngressSession: false } }));
vi.mock("@/composables/visualizer/useVisualizerEngine", () => ({
  isVisualizerSupported: () => true,
}));

import {
  VisualizerRelayClient,
  markRelayRefused,
  visualizerCanRender,
  type RelayState,
} from "@/plugins/visualizer-relay";
import { flushPromises } from "@vue/test-utils";

const RECONNECT_DELAY_MS = 3000;
const N_SAMPLES = 1024;

/** A data channel as the remote connection hands it over: already open. */
class FakeDataChannel {
  readyState = "open";
  binaryType = "blob";
  sent: (string | ArrayBuffer)[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(public label: string) {}

  send(data: string | ArrayBuffer): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = "closed";
  }

  receive(data: Record<string, unknown> | ArrayBuffer): void {
    const payload = data instanceof ArrayBuffer ? data : JSON.stringify(data);
    this.onmessage?.({ data: payload } as MessageEvent);
  }

  drop(): void {
    this.readyState = "closed";
    this.onclose?.();
  }
}

function waveformFrame(): ArrayBuffer {
  const buffer = new ArrayBuffer(9 + N_SAMPLES);
  const view = new DataView(buffer);
  view.setUint8(0, 22);
  view.setBigInt64(1, 1_000_000n, false);
  return buffer;
}

describe("VisualizerRelayClient over a remote connection", () => {
  let channels: FakeDataChannel[];
  let states: RelayState[];
  let client: VisualizerRelayClient | null = null;

  const connect = async (player = "kitchen") => {
    client = new VisualizerRelayClient(
      { onState: (state) => states.push(state), onRefused: markRelayRefused },
      player,
    );
    client.connect();
    await flushPromises();
    return client;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    channels = [];
    states = [];
    apiMock.state = ref("initialized");
    apiMock.openDataChannel.mockReset();
    apiMock.openDataChannel.mockImplementation(async (label: string) => {
      const channel = new FakeDataChannel(label);
      channels.push(channel);
      return channel;
    });
  });

  afterEach(() => {
    client?.close();
    client = null;
    vi.useRealTimers();
  });

  it("opens a fresh channel per connection and asks for the player in the auth message", async () => {
    await connect("kitchen");
    const first = channels[0];
    client?.close();
    await connect("living");

    expect(first.label).toMatch(/^ws:visualizer:.+/);
    expect(channels[1].label).toMatch(/^ws:visualizer:.+/);
    expect(channels[1].label).not.toBe(first.label);
    expect(channels[1].sent).toEqual([
      JSON.stringify({
        type: "auth",
        token: "test-token",
        player: "living",
        types: ["waveform", "beat", "color"],
      }),
    ]);
  });

  it("streams binary waveform frames after auth_ok", async () => {
    await connect();
    const channel = channels[0];
    channel.receive({ type: "auth_ok" });
    channel.receive(waveformFrame());

    expect(channel.binaryType).toBe("arraybuffer");
    expect(client?.scheduler.size).toBe(1);
    expect(states.at(-1)).toBe("streaming");
  });

  it.each([
    ["closes before auth_ok", false],
    ["cannot be opened", true],
  ])(
    "stops retrying when the channel %s, until a new session",
    async (_case, openFails) => {
      if (openFails) apiMock.openDataChannel.mockResolvedValueOnce(null);
      await connect();
      if (!openFails) channels[0].drop();
      await vi.advanceTimersByTimeAsync(RECONNECT_DELAY_MS * 2);

      expect(states.at(-1)).toBe("closed");
      expect(apiMock.openDataChannel).toHaveBeenCalledTimes(1);
      // views drop the canvas and its styling
      expect(visualizerCanRender()).toBe(false);

      apiMock.state.value = "reconnecting";
      await flushPromises();
      apiMock.state.value = "initialized";
      await flushPromises();

      expect(visualizerCanRender()).toBe(true);
      expect(apiMock.openDataChannel).toHaveBeenCalledTimes(2);
    },
  );

  it("waits for the API session to sign in before opening", async () => {
    apiMock.state.value = "authenticating";
    await connect();
    expect(apiMock.openDataChannel).not.toHaveBeenCalled();
    expect(states.at(-1)).toBe("waiting");

    apiMock.state.value = "initialized";
    await flushPromises();
    expect(apiMock.openDataChannel).toHaveBeenCalledTimes(1);
  });

  it("opens a fresh channel when a new session starts while one is opening", async () => {
    let resolveStale: (channel: FakeDataChannel | null) => void = () => {};
    apiMock.openDataChannel.mockImplementationOnce(
      () => new Promise((resolve) => (resolveStale = resolve)),
    );
    await connect();

    apiMock.state.value = "reconnecting";
    await flushPromises();
    apiMock.state.value = "initialized";
    await flushPromises();
    // the old session's open only times out now
    resolveStale(null);
    await flushPromises();

    // the stale null is not taken for a refusal of the new session's channel
    expect(apiMock.openDataChannel).toHaveBeenCalledTimes(2);
    expect(states).not.toContain("closed");
    expect(channels[0].sent).toHaveLength(1);
  });

  it("reconnects when an authenticated stream drops", async () => {
    await connect();
    channels[0].receive({ type: "auth_ok" });
    channels[0].drop();

    expect(states.at(-1)).toBe("waiting");
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY_MS);
    expect(apiMock.openDataChannel).toHaveBeenCalledTimes(2);
  });

  it("closes a channel that finishes opening after the client closed", async () => {
    let resolveOpen: (channel: FakeDataChannel) => void = () => {};
    const late = new FakeDataChannel("ws:visualizer:late");
    apiMock.openDataChannel.mockImplementationOnce(
      () => new Promise((resolve) => (resolveOpen = resolve)),
    );
    client = new VisualizerRelayClient({}, "kitchen");
    client.connect();
    client.close();
    resolveOpen(late);
    await flushPromises();

    expect(late.readyState).toBe("closed");
    expect(late.sent).toEqual([]);
  });
});
