import {
  connectPageBridge,
  type PageBridgeHost,
  TITLE_LENGTH,
  TOAST_LENGTH,
} from "@/helpers/provider-page/bridge";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { relayMock, toastMock } = vi.hoisted(() => ({
  relayMock: vi.fn(),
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
vi.mock("vue-sonner", () => ({ toast: toastMock }));

describe("connectPageBridge", () => {
  let frame: HTMLIFrameElement;
  let posted: ReturnType<typeof vi.fn>;
  let host: PageBridgeHost;
  let disconnect: () => void;

  const fromFrame = (data: unknown, source: unknown = frame.contentWindow) =>
    window.dispatchEvent(
      new MessageEvent("message", { data, source: source as Window }),
    );
  const load = () => frame.dispatchEvent(new Event("load"));
  const messages = () => posted.mock.calls.map(([message]) => message);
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
    posted = vi.fn();
    frame.contentWindow!.postMessage = posted as never;
    host = {
      instanceId: "stats--1",
      label: () => "Listening stats",
      open: vi.fn(),
      openWindow: vi.fn(),
      setTitle: vi.fn(),
      openItem: vi.fn(async () => true),
      navigate: vi.fn(async () => false),
      left: vi.fn(),
    };
    disconnect = connectPageBridge(frame, host);
  });

  afterEach(() => {
    disconnect();
    frame.remove();
    vi.useRealTimers();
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

      fromFrame(fetchMessage(7));

      await vi.waitFor(() =>
        expect(messages().at(-1)).toEqual({ op: "end", id: 7 }),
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
      expect(messages().map((message) => message.op)).toEqual([
        "response",
        "chunk",
        "chunk",
        "end",
      ]);
      expect(messages()[0]).toEqual({
        op: "response",
        id: 7,
        status: 200,
        statusText: "",
        contentType: "text/event-stream",
      });
      expect(new TextDecoder().decode(messages()[2].bytes)).toBe("data: 2\n\n");
    });

    it("fails in the page when the relay refuses it", async () => {
      relayMock.mockRejectedValue(new TypeError("not for the page"));

      fromFrame(fetchMessage(3));

      await vi.waitFor(() =>
        expect(messages()).toEqual([
          { op: "error", id: 3, message: "TypeError: not for the page" },
        ]),
      );
    });
  });

  describe("the sender check", () => {
    it("ignores a message from anywhere but the frame", () => {
      fromFrame(fetchMessage(), window);
      fromFrame(fetchMessage(), null);

      expect(relayMock).not.toHaveBeenCalled();
    });

    it("ignores a message it does not know, or a request it cannot read", () => {
      fromFrame({ op: "constructor" });
      fromFrame({ op: "toString" });
      fromFrame("fetch");
      fromFrame({ ...fetchMessage(), body: "text" });
      fromFrame({ ...fetchMessage(), id: "1" });

      expect(relayMock).not.toHaveBeenCalled();
    });

    it("handles the page's messages before the frame has loaded", () => {
      relayMock.mockReturnValue(new Promise(() => {}));

      fromFrame(fetchMessage());

      expect(relayMock).toHaveBeenCalledOnce();
    });
  });

  describe("a second document in the frame", () => {
    it("stops the bridge, aborts the page's requests and tells the host", () => {
      relayMock.mockReturnValue(new Promise(() => {}));
      load();
      fromFrame(fetchMessage());
      const signal: AbortSignal = relayMock.mock.calls[0][2];

      load();
      fromFrame(fetchMessage(2));
      fromFrame({ op: "title", text: "Hijacked" });

      expect(signal.aborted).toBe(true);
      expect(host.left).toHaveBeenCalledOnce();
      expect(relayMock).toHaveBeenCalledOnce();
      expect(host.setTitle).not.toHaveBeenCalled();
    });

    it("is not the first document, which gets the theme", () => {
      load();

      expect(messages()).toEqual([
        expect.objectContaining({ op: "theme", tokens: expect.any(Object) }),
      ]);
      expect(host.left).not.toHaveBeenCalled();
    });
  });

  it("disconnects: aborts the page's requests and stops listening", () => {
    relayMock.mockReturnValue(new Promise(() => {}));
    fromFrame(fetchMessage());
    const signal: AbortSignal = relayMock.mock.calls[0][2];

    disconnect();
    fromFrame(fetchMessage(2));

    expect(signal.aborted).toBe(true);
    expect(relayMock).toHaveBeenCalledOnce();
  });

  describe("toasts", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
    });

    it("are titled with the page's label and capped in length", () => {
      fromFrame({ op: "toast", message: "x".repeat(300), type: "success" });

      expect(toastMock.success).toHaveBeenCalledExactlyOnceWith(
        "Listening stats",
        { description: "x".repeat(TOAST_LENGTH) },
      );
    });

    it("show at most one per second", () => {
      fromFrame({ op: "toast", message: "one" });
      vi.advanceTimersByTime(999);
      fromFrame({ op: "toast", message: "two" });
      vi.advanceTimersByTime(1);
      fromFrame({ op: "toast", message: "three" });

      expect(toastMock.info.mock.calls.map(([, o]) => o.description)).toEqual([
        "one",
        "three",
      ]);
    });

    it("are plain information for a type the app does not know", () => {
      fromFrame({ op: "toast", message: "hi", type: "dismiss" });

      expect(toastMock.info).toHaveBeenCalledOnce();
    });
  });

  it("shows the page's title, capped in length", () => {
    fromFrame({ op: "title", text: "y".repeat(100) });

    expect(host.setTitle).toHaveBeenCalledExactlyOnceWith(
      "y".repeat(TITLE_LENGTH),
    );
  });

  it("answers whether an item opened, and whether the app went to a path", async () => {
    fromFrame({ op: "openItem", id: 4, uri: "library://album/1" });
    fromFrame({ op: "navigate", id: 5, path: "/provider-page/x/" });

    await vi.waitFor(() => expect(messages()).toHaveLength(2));
    expect(host.openItem).toHaveBeenCalledWith("library://album/1");
    expect(host.navigate).toHaveBeenCalledWith("/provider-page/x/");
    expect(messages()).toEqual([
      { op: "done", id: 4, ok: true },
      { op: "done", id: 5, ok: false },
    ]);
  });

  it("opens the page's links on the route or in its own window", () => {
    fromFrame({ op: "open", path: "chapters?x=1" });
    fromFrame({ op: "window", path: "host" });

    expect(host.open).toHaveBeenCalledExactlyOnceWith("chapters?x=1");
    expect(host.openWindow).toHaveBeenCalledExactlyOnceWith("host");
  });
});
