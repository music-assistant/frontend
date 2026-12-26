import {
  connectRemote,
  tryConnect,
  waitForApiConnection,
} from "@/helpers/server_connection";
import { api } from "@/plugins/api";
import type { ServerInfoMessage } from "@/plugins/api/interfaces";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connectRemote: vi.fn(),
  hasGuestConnectionContext: vi.fn(),
}));

vi.mock("@/plugins/api", async () => {
  const { ref } = await import("vue");
  return { api: { serverInfo: ref() } };
});
vi.mock("@/plugins/remote", () => ({
  remoteConnectionManager: { connectRemote: mocks.connectRemote },
}));
vi.mock("@/helpers/remembered_connection", () => ({
  hasGuestConnectionContext: mocks.hasGuestConnectionContext,
}));

class FakeSocket {
  static last: FakeSocket;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  close = vi.fn();

  constructor(public url: string) {
    FakeSocket.last = this;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.spyOn(console, "debug").mockImplementation(() => {});
  api.serverInfo.value = undefined;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("tryConnect", () => {
  it("is true for a socket that opens, and closes it again", async () => {
    const result = tryConnect("ws://ma.local:8095/ws");
    FakeSocket.last.onopen!();

    expect(await result).toBe(true);
    expect(FakeSocket.last.url).toBe("ws://ma.local:8095/ws");
    expect(FakeSocket.last.close).toHaveBeenCalledOnce();
  });

  it("is false for a socket that fails", async () => {
    const result = tryConnect("ws://ma.local:8095/ws");
    FakeSocket.last.onerror!();

    expect(await result).toBe(false);
  });

  it("gives up on a silent socket after the timeout and closes it", async () => {
    let answer: boolean | undefined;
    void tryConnect("ws://ma.local:8095/ws", 3000).then((value) => {
      answer = value;
    });

    await vi.advanceTimersByTimeAsync(2999);
    expect(answer).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(answer).toBe(false);
    expect(FakeSocket.last.close).toHaveBeenCalledOnce();
  });
});

describe("waitForApiConnection", () => {
  it("is true once the server has sent its info", async () => {
    const result = waitForApiConnection(1000);
    api.serverInfo.value = { server_id: "server-1" } as ServerInfoMessage;

    expect(await result).toBe(true);
  });

  it("is false when the info takes longer than the timeout", async () => {
    const result = waitForApiConnection(1000);
    await vi.advanceTimersByTimeAsync(1000);

    expect(await result).toBe(false);
  });
});

describe("connectRemote", () => {
  it("remembers the remote ID of a regular session", async () => {
    mocks.hasGuestConnectionContext.mockReturnValue(false);

    await connectRemote("REMOTE-ID");

    expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith("REMOTE-ID");
  });

  it("does not remember the remote ID of a guest", async () => {
    mocks.hasGuestConnectionContext.mockReturnValue(true);

    await connectRemote("REMOTE-ID");

    expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith("REMOTE-ID", {
      remember: false,
    });
  });
});
