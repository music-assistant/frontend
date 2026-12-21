import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventType, type ServerInfoMessage } from "@/plugins/api/interfaces";
import { MusicAssistantApi } from "@/plugins/api";

const serverInfo = { server_id: "server-id" } as ServerInfoMessage;

/** Deliver ServerInfo the way the api records it and tells its listeners. */
function receiveServerInfo(api: MusicAssistantApi) {
  api.serverInfo.value = serverInfo;
  api.signalEvent({
    event: EventType.CONNECTED,
    object_id: "",
    data: serverInfo,
  });
}

describe("waitForServerInfo", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves at once on a connection that already has ServerInfo", async () => {
    const api = new MusicAssistantApi();
    api.serverInfo.value = serverInfo;

    await expect(api.waitForServerInfo(1000)).resolves.toBe(true);
  });

  it("resolves as soon as ServerInfo arrives", async () => {
    const api = new MusicAssistantApi();
    const waiting = api.waitForServerInfo(1000);

    vi.advanceTimersByTime(101);
    receiveServerInfo(api);

    await expect(waiting).resolves.toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up after the deadline and stops listening", async () => {
    const api = new MusicAssistantApi();
    const waiting = api.waitForServerInfo(1000);

    vi.advanceTimersByTime(1000);

    await expect(waiting).resolves.toBe(false);
    expect(api["eventCallbacks"]).toHaveLength(0);
  });

  it("resolves every wait on the same ServerInfo", async () => {
    const api = new MusicAssistantApi();
    const first = api.waitForServerInfo(1000);
    const second = api.waitForServerInfo(1000);

    receiveServerInfo(api);

    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
    expect(api["eventCallbacks"]).toHaveLength(0);
  });
});
