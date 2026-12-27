import {
  afterEach,
  assert,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const bridge = vi.hoisted(() => {
  let release: () => void = () => {};
  return {
    httpProxyBridge: {
      initialize: vi.fn(),
      ensureReady: vi.fn(
        () =>
          new Promise<void>((resolve) => {
            release = resolve;
          }),
      ),
      setTransport: vi.fn().mockResolvedValue(undefined),
    },
    releaseWorker: () => release(),
  };
});

vi.mock("@/plugins/remote/http-proxy", () => ({
  httpProxyBridge: bridge.httpProxyBridge,
}));

import { remoteConnectionManager } from "@/plugins/remote/connection-manager";

class FakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: FakeSocket[] = [];

  readyState = FakeSocket.CONNECTING;
  sent: { type: string }[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;

  constructor() {
    FakeSocket.instances.push(this);
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }

  close(): void {
    this.closed = true;
    this.readyState = FakeSocket.CLOSED;
  }

  open(): void {
    this.readyState = FakeSocket.OPEN;
    this.onopen?.();
  }

  async fail(): Promise<void> {
    this.readyState = FakeSocket.CLOSED;
    this.onerror?.();
    // Browsers drain microtasks between the error and close events.
    await flushMicrotasks();
    this.onclose?.();
  }

  reply(message: object): void {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

const flushMicrotasks = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

const startRemote = () =>
  remoteConnectionManager.connectRemote("REMOTE", { remember: false });

/** Ends a pending connect() through a signaling error instead of its 30 s timeout. */
const failConnect = async (
  socket: FakeSocket,
  connecting: Promise<void>,
): Promise<void> => {
  socket.reply({ type: "error", error: "test done" });
  await expect(connecting).rejects.toThrow("test done");
};

describe("remoteConnectionManager.connectRemote signaling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FakeSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    remoteConnectionManager.disconnect();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("opens signaling during worker readiness and sends the request only on connect", async () => {
    const pending = startRemote();
    expect(FakeSocket.instances).toHaveLength(1);
    const [socket] = FakeSocket.instances;
    socket.open();
    await flushMicrotasks();
    expect(socket.sent).toEqual([]);
    expect(bridge.httpProxyBridge.setTransport).not.toHaveBeenCalled();

    bridge.releaseWorker();
    const transport = await pending;
    assert.isNotNull(transport);
    expect(socket.sent).toEqual([]);

    const connecting = transport.connect();
    await flushMicrotasks();
    expect(FakeSocket.instances).toHaveLength(1);
    expect(socket.sent).toEqual([
      expect.objectContaining({ type: "connect-request", remoteId: "REMOTE" }),
    ]);
    await failConnect(socket, connecting);
  });

  it("reuses a socket that is still opening when connect starts", async () => {
    const pending = startRemote();
    bridge.releaseWorker();
    const transport = await pending;
    assert.isNotNull(transport);

    const connecting = transport.connect();
    await flushMicrotasks();
    expect(FakeSocket.instances).toHaveLength(1);

    const [socket] = FakeSocket.instances;
    socket.open();
    await flushMicrotasks();
    expect(socket.sent).toEqual([
      expect.objectContaining({ type: "connect-request" }),
    ]);
    await failConnect(socket, connecting);
  });

  it("closes the early socket when disconnected during readiness", async () => {
    const pending = startRemote();
    const [socket] = FakeSocket.instances;

    remoteConnectionManager.disconnect();
    expect(socket.closed).toBe(true);

    bridge.releaseWorker();
    await expect(pending).resolves.toBeNull();
    expect(bridge.httpProxyBridge.setTransport).toHaveBeenCalledExactlyOnceWith(
      null,
    );
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it("discards an attempt cancelled while remote mode is being acknowledged", async () => {
    const ack = Promise.withResolvers<void>();
    bridge.httpProxyBridge.setTransport.mockReturnValueOnce(ack.promise);
    const pending = startRemote();
    bridge.releaseWorker();
    await flushMicrotasks();
    expect(bridge.httpProxyBridge.setTransport).toHaveBeenCalledOnce();
    remoteConnectionManager.disconnect();
    ack.resolve();
    await expect(pending).resolves.toBeNull();
    expect(FakeSocket.instances[0].closed).toBe(true);
  });

  it("drops a failed early socket without retrying, then connect opens a fresh one", async () => {
    vi.useFakeTimers();
    const pending = startRemote();
    await FakeSocket.instances[0].fail();
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.instances).toHaveLength(1);

    bridge.releaseWorker();
    const transport = await pending;
    assert.isNotNull(transport);
    const connecting = transport.connect();
    expect(FakeSocket.instances).toHaveLength(2);

    const socket = FakeSocket.instances[1];
    socket.open();
    await flushMicrotasks();
    await failConnect(socket, connecting);
  });
});
