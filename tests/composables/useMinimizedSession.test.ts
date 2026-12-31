import { api, ConnectionState } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import {
  closeMinimizedSession,
  minimizedSession,
  minimizeSession,
  restoreSession,
  setMinimizedCorrection,
} from "@/composables/room-correction/useMinimizedSession";
import { PlayerType } from "@/plugins/api/interfaces";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import { player } from "../fixtures/player";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";

const { client, toastError, toastInfo } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  client: {
    subscribe: vi.fn(() => () => {}),
    preview: vi.fn(),
    get: vi.fn(),
  },
}));

vi.mock("vue-sonner", () => ({
  toast: { error: toastError, info: toastInfo },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));

vi.mock("@/plugins/api", async () => {
  const { ref } = await import("vue");
  const { ConnectionState } =
    await vi.importActual<typeof import("@/plugins/api")>("@/plugins/api");
  const api = { state: ref(ConnectionState.INITIALIZED), players: {} };
  return { api, default: api, ConnectionState };
});

const COMPARING = roomCorrectionSession({
  state: "result",
  preview: "detailed",
  result: roomCorrectionResult({ selected: "detailed" }),
});

afterEach(() => {
  restoreSession();
  client.preview.mockReset();
  toastError.mockReset();
  toastInfo.mockReset();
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

  it("words a refusal for the set of speakers it is about", async () => {
    api.players["player-1"] = player({ type: PlayerType.MULTI_CHANNEL });
    client.preview.mockRejectedValue(
      new ApiCommandError("refused", 12, undefined, {
        code: "multi_channel_output",
      }),
    );
    minimizeSession({ ...COMPARING, preview: "detailed" });

    await setMinimizedCorrection(false);
    delete api.players["player-1"];

    expect(toastError).toHaveBeenCalledWith(
      "Room correction does not play on a player with a center, surround or rear speaker.",
    );
  });

  it("plays the version picked while Off played, until the session selects another", async () => {
    let send!: (session: RoomCorrectionSession) => void;
    client.subscribe.mockImplementation(((
      _: string,
      callback: (session: RoomCorrectionSession) => void,
    ) => {
      send = callback;
      return () => {};
    }) as never);
    minimizeSession({ ...COMPARING, preview: "off" }, "bass_timing");

    send({ ...COMPARING, preview: "off" });
    await setMinimizedCorrection(true);
    expect(client.preview).toHaveBeenCalledWith("session-1", "bass_timing");

    send({
      ...COMPARING,
      preview: "off",
      result: roomCorrectionResult({ selected: "parametric" }),
    });
    await setMinimizedCorrection(true);
    expect(client.preview).toHaveBeenLastCalledWith("session-1", "parametric");
  });

  it("plays the selected version when a new design rules out the one picked while Off played", async () => {
    let send!: (session: RoomCorrectionSession) => void;
    client.subscribe.mockImplementation(((
      _: string,
      callback: (session: RoomCorrectionSession) => void,
    ) => {
      send = callback;
      return () => {};
    }) as never);
    minimizeSession({ ...COMPARING, preview: "off" }, "bass_timing");

    const { variants } = COMPARING.result!;
    send({
      ...COMPARING,
      preview: "off",
      result: roomCorrectionResult({
        selected: "detailed",
        variants: { ...variants, bass_timing: { not_allowed: "quick" } },
      }),
    });
    await setMinimizedCorrection(true);

    expect(client.preview).toHaveBeenCalledWith("session-1", "detailed");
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

describe("closeMinimizedSession", () => {
  it("ends the preview, then takes the bar away", async () => {
    let answer!: () => void;
    client.preview.mockReturnValue(
      new Promise<void>((resolve) => (answer = resolve)),
    );
    minimizeSession(COMPARING);

    const closing = closeMinimizedSession();
    void closeMinimizedSession();
    expect(minimizedSession.value?.closing).toBe(true);
    answer();
    await closing;

    expect(client.preview.mock.calls).toEqual([["session-1", null]]);
    expect(minimizedSession.value).toBeNull();
  });

  it("keeps the bar while the preview plays on", async () => {
    client.preview.mockRejectedValue(new Error("offline"));
    minimizeSession(COMPARING);

    await closeMinimizedSession();

    expect(toastError).toHaveBeenCalledOnce();
    expect(minimizedSession.value).toMatchObject({
      sessionId: "session-1",
      closing: false,
    });
  });

  it("takes the bar of a session away that the server no longer knows", async () => {
    client.preview.mockRejectedValue(
      new ApiCommandError("Unknown session", 0, undefined, {
        code: "unknown_session",
      }),
    );
    minimizeSession(COMPARING);

    await closeMinimizedSession();

    expect(toastError).not.toHaveBeenCalled();
    expect(minimizedSession.value).toBeNull();
  });

  it("leaves a comparison alone that went into the bar meanwhile", async () => {
    let answer!: () => void;
    client.preview.mockReturnValue(
      new Promise<void>((resolve) => (answer = resolve)),
    );
    minimizeSession(COMPARING);

    const closing = closeMinimizedSession();
    restoreSession();
    minimizeSession(COMPARING);
    answer();
    await closing;

    expect(minimizedSession.value?.sessionId).toBe("session-1");
  });

  it("takes only the bar away for a session another device runs", async () => {
    minimizeSession(COMPARING, "parametric", true);

    window.dispatchEvent(new Event("pagehide"));
    await closeMinimizedSession();

    expect(client.preview).not.toHaveBeenCalled();
    expect(minimizedSession.value).toBeNull();
  });
});

describe("closing the tab", () => {
  it("ends the comparison in the bar", () => {
    client.preview.mockRejectedValue(new Error("connection lost"));
    minimizeSession(COMPARING);

    window.dispatchEvent(new Event("pagehide"));
    expect(client.preview.mock.calls).toEqual([["session-1", null]]);

    restoreSession();
    window.dispatchEvent(new Event("pagehide"));
    expect(client.preview).toHaveBeenCalledOnce();
  });

  it("keeps a blind comparison that runs in the bar", () => {
    minimizeSession({ ...COMPARING, preview: "unknown" });

    window.dispatchEvent(new Event("pagehide"));

    expect(client.preview).not.toHaveBeenCalled();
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

  it("leaves the comparison of another device's session playing", () => {
    minimizeSession(COMPARING, "detailed", true);
    minimizeSession({ ...COMPARING, session_id: "session-2" });

    expect(client.preview).not.toHaveBeenCalled();
  });
});

describe("minimizedSession", () => {
  function follow(): (session: RoomCorrectionSession) => void {
    let send!: (session: RoomCorrectionSession) => void;
    client.subscribe.mockImplementation(((
      _: string,
      callback: (session: RoomCorrectionSession) => void,
    ) => {
      send = callback;
      return () => {};
    }) as never);
    return (session) => send(session);
  }

  it("says why the bar is gone when the server closed an unused adjust session", () => {
    const send = follow();
    const adjusting = { ...COMPARING, profile_id: "profile-1" };
    minimizeSession(adjusting);

    send({ ...adjusting, state: "cancelled", error: "idle_closed" });

    expect(minimizedSession.value).toBeNull();
    expect(toastInfo).toHaveBeenCalledWith(
      "Adjusting closed after 30 minutes without activity.",
    );
  });

  it("drops the bar quietly when the session ends for another reason", () => {
    const send = follow();
    minimizeSession(COMPARING);

    send({ ...COMPARING, state: "cancelled", error: "replaced" });

    expect(minimizedSession.value).toBeNull();
    expect(toastInfo).not.toHaveBeenCalled();
  });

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
