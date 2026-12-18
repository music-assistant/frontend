import { afterEach, describe, expect, it, vi } from "vitest";

import { WebRTCTransport } from "../../src/plugins/remote/webrtc-transport";

const OPEN_TIMEOUT_MS = 10000;

class FakeDataChannel {
  readyState: RTCDataChannelState = "connecting";
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  open(): void {
    this.readyState = "open";
    this.onopen?.();
  }

  close(): void {
    if (this.readyState === "closed") return;
    this.readyState = "closed";
    this.onclose?.();
  }
}

function makeTransport(): {
  transport: WebRTCTransport;
  channel: FakeDataChannel;
} {
  const transport = new WebRTCTransport({
    signalingServerUrl: "wss://example.invalid/ws",
    remoteId: "TEST-REMOTE-ID",
  });
  const channel = new FakeDataChannel();
  (transport as unknown as { peerConnection: unknown }).peerConnection = {
    connectionState: "connected",
    createDataChannel: () => channel,
  };
  return { transport, channel };
}

describe("WebRTCTransport.openDataChannel", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("resolves null at once when the server closes the channel before it opens", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { transport, channel } = makeTransport();

    const opening = transport.openDataChannel("ws:not_registered:1");
    channel.close();

    await expect(opening).resolves.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves a close after opening to the caller's handler", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { transport, channel } = makeTransport();

    const opening = transport.openDataChannel("ws:milkdrop_visualizer:1");
    channel.open();
    const opened = await opening;
    const onclose = vi.fn();
    opened!.onclose = onclose;
    channel.close();

    expect(opened).toBe(channel);
    expect(onclose).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
  });

  it("leaves an error after opening to the caller's close handler", async () => {
    const { transport, channel } = makeTransport();

    const opening = transport.openDataChannel("http_proxy");
    channel.open();
    const opened = await opening;
    const onclose = vi.fn();
    opened!.onclose = onclose;
    channel.onerror?.(new Event("error"));
    channel.close();

    expect(onclose).toHaveBeenCalledOnce();
  });

  it("closes a channel that never opens and rejects after the timeout", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { transport, channel } = makeTransport();

    const opening = transport.openDataChannel("ws:milkdrop_visualizer:1");
    const rejected = expect(opening).rejects.toThrow("open timeout");
    vi.advanceTimersByTime(OPEN_TIMEOUT_MS);

    await rejected;
    expect(channel.readyState).toBe("closed");
  });
});
