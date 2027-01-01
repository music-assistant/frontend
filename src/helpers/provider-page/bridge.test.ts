import {
  connectPageBridge,
  type PageBridgeHost,
  TITLE_LENGTH,
  TOAST_LENGTH,
} from "@/helpers/provider-page/bridge";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { relayMock, watchMock, toastMock } = vi.hoisted(() => ({
  relayMock: vi.fn(),
  watchMock: vi.fn(),
  toastMock: {
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/helpers/provider-page/relay", () => ({
  relayPageRequest: relayMock,
}));
vi.mock("@/helpers/provider-page/visualizer", () => ({
  watchPageVisualizer: watchMock,
}));
vi.mock("vue-sonner", () => ({ toast: toastMock }));

type PageMessage = Record<string, unknown>;

const TOKEN = "f00d";

describe("connectPageBridge", () => {
  let frame: HTMLIFrameElement;
  let host: PageBridgeHost;
  let disconnect: () => void;
  const ports: MessagePort[] = [];

  // a bridge client connecting: the page's end of its channel, and what the
  // app sends to it
  const connect = (
    data: unknown = { op: "connect", token: TOKEN },
    source: unknown = frame.contentWindow,
  ) => {
    const channel = new MessageChannel();
    const received: PageMessage[] = [];
    channel.port1.onmessage = (event) => received.push(event.data);
    ports.push(channel.port1);
    window.dispatchEvent(
      new MessageEvent("message", {
        data,
        source: source as Window,
        ports: [channel.port2],
      }),
    );
    return { port: channel.port1, received };
  };
  const load = () => frame.dispatchEvent(new Event("load"));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  const fetchMessage = (id = 1) => ({
    op: "fetch",
    id,
    url: "https://page.invalid/api/state",
    method: "GET",
    headers: { accept: "application/json" },
    body: null,
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    frame = document.createElement("iframe");
    // the test fires the frame's loads itself, once its empty page has loaded
    const loaded = new Promise((resolve) =>
      frame.addEventListener("load", resolve, { once: true }),
    );
    document.body.appendChild(frame);
    await loaded;
    host = {
      instanceId: "stats--1",
      label: () => "Listening stats",
      open: vi.fn(),
      openWindow: vi.fn(),
      setTitle: vi.fn(),
      openItem: vi.fn(async () => true),
      navigate: vi.fn(async () => false),
      pick: vi.fn(async () => ["library://track/1"]),
      left: vi.fn(),
    };
    disconnect = connectPageBridge(frame, TOKEN, host);
  });

  afterEach(() => {
    disconnect();
    for (const port of ports.splice(0)) port.close();
    frame.remove();
  });

  describe("connecting", () => {
    it("takes the document that connects with its token, and gives it the theme", async () => {
      const page = connect();

      await vi.waitFor(() =>
        expect(page.received).toEqual([
          expect.objectContaining({ op: "theme", tokens: expect.any(Object) }),
        ]),
      );
    });

    it.each([
      ["another token", { op: "connect", token: "beef" }, "frame"],
      ["no token", { op: "connect" }, "frame"],
      ["another message", fetchMessage(), "frame"],
      ["another window", { op: "connect", token: TOKEN }, "window"],
      ["no window", { op: "connect", token: TOKEN }, "none"],
    ])("ignores a connect with %s", async (_case, data, from) => {
      const source = { frame: frame.contentWindow, window, none: null }[from];
      const stranger = connect(data, source);
      stranger.port.postMessage(fetchMessage());

      // the document the app built still connects after it
      const page = connect();
      await vi.waitFor(() => expect(page.received).toHaveLength(1));
      await settle();
      expect(stranger.received).toEqual([]);
      expect(relayMock).not.toHaveBeenCalled();
    });

    it("takes one connect only, so a later document cannot take over", async () => {
      const page = connect();
      const later = connect();
      later.port.postMessage({ op: "title", text: "Hijacked" });

      await vi.waitFor(() => expect(page.received).toHaveLength(1));
      await settle();
      expect(later.received).toEqual([]);
      expect(host.setTitle).not.toHaveBeenCalled();
    });

    it("handles nothing a frame posts to the window but its connect", async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { op: "title", text: "Posted" },
          source: frame.contentWindow,
        }),
      );
      await settle();

      expect(host.setTitle).not.toHaveBeenCalled();
    });
  });

  it("ignores what a page sent before it disconnected but arrives after", () => {
    const port = {
      postMessage: vi.fn(),
      close: vi.fn(),
    } as Partial<MessagePort>;
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { op: "connect", token: TOKEN },
        source: frame.contentWindow,
        ports: [port as MessagePort],
      }),
    );
    disconnect();
    const late = new MessageEvent("message", {
      data: { op: "watchVisualizer", id: 1 },
    });
    port.onmessage!.call(port as MessagePort, late);

    expect(watchMock).not.toHaveBeenCalled();
  });

  describe("once connected", () => {
    let page: ReturnType<typeof connect>;
    const send = (message: unknown) => page.port.postMessage(message);
    // the port keeps the order of its messages, so once this title shows,
    // every message sent before it was handled
    let sentinels = 0;
    const handled = async () => {
      const text = `sentinel ${++sentinels}`;
      send({ op: "title", text });
      await vi.waitFor(() =>
        expect(host.setTitle).toHaveBeenLastCalledWith(text),
      );
    };
    const answers = () => page.received.filter(({ op }) => op !== "theme");

    beforeEach(async () => {
      page = connect();
      await vi.waitFor(() => expect(page.received).toHaveLength(1));
    });

    describe("a request of the page", () => {
      it("is relayed, and its answer reaches the page as it arrives", async () => {
        const encoder = new TextEncoder();
        relayMock.mockResolvedValue(
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(encoder.encode("data: 1\n\n"));
                controller.enqueue(encoder.encode("data: 2\n\n"));
                controller.close();
              },
            }),
            { status: 200, headers: { "content-type": "text/event-stream" } },
          ),
        );

        send(fetchMessage(7));

        await vi.waitFor(() =>
          expect(answers().at(-1)).toEqual({ op: "end", id: 7 }),
        );
        expect(relayMock).toHaveBeenCalledWith(
          "stats--1",
          {
            url: "https://page.invalid/api/state",
            method: "GET",
            headers: { accept: "application/json" },
            body: null,
          },
          expect.any(AbortSignal),
        );
        expect(answers().map((message) => message.op)).toEqual([
          "response",
          "chunk",
          "chunk",
          "end",
        ]);
        expect(answers()[0]).toEqual({
          op: "response",
          id: 7,
          status: 200,
          statusText: "",
          contentType: "text/event-stream",
        });
        expect(new TextDecoder().decode(answers()[2].bytes as Uint8Array)).toBe(
          "data: 2\n\n",
        );
      });

      it("fails in the page when the relay refuses it", async () => {
        relayMock.mockRejectedValue(new TypeError("not for the page"));

        send(fetchMessage(3));

        await vi.waitFor(() =>
          expect(answers()).toEqual([
            { op: "error", id: 3, message: "TypeError: not for the page" },
          ]),
        );
      });

      it("is aborted when the page drops it, and gets no answer", async () => {
        relayMock.mockImplementation(
          (_instance, _request, signal: AbortSignal) =>
            new Promise((_resolve, reject) =>
              signal.addEventListener("abort", () => reject(signal.reason)),
            ),
        );

        send(fetchMessage(5));
        await vi.waitFor(() => expect(relayMock).toHaveBeenCalledOnce());
        send({ op: "abort", id: 5 });
        await handled();

        expect((relayMock.mock.calls[0][2] as AbortSignal).aborted).toBe(true);
        await settle();
        expect(answers()).toEqual([]);
      });

      it("ignores a message it does not know, or a request it cannot read", async () => {
        send({ op: "constructor" });
        send({ op: "toString" });
        send("fetch");
        send({ ...fetchMessage(), body: "text" });
        send({ ...fetchMessage(), id: "1" });
        send({ op: "abort", id: 99 });
        await handled();

        expect(relayMock).not.toHaveBeenCalled();
      });
    });

    describe("a second document in the frame", () => {
      it("stops the bridge, drops what is under way for the page and tells the host", async () => {
        relayMock.mockReturnValue(new Promise(() => {}));
        load();
        send(fetchMessage());
        await vi.waitFor(() => expect(relayMock).toHaveBeenCalledOnce());
        const signal: AbortSignal = relayMock.mock.calls[0][2];
        send({ op: "openItem", id: 4, uri: "library://album/1" });
        await vi.waitFor(() => expect(host.openItem).toHaveBeenCalledOnce());
        const itemSignal = vi.mocked(host.openItem).mock.calls[0][1];

        load();
        send({ op: "title", text: "Hijacked" });
        await settle();

        expect(signal.aborted).toBe(true);
        expect(itemSignal.aborted).toBe(true);
        expect(host.left).toHaveBeenCalledOnce();
        expect(host.setTitle).not.toHaveBeenCalled();
      });

      it("is not the first document", () => {
        load();

        expect(host.left).not.toHaveBeenCalled();
      });
    });

    it("disconnects: drops what is under way for the page and stops listening", async () => {
      relayMock.mockReturnValue(new Promise(() => {}));
      send(fetchMessage());
      await vi.waitFor(() => expect(relayMock).toHaveBeenCalledOnce());
      const signal: AbortSignal = relayMock.mock.calls[0][2];

      disconnect();
      send(fetchMessage(2));
      await settle();

      expect(signal.aborted).toBe(true);
      expect(relayMock).toHaveBeenCalledOnce();
    });

    describe("toasts", () => {
      let now = 0;

      beforeEach(() => {
        // a spy, since vi.waitFor moves fake timers along as it waits
        vi.spyOn(Date, "now").mockImplementation(() => now);
      });

      afterEach(() => {
        vi.mocked(Date.now).mockRestore();
      });

      it("are titled with the page's label and capped in length", async () => {
        send({ op: "toast", message: "x".repeat(300), type: "success" });
        await handled();

        expect(toastMock.success).toHaveBeenCalledExactlyOnceWith(
          "Listening stats",
          { description: "x".repeat(TOAST_LENGTH) },
        );
      });

      it("show at most one per second", async () => {
        send({ op: "toast", message: "one" });
        await handled();
        now += 999;
        send({ op: "toast", message: "two" });
        await handled();
        now += 1;
        send({ op: "toast", message: "three" });
        await handled();

        expect(
          toastMock.info.mock.calls.map(([, options]) => options.description),
        ).toEqual(["one", "three"]);
      });

      it("are plain information for a type the app does not know", async () => {
        send({ op: "toast", message: "hi", type: "dismiss" });
        await handled();

        expect(toastMock.info).toHaveBeenCalledOnce();
      });
    });

    it("shows the page's title, capped in length", async () => {
      send({ op: "title", text: "y".repeat(100) });

      await vi.waitFor(() =>
        expect(host.setTitle).toHaveBeenCalledExactlyOnceWith(
          "y".repeat(TITLE_LENGTH),
        ),
      );
    });

    it("answers whether an item opened, and whether the app went to a path", async () => {
      send({ op: "openItem", id: 4, uri: "library://album/1" });
      send({ op: "navigate", id: 5, path: "/provider-page/x/" });

      await vi.waitFor(() => expect(answers()).toHaveLength(2));
      expect(host.openItem).toHaveBeenCalledWith(
        "library://album/1",
        expect.objectContaining({ aborted: false }),
      );
      expect(host.navigate).toHaveBeenCalledWith("/provider-page/x/");
      expect(answers()).toEqual([
        { op: "done", id: 4, ok: true },
        { op: "done", id: 5, ok: false },
      ]);
    });

    describe("a picker", () => {
      it("lets the user pick the searchable types the page asks for, in the app's order", async () => {
        send({
          op: "pick",
          id: 6,
          mediaTypes: ["playlist", "folder", "track", "track"],
          multiple: true,
        });

        await vi.waitFor(() =>
          expect(answers()).toEqual([
            { op: "picked", id: 6, uris: ["library://track/1"] },
          ]),
        );
        expect(host.pick).toHaveBeenCalledExactlyOnceWith(
          { mediaTypes: ["track", "playlist"], multiple: true },
          expect.objectContaining({ aborted: false }),
        );
      });

      it("picks one track, album, artist or playlist when the page names nothing", async () => {
        send({ op: "pick", id: 6 });

        await vi.waitFor(() => expect(answers()).toHaveLength(1));
        expect(host.pick).toHaveBeenCalledWith(
          {
            mediaTypes: ["track", "artist", "album", "playlist"],
            multiple: false,
          },
          expect.any(AbortSignal),
        );
      });

      it("answers none without a dialog when the page asks for nothing it may pick", async () => {
        send({ op: "pick", id: 6, mediaTypes: ["folder"] });
        send({ op: "pick", id: 7, mediaTypes: [] });

        await vi.waitFor(() =>
          expect(answers()).toEqual([
            { op: "picked", id: 6, uris: [] },
            { op: "picked", id: 7, uris: [] },
          ]),
        );
        expect(host.pick).not.toHaveBeenCalled();
      });

      it("opens one at a time: a second asks nothing and gets none", async () => {
        let finish = (_uris: string[]) => {};
        vi.mocked(host.pick).mockImplementationOnce(
          () => new Promise((resolve) => (finish = resolve)),
        );
        send({ op: "pick", id: 6 });
        await vi.waitFor(() => expect(host.pick).toHaveBeenCalledOnce());

        send({ op: "pick", id: 7 });
        await vi.waitFor(() =>
          expect(answers()).toEqual([{ op: "picked", id: 7, uris: [] }]),
        );

        finish(["library://album/2"]);
        send({ op: "pick", id: 8 });
        await vi.waitFor(() => expect(answers()).toHaveLength(3));
        expect(answers().slice(1)).toEqual([
          { op: "picked", id: 6, uris: ["library://album/2"] },
          { op: "picked", id: 8, uris: ["library://track/1"] },
        ]);
        expect(host.pick).toHaveBeenCalledTimes(2);
      });

      it("closes once the bridge disconnects", async () => {
        vi.mocked(host.pick).mockReturnValueOnce(new Promise(() => {}));
        send({ op: "pick", id: 6 });
        await vi.waitFor(() => expect(host.pick).toHaveBeenCalledOnce());
        const signal = vi.mocked(host.pick).mock.calls[0][1];

        disconnect();

        expect(signal.aborted).toBe(true);
      });
    });

    describe("a watch of the visualizer", () => {
      const stops: ReturnType<typeof vi.fn>[] = [];

      beforeEach(() => {
        stops.length = 0;
        watchMock.mockImplementation(() => {
          const stop = vi.fn();
          stops.push(stop);
          return stop;
        });
      });

      it("gets the types the page asks for, as far as the app knows them", async () => {
        send({
          op: "watchVisualizer",
          id: 6,
          types: ["color", "video", "beat", "beat", 7],
          player: "kitchen",
        });
        await handled();

        expect(watchMock).toHaveBeenCalledExactlyOnceWith(
          { types: ["beat", "color"], player: "kitchen" },
          expect.any(Function),
        );
      });

      it.each([
        ["nothing", {}],
        ["something else than a list and a name", { types: "peak", player: 5 }],
      ])(
        "gets the waveform, beats and colors of the selected player when the page names %s",
        async (_case, options) => {
          send({ op: "watchVisualizer", id: 6, ...options });
          await handled();

          expect(watchMock).toHaveBeenCalledExactlyOnceWith(
            { types: ["waveform", "beat", "color"], player: undefined },
            expect.any(Function),
          );
        },
      );

      it("does not start without an id, or for nothing the app knows", async () => {
        send({ op: "watchVisualizer", types: ["beat"] });
        send({ op: "watchVisualizer", id: 6, types: ["video"] });
        send({ op: "watchVisualizer", id: 7, types: [] });
        await handled();

        expect(watchMock).not.toHaveBeenCalled();
      });

      it("sends the page its frames, and moves their data there", async () => {
        send({ op: "watchVisualizer", id: 6 });
        await handled();
        const onFrame = watchMock.mock.calls[0][1];
        const samples = Uint8Array.of(1, 2, 3);
        onFrame({ type: "waveform", samples, sampleRate: 44100 }, [
          samples.buffer,
        ]);
        onFrame({ type: "stopped" }, []);

        await vi.waitFor(() =>
          expect(answers()).toEqual([
            {
              op: "visualizer",
              id: 6,
              frame: {
                type: "waveform",
                samples: Uint8Array.of(1, 2, 3),
                sampleRate: 44100,
              },
            },
            { op: "visualizer", id: 6, frame: { type: "stopped" } },
          ]),
        );
        expect(samples.byteLength).toBe(0);
      });

      it("ends as the page starts another one, whatever that asks for", async () => {
        send({ op: "watchVisualizer", id: 6 });
        send({ op: "watchVisualizer", id: 7 });
        await handled();
        expect(stops.map((stop) => stop.mock.calls.length)).toEqual([1, 0]);

        send({ op: "watchVisualizer", id: 8, types: ["video"] });
        await handled();
        expect(stops[1]).toHaveBeenCalledOnce();
      });

      it.each([
        ["the page stops it", () => send({ op: "stopVisualizer" })],
        ["the bridge disconnects", () => disconnect()],
        [
          "the page leaves the frame",
          () => {
            load();
            load();
          },
        ],
      ])("ends once %s", async (_case, end) => {
        send({ op: "watchVisualizer", id: 6 });
        await handled();
        expect(stops[0]).not.toHaveBeenCalled();

        end();

        await vi.waitFor(() => expect(stops[0]).toHaveBeenCalledOnce());
      });
    });

    it("opens the page's links on the route or in its own window", async () => {
      send({ op: "open", path: "chapters?x=1" });
      send({ op: "window", path: "host" });
      await handled();

      expect(host.open).toHaveBeenCalledExactlyOnceWith("chapters?x=1");
      expect(host.openWindow).toHaveBeenCalledExactlyOnceWith("host");
    });
  });
});
