import {
  CONNECT_GRACE,
  type PageVisualizerFrame,
  type PageVisualizerOptions,
  watchPageVisualizer,
} from "@/helpers/provider-page/visualizer";
import type { Player } from "@/plugins/api/interfaces";
import { visualizerCanRender } from "@/plugins/visualizer-relay";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, reactive, ref } from "vue";
import { player } from "../../../tests/fixtures/player";

const { apiMock, storeMock } = vi.hoisted(() => ({
  apiMock: {
    baseUrl: "http://ma.local:8095",
    isRemoteConnection: { value: false },
    openDataChannel: vi.fn(),
    // replaced with reactive ones in beforeEach, so a watch follows them
    players: {} as Record<string, Player>,
    state: { value: "" },
  },
  storeMock: { value: {} as { activePlayer?: Player } },
}));

vi.mock("@/plugins/api", () => ({
  default: apiMock,
  api: apiMock,
  ConnectionState: { INITIALIZED: "initialized" },
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { getToken: () => "test-token" },
}));
vi.mock("@/plugins/store", () => ({
  store: {
    get activePlayer() {
      return storeMock.value.activePlayer;
    },
  },
}));
vi.mock("@/plugins/web_player", () => ({ webPlayer: {} }));
vi.mock("@/plugins/router", () => ({ default: {} }));
vi.mock("@/composables/visualizer/useVisualizerEngine", () => ({
  isVisualizerSupported: () => true,
}));

// the server's clock runs this far ahead of the browser's
const CLOCK_OFFSET = 70_000;
// how long the client waits before it connects again
const RECONNECT_DELAY = 3000;

/** The server's end of a connection, which signs in and tells the time. */
class FakeSocket {
  static opened: FakeSocket[] = [];
  static OPEN = 1;
  // whether the server can be reached
  static up = true;
  binaryType = "";
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code?: number }) => void) | null = null;

  constructor(public url: string) {
    FakeSocket.opened.push(this);
    setTimeout(() => {
      if (!FakeSocket.up) this.drop();
      if (this.readyState !== 0) return;
      this.readyState = 1;
      this.onopen?.();
    }, 5);
  }

  send(data: string) {
    const message = JSON.parse(data);
    if (message.type === "auth") this.receive({ type: "auth_ok" });
    if (message.type !== "client/time") return;
    const now = (performance.now() + CLOCK_OFFSET) * 1000;
    this.receive({
      type: "server/time",
      payload: {
        ...message.payload,
        server_received: now,
        server_transmitted: now,
      },
    });
  }

  close() {
    this.readyState = 3;
  }

  drop() {
    this.readyState = 3;
    this.onclose?.({ code: 1006 });
  }

  receive(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  // a frame whose audio is heard this many milliseconds from now
  frame(type: number, inMs: number, payload: number[]) {
    const buffer = new ArrayBuffer(9 + payload.length);
    const view = new DataView(buffer);
    view.setUint8(0, type);
    const at = (performance.now() + CLOCK_OFFSET + inMs) * 1000;
    view.setBigInt64(1, BigInt(Math.round(at)));
    new Uint8Array(buffer, 9).set(payload);
    this.onmessage?.({ data: buffer });
  }

  waveform(inMs: number, sample = 128) {
    this.frame(
      22,
      inMs,
      Array.from({ length: 1024 }, () => sample),
    );
  }

  play(sampleRate = 44100) {
    this.receive({
      type: "stream/clear",
      payload: { sample_rate: sampleRate },
    });
  }
}

describe("watchPageVisualizer", () => {
  let frames: PageVisualizerFrame[];
  // the players the page was told it watches, kept apart from their frames
  let watched: (string | null)[];
  let transferred: ArrayBuffer[][];
  let stop: () => void;
  let drawing: FrameRequestCallback | undefined;

  const watchVisualizer = (options: Partial<PageVisualizerOptions> = {}) => {
    stop = watchPageVisualizer(
      { types: ["waveform", "beat", "color"], ...options },
      (frame, buffers) => {
        if (frame.type === "player") {
          watched.push(frame.player);
          return;
        }
        frames.push(frame);
        transferred.push(buffers);
      },
    );
  };
  const socket = () => FakeSocket.opened.at(-1)!;
  const kinds = () => frames.map((frame) => frame.type);
  // the first sample of each waveform tells them apart
  const samples = () =>
    frames.flatMap((frame) =>
      frame.type === "waveform" ? [frame.samples[0]] : [],
    );
  // let time pass while the tab draws, or while it is hidden
  const draw = (ms: number) => {
    for (let passed = 0; passed < ms; passed += 10) {
      vi.advanceTimersByTime(10);
      const callback = drawing;
      drawing = undefined;
      callback?.(performance.now());
    }
  };
  const hide = (ms: number) => vi.advanceTimersByTime(ms);
  // sign in while something plays: the server starts the timeline at once, and
  // its clock is known shortly after
  const join = (sampleRate?: number) => {
    draw(10);
    socket().play(sampleRate);
    draw(290);
  };
  const select = async (playerId: string) => {
    storeMock.value.activePlayer = apiMock.players[playerId];
    await nextTick();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      drawing = callback;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", () => (drawing = undefined));
    FakeSocket.opened = [];
    FakeSocket.up = true;
    drawing = undefined;
    frames = [];
    watched = [];
    transferred = [];
    apiMock.isRemoteConnection.value = false;
    apiMock.state = ref("initialized");
    apiMock.players = reactive({
      kitchen: player({ player_id: "kitchen" }),
      attic: player({ player_id: "attic", legacy_ids: ["old-attic"] }),
    });
    storeMock.value = reactive({ activePlayer: apiMock.players.kitchen });
  });

  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("asks the server for the page's types, on the player that is selected", () => {
    watchVisualizer({ types: ["spectrum", "beat"] });

    expect(FakeSocket.opened.map((opened) => opened.url)).toEqual([
      "ws://ma.local:8095/visualizer?types=spectrum,beat&player=kitchen",
    ]);
  });

  it("hands over each frame at the moment its audio is heard, all of them in order", () => {
    watchVisualizer();
    join();
    socket().frame(17, 65, [1]);
    for (const [index, at] of [15, 38, 61, 84].entries()) {
      socket().waveform(at, index);
    }

    draw(10);
    expect(frames).toEqual([]);
    draw(30);
    expect(samples()).toEqual([0, 1]);
    draw(100);
    expect(kinds()).toEqual([
      "waveform",
      "waveform",
      "waveform",
      "beat",
      "waveform",
    ]);
    expect(samples()).toEqual([0, 1, 2, 3]);
  });

  it("gives the page the frames as the contract says", () => {
    watchVisualizer();
    join(48000);
    socket().receive({ type: "color", payload: { primary: [1, 2, 3] } });
    socket().waveform(10, 200);
    socket().frame(
      19,
      10,
      Array.from({ length: 128 }, () => 0xff),
    );
    socket().frame(16, 10, [0xff, 0xff]);
    socket().frame(20, 10, [255]);
    socket().frame(17, 10, [1]);
    draw(20);

    expect(frames).toEqual([
      { type: "color", colors: { primary: [1, 2, 3] } },
      {
        type: "waveform",
        samples: new Uint8Array(1024).fill(200),
        sampleRate: 48000,
      },
      { type: "spectrum", levels: new Float32Array(64).fill(1) },
      { type: "loudness", level: 1 },
      { type: "peak", strength: 1 },
      { type: "beat", downbeat: true },
    ]);
    // the arrays move to the page, without what came with them on the wire
    expect(transferred.map((buffers) => buffers.length)).toEqual([
      0, 1, 1, 0, 0, 0,
    ]);
    expect(transferred[1][0].byteLength).toBe(1024);
    expect(transferred[2][0].byteLength).toBe(256);
  });

  describe("what is known of the track", () => {
    // for a track that started this many milliseconds ago
    const track = (startedAgo: number, payload: object = {}) => {
      const start = (performance.now() + CLOCK_OFFSET - startedAgo) * 1000;
      socket().receive({
        type: "track",
        payload: { start_us: Math.round(start), ...payload },
      });
    };
    const positions = () =>
      frames.flatMap((frame) =>
        frame.type === "track" ? [frame.position] : [],
      );

    it("comes with the position the player is at when the page gets it", () => {
      watchVisualizer({ types: ["track"] });
      join();
      track(5000, {
        duration: 215.3,
        bpm: 128,
        beats_per_bar: 4,
        key: "F#",
        mode: "minor",
        energy: [0, 51, 255],
        bass: [0, 0, 51],
        vocals: null,
      });
      hide(2000);
      draw(10);

      expect(frames).toEqual([
        {
          type: "track",
          position: expect.closeTo(7.01, 2),
          duration: 215.3,
          bpm: 128,
          beatsPerBar: 4,
          key: "F#",
          mode: "minor",
          energy: Float32Array.of(0, 0.2, 1),
          bass: Float32Array.of(0, 0, 0.2),
          vocals: null,
        },
      ]);
      expect(transferred[0].map((buffer) => buffer.byteLength)).toEqual([
        12, 12,
      ]);
    });

    it("has no position for a live stream", () => {
      watchVisualizer({ types: ["track"] });
      join();
      track(0, { start_us: null });
      draw(10);

      expect(positions()).toEqual([null]);
    });

    it("waits for the clock of the server, and then only the latest counts", () => {
      watchVisualizer({ types: ["track"] });
      draw(10);
      socket().play();
      track(5000);
      draw(100);
      track(9000);
      expect(frames).toEqual([]);
      draw(200);

      expect(positions()).toEqual([expect.closeTo(9.15, 1)]);
    });

    it("does not come any more once its timeline ended", () => {
      watchVisualizer({ types: ["track"] });
      join();
      track(5000);
      socket().receive({ type: "stream/end" });
      draw(100);

      expect(kinds()).toEqual(["stopped"]);
    });

    it("does not come from the last player once another is selected", async () => {
      watchVisualizer({ types: ["track"] });
      join();
      track(5000);
      await select("attic");
      draw(300);

      expect(kinds()).toEqual(["stopped"]);
    });
  });

  describe("the player", () => {
    it("is the one selected in the app, also when that changes", async () => {
      watchVisualizer();
      join();
      const kitchen = socket();
      kitchen.waveform(20, 1);
      kitchen.waveform(400, 2);
      draw(30);
      await select("attic");

      expect(kitchen.readyState).toBe(3);
      expect(socket().url).toContain("&player=attic");
      join();
      socket().receive({ type: "color", payload: { primary: [4, 5, 6] } });
      socket().waveform(150, 3);
      draw(200);
      // the kitchen's second waveform was due as well by now
      expect(samples()).toEqual([1, 3]);
      expect(frames).toContainEqual({
        type: "color",
        colors: { primary: [4, 5, 6] },
      });
      expect(kinds()).not.toContain("stopped");
    });

    it("tells the page when nothing plays on the one it switched to", async () => {
      watchVisualizer();
      join();
      await select("attic");
      draw(300);

      expect(kinds()).toEqual(["stopped"]);
    });

    it("is the one the page names, whichever is selected", async () => {
      watchVisualizer({ player: "old-attic" });
      await select("attic");
      await select("kitchen");
      draw(10);

      expect(FakeSocket.opened).toHaveLength(1);
      expect(socket().url).toContain("&player=attic");
      expect(watched).toEqual(["attic"]);
    });

    it("is told to the page at once, also when another one is selected", async () => {
      watchVisualizer();
      draw(10);
      expect(watched).toEqual(["kitchen"]);
      await select("attic");
      draw(10);

      expect(watched).toEqual(["kitchen", "attic"]);
      expect(frames).toEqual([]);
    });

    it("is told before anything of it comes", () => {
      const onFrame = vi.fn();
      stop = watchPageVisualizer({ types: ["waveform", "color"] }, onFrame);
      hide(10);
      socket().receive({ type: "color", payload: { primary: [1, 2, 3] } });
      draw(10);

      expect(onFrame.mock.calls.map(([frame]) => frame)).toEqual([
        { type: "player", player: "kitchen" },
        { type: "color", colors: { primary: [1, 2, 3] } },
      ]);
    });

    it.each([
      ["the user cannot see", "cellar"],
      ["that is a name of the language itself", "constructor"],
    ])(
      "counts as stopped, without a connection, for one %s",
      (_case, playerId) => {
        watchVisualizer({ player: playerId });
        draw(30);

        expect(watched).toEqual([null]);
        expect(frames).toEqual([{ type: "stopped" }]);
        expect(FakeSocket.opened).toEqual([]);
        expect(drawing).toBeUndefined();
      },
    );

    it("is watched from the moment it appears until it is gone", async () => {
      watchVisualizer({ player: "cellar" });
      draw(30);
      apiMock.players.cellar = player({ player_id: "cellar" });
      await nextTick();
      expect(socket().url).toContain("&player=cellar");
      join();
      delete apiMock.players.cellar;
      await nextTick();
      draw(30);

      expect(socket().readyState).toBe(3);
      expect(watched).toEqual([null, "cellar", null]);
      expect(kinds()).toEqual(["stopped", "stopped"]);
    });
  });

  describe("stopped", () => {
    it("is told once when nothing plays, and the loop rests until something does", () => {
      watchVisualizer();
      draw(400);
      expect(frames).toEqual([{ type: "stopped" }]);
      expect(drawing).toBeUndefined();
      draw(10_000);
      expect(frames).toHaveLength(1);

      socket().play();
      socket().waveform(20);
      draw(30);
      expect(kinds()).toEqual(["stopped", "waveform"]);
    });

    it("is told when what plays ends, after which nothing of it comes", () => {
      watchVisualizer();
      join();
      socket().waveform(10);
      socket().waveform(50);
      draw(20);
      socket().receive({ type: "stream/end" });
      draw(100);

      expect(kinds()).toEqual(["waveform", "stopped"]);
    });

    it("is not told on a seek, a new track or a short reconnect", () => {
      watchVisualizer();
      join();
      socket().receive({ type: "stream/end" });
      socket().play();
      draw(20);
      socket().drop();
      draw(RECONNECT_DELAY);
      expect(FakeSocket.opened).toHaveLength(2);
      join();
      socket().waveform(20);
      draw(30);

      expect(kinds()).toEqual(["waveform"]);
    });

    it("is told once the connection stays away, until it is back", () => {
      watchVisualizer();
      join();
      FakeSocket.up = false;
      socket().drop();
      draw(CONNECT_GRACE - 100);
      expect(frames).toEqual([]);
      draw(200);
      expect(frames).toEqual([{ type: "stopped" }]);
      draw(60_000);
      expect(frames).toHaveLength(1);

      FakeSocket.up = true;
      draw(RECONNECT_DELAY);
      join();
      socket().waveform(20);
      draw(30);
      expect(kinds()).toEqual(["stopped", "waveform"]);
    });

    it("is told when the server refuses the connection of a remote session, which leaves MilkDrop on", async () => {
      apiMock.isRemoteConnection.value = true;
      apiMock.openDataChannel.mockResolvedValue(null);
      watchVisualizer();
      await flushPromises();
      draw(CONNECT_GRACE + 100);

      expect(apiMock.openDataChannel).toHaveBeenCalledOnce();
      expect(frames).toEqual([{ type: "stopped" }]);
      expect(visualizerCanRender()).toBe(true);
    });
  });

  describe("a hidden tab", () => {
    it("gets nothing, and on return only what is heard from then on", () => {
      watchVisualizer();
      join();
      for (let second = 1; second <= 30; second += 1) {
        socket().waveform(1000, second);
        hide(1000);
      }
      socket().receive({ type: "color", payload: { primary: [1, 1, 1] } });
      socket().receive({ type: "color", payload: { primary: [2, 2, 2] } });
      expect(frames).toEqual([]);

      socket().waveform(20, 99);
      draw(30);
      expect(samples()).toEqual([30, 99]);
      // of the colors, only the latest
      expect(frames[0]).toEqual({
        type: "color",
        colors: { primary: [2, 2, 2] },
      });
      expect(kinds()).toEqual(["color", "waveform", "waveform"]);
    });

    it("does not take a reconnect under way on return for a stop", () => {
      watchVisualizer();
      join();
      hide(60_000);
      socket().drop();
      hide(2000);
      draw(RECONNECT_DELAY - 2000);
      join();

      expect(frames).toEqual([]);
    });
  });

  describe("ending", () => {
    it("closes the connection and leaves nothing running", () => {
      watchVisualizer();
      join();
      socket().waveform(20);
      stop();

      expect(socket().readyState).toBe(3);
      expect(drawing).toBeUndefined();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("leaves nothing running when it comes while the connection is away", async () => {
      watchVisualizer();
      join();
      socket().drop();
      stop();
      await select("attic");
      hide(60_000);

      expect(FakeSocket.opened).toHaveLength(1);
      expect(drawing).toBeUndefined();
      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
