import {
  connectDashboardViewer,
  type DashboardConnector,
  getDashboardConnectionTarget,
} from "@/helpers/dashboard_connection";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const LOCAL_URL = "http://192.168.1.10:8095";
const REMOTE_ID = "ABCDEFGH1234512345ABCDEFGH";
const BOTH = { localUrl: LOCAL_URL, remoteId: REMOTE_ID };

const steps: string[] = [];
let imageAnswer: "loads" | "blocked" | "hangs";
let refusedStep: string | null;

function connector(name: string, answer: boolean | Error): DashboardConnector {
  return {
    connect: vi.fn(async () => {
      steps.push(`${name} connect`);
      if (typeof answer === "boolean") return answer;
      throw answer;
    }),
    disconnect: vi.fn(() => {
      steps.push(`${name} disconnect`);
    }),
  };
}

class ImageStub {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(url: string) {
    steps.push(`image ${url}`);
    if (imageAnswer === "hangs") return;
    queueMicrotask(() =>
      imageAnswer === "loads" ? this.onload?.() : this.onerror?.(),
    );
  }
}

const closeProbe = vi.fn();

class PeerConnectionStub {
  createDataChannel() {
    if (refusedStep === "createDataChannel") throw new Error("refused");
  }
  async createOffer() {
    return {};
  }
  async setLocalDescription() {
    if (refusedStep === "setLocalDescription") throw new Error("refused");
  }
  close = closeProbe;
}

beforeEach(() => {
  steps.length = 0;
  imageAnswer = "loads";
  refusedStep = null;
  closeProbe.mockClear();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("Image", ImageStub);
  vi.stubGlobal("RTCPeerConnection", PeerConnectionStub);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getDashboardConnectionTarget", () => {
  const read = (query: string, onHostedApp = true) =>
    getDashboardConnectionTarget(new URLSearchParams(query), onHostedApp);

  it("reads the local address and the remote ID", () => {
    expect(
      read(
        `remote_id=${REMOTE_ID.toLowerCase()}&local_url=${encodeURIComponent(LOCAL_URL)}`,
      ),
    ).toEqual(BOTH);
  });

  it("drops a trailing slash of the local address", () => {
    expect(read(`local_url=${LOCAL_URL}/`)?.localUrl).toBe(LOCAL_URL);
  });

  it.each(["javascript:alert(1)", "192.168.1.10:8095", ""])(
    "ignores the local address %j",
    (address) => {
      expect(read(`local_url=${encodeURIComponent(address)}`)).toBeNull();
    },
  );

  it("ignores a remote ID of the wrong length", () => {
    expect(read(`remote_id=ABC&local_url=${LOCAL_URL}`)).toEqual({
      localUrl: LOCAL_URL,
      remoteId: null,
    });
    expect(read("remote_id=ABC")).toBeNull();
  });

  it("ignores the local address outside the hosted app", () => {
    expect(read(`local_url=${LOCAL_URL}`, false)).toBeNull();
    expect(
      read(`remote_id=${REMOTE_ID}&local_url=${LOCAL_URL}`, false),
    ).toEqual({ localUrl: null, remoteId: REMOTE_ID });
  });
});

describe("connectDashboardViewer", () => {
  it("stops at a direct connection that also loads images", async () => {
    const direct = connector("direct", true);
    const remote = connector("remote", true);

    expect(await connectDashboardViewer(BOTH, { direct, remote })).toEqual({
      status: "connected",
    });
    expect(direct.connect).toHaveBeenCalledExactlyOnceWith(LOCAL_URL, 4000);
    expect(steps).toEqual([
      "direct connect",
      `image ${LOCAL_URL}/pwa-192x192.png`,
    ]);
  });

  it.each([
    ["the socket is blocked", new DOMException("insecure", "SecurityError")],
    ["the server doesn't answer", new Error("WebSocket error")],
  ])("cleans up and tries Remote Access when %s", async (_case, error) => {
    const remote = connector("remote", true);

    expect(
      await connectDashboardViewer(BOTH, {
        direct: connector("direct", error),
        remote,
      }),
    ).toEqual({ status: "connected" });
    expect(remote.connect).toHaveBeenCalledExactlyOnceWith(REMOTE_ID, 15000);
    expect(steps).toEqual([
      "direct connect",
      "direct disconnect",
      "remote connect",
    ]);
  });

  it("cleans up and tries Remote Access when images are blocked", async () => {
    imageAnswer = "blocked";

    expect(
      await connectDashboardViewer(BOTH, {
        direct: connector("direct", true),
        remote: connector("remote", true),
      }),
    ).toEqual({ status: "connected" });
    expect(steps.slice(-2)).toEqual(["direct disconnect", "remote connect"]);
  });

  it("does not wait forever for an image", async () => {
    vi.useFakeTimers();
    imageAnswer = "hangs";
    const result = connectDashboardViewer(
      { localUrl: LOCAL_URL, remoteId: null },
      {
        direct: connector("direct", true),
        remote: connector("remote", true),
      },
    );

    await vi.advanceTimersByTimeAsync(4000);
    expect(await result).toEqual({
      status: "failed",
      failures: ["direct_blocked", "remote_not_set_up"],
    });
  });

  it.each([
    [new DOMException("insecure", "SecurityError"), "direct_blocked"],
    [new Error("Timeout waiting for the server"), "direct_unreachable"],
  ])("tells why the direct connection failed (%s)", async (error, failure) => {
    expect(
      await connectDashboardViewer(
        { localUrl: LOCAL_URL, remoteId: null },
        {
          direct: connector("direct", error),
          remote: connector("remote", true),
        },
      ),
    ).toEqual({ status: "failed", failures: [failure, "remote_not_set_up"] });
    expect(steps).not.toContain("remote connect");
  });

  it.each([
    ["denied", "direct_blocked"],
    ["prompt", "direct_unreachable"],
  ])(
    "reads a socket error with local network access %s as %s",
    async (state, failure) => {
      vi.stubGlobal("navigator", {
        permissions: { query: async () => ({ state }) },
      });

      expect(
        await connectDashboardViewer(
          { localUrl: LOCAL_URL, remoteId: null },
          {
            direct: connector("direct", new Error("WebSocket error")),
            remote: connector("remote", true),
          },
        ),
      ).toEqual({ status: "failed", failures: [failure, "remote_not_set_up"] });
    },
  );

  it.each([
    [null, "remote_failed"],
    ["createDataChannel", "remote_unsupported"],
    ["setLocalDescription", "remote_unsupported"],
  ])(
    "tells why Remote Access failed when the display refuses %s",
    async (refused, failure) => {
      refusedStep = refused;

      expect(
        await connectDashboardViewer(BOTH, {
          direct: connector("direct", new Error("WebSocket error")),
          remote: connector("remote", new Error("Remote server not found")),
        }),
      ).toEqual({
        status: "failed",
        failures: ["direct_unreachable", failure],
      });
      expect(steps.at(-1)).toBe("remote disconnect");
      expect(closeProbe).toHaveBeenCalledOnce();
    },
  );

  it("knows a display without any Remote Access support", async () => {
    vi.stubGlobal("RTCPeerConnection", undefined);

    expect(
      await connectDashboardViewer(
        { localUrl: null, remoteId: REMOTE_ID },
        {
          direct: connector("direct", true),
          remote: connector("remote", new Error("Connection failed")),
        },
      ),
    ).toEqual({ status: "failed", failures: ["remote_unsupported"] });
    expect(steps).not.toContain("direct connect");
  });

  it("tries nothing else once an attempt is cancelled", async () => {
    expect(
      await connectDashboardViewer(BOTH, {
        direct: connector("direct", false),
        remote: connector("remote", true),
      }),
    ).toEqual({ status: "cancelled" });
    expect(steps).toEqual(["direct connect"]);
  });

  it.each([
    ["loads", ["direct connect", expect.any(String)]],
    ["blocked", ["direct connect", expect.any(String), "direct disconnect"]],
  ] as const)(
    "tries nothing else when cancelled during an image check that %s",
    async (answer, expectedSteps) => {
      imageAnswer = answer;
      const direct = connector("direct", true);
      const remote = connector("remote", true);

      expect(
        await connectDashboardViewer(
          BOTH,
          { direct, remote },
          () => vi.mocked(direct.connect).mock.calls.length > 0,
        ),
      ).toEqual({ status: "cancelled" });
      expect(steps).toEqual(expectedSteps);
    },
  );
});
