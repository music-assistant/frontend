import { api, ConnectionState } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import {
  minimizedSession,
  minimizeSession,
  restoreSession,
  setMinimizedCorrection,
} from "@/composables/room-correction/useMinimizedSession";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";

const { client } = vi.hoisted(() => ({
  client: {
    subscribe: vi.fn(() => () => {}),
    preview: vi.fn(),
    get: vi.fn(),
  },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));

vi.mock("@/plugins/api", async () => {
  const { ref } = await import("vue");
  const { ConnectionState } =
    await vi.importActual<typeof import("@/plugins/api")>("@/plugins/api");
  return {
    api: { state: ref(ConnectionState.INITIALIZED) },
    ConnectionState,
  };
});

const COMPARING = roomCorrectionSession({
  state: "result",
  preview: "detailed",
  result: roomCorrectionResult({ selected: "detailed" }),
});

afterEach(() => {
  restoreSession();
  client.preview.mockReset();
  client.subscribe.mockImplementation(() => () => {});
});

describe("setMinimizedCorrection", () => {
  it("plays Off as the off version and On as the selected version", async () => {
    minimizeSession({ ...COMPARING, preview: null });

    await setMinimizedCorrection(false);
    await setMinimizedCorrection(true);

    expect(client.preview.mock.calls).toEqual([
      ["session-1", "off"],
      ["session-1", "detailed"],
    ]);
  });

  it("sends nothing for a tap on the choice that plays", async () => {
    minimizeSession(COMPARING);

    await setMinimizedCorrection(true);

    expect(client.preview).not.toHaveBeenCalled();
    expect(minimizedSession.value?.switching).toBe(false);
  });

  it("takes a second tap back to what still plays while the first is on its way", async () => {
    client.preview.mockReturnValue(new Promise(() => {}));
    minimizeSession(COMPARING);

    void setMinimizedCorrection(false);
    void setMinimizedCorrection(true);
    void setMinimizedCorrection(true);

    expect(client.preview.mock.calls).toEqual([
      ["session-1", "off"],
      ["session-1", "detailed"],
    ]);
    expect(minimizedSession.value?.picked).toBe("detailed");
  });

  it("shows what still plays after a refused tap", async () => {
    client.preview.mockRejectedValue(new Error("refused"));
    minimizeSession(COMPARING);

    await setMinimizedCorrection(false);

    expect(minimizedSession.value).toMatchObject({
      picked: null,
      preview: "detailed",
      switching: false,
    });
  });

  it("shows a switch as under way from the tap until the session says it is heard", async () => {
    let send!: (session: RoomCorrectionSession) => void;
    client.subscribe.mockImplementation(((
      _: string,
      callback: (session: RoomCorrectionSession) => void,
    ) => {
      send = callback;
      return () => {};
    }) as never);
    minimizeSession(COMPARING);

    await setMinimizedCorrection(false);
    expect(minimizedSession.value?.switching).toBe(true);

    send({ ...COMPARING, preview: "off", preview_switching: true });
    expect(minimizedSession.value?.switching).toBe(true);
    send({ ...COMPARING, preview: "off", preview_switching: false });
    expect(minimizedSession.value?.switching).toBe(false);
  });
});

describe("minimizeSession", () => {
  it("stops the comparison another session had in the bar, not its own", () => {
    minimizeSession(COMPARING);
    minimizeSession(COMPARING);
    expect(client.preview).not.toHaveBeenCalled();

    minimizeSession({ ...COMPARING, session_id: "session-2" });

    expect(client.preview.mock.calls).toEqual([["session-1", null]]);
    expect(minimizedSession.value?.sessionId).toBe("session-2");
  });
});

describe("minimizedSession", () => {
  it("drops the bar when the session ended while the connection was down", async () => {
    minimizeSession(COMPARING);
    client.get.mockRejectedValue(
      new ApiCommandError("Unknown session", 0, undefined, {
        code: "unknown_session",
      }),
    );

    api.state.value = ConnectionState.RECONNECTING;
    await nextTick();
    api.state.value = ConnectionState.INITIALIZED;

    await vi.waitFor(() => expect(minimizedSession.value).toBeNull());
  });

  it("keeps an event that arrives while the reconnect reads the session", async () => {
    let send!: (session: RoomCorrectionSession) => void;
    client.subscribe.mockImplementation(((
      _: string,
      callback: (session: RoomCorrectionSession) => void,
    ) => {
      send = callback;
      return () => {};
    }) as never);
    let answer!: (session: RoomCorrectionSession) => void;
    client.get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    minimizeSession(COMPARING);

    api.state.value = ConnectionState.RECONNECTING;
    await nextTick();
    api.state.value = ConnectionState.INITIALIZED;
    await nextTick();
    send({ ...COMPARING, preview: "off" });
    answer(COMPARING);
    await flushPromises();

    expect(minimizedSession.value?.preview).toBe("off");
  });
});
