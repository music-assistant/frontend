import type {
  RoomCorrectionSession,
  RoomCorrectionState,
} from "@/composables/room-correction/types";
import {
  confirmReplace,
  useRoomCorrectionSession,
} from "@/composables/room-correction/useRoomCorrectionSession";
import { ConnectionLostError, ConnectionState } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { type Player, PlayerType } from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { flushPromises } from "@vue/test-utils";
import { ref, type Ref } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { player } from "../fixtures/player";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";
import { withSetup } from "./withSetup";

const { client, toastError } = vi.hoisted(() => ({
  toastError: vi.fn(),
  client: {
    start: vi.fn(),
    get: vi.fn(),
    measure: vi.fn(),
    cancel: vi.fn(),
    discard: vi.fn(),
    preview: vi.fn(),
    saveProfile: vi.fn(),
    editProfile: vi.fn(),
    subscribe: vi.fn(),
  },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));
vi.mock("vue-sonner", () => ({
  toast: { error: toastError, success: vi.fn() },
}));

const { api } = vi.hoisted(() => ({
  api: {
    state: undefined as unknown as Ref<string>,
    players: {} as Record<string, Player>,
  },
}));

vi.mock("@/plugins/api", () => ({
  default: api,
  ConnectionLostError: class extends Error {},
  ConnectionState: {
    AUTHENTICATED: "authenticated",
    RECONNECTING: "reconnecting",
    INITIALIZED: "initialized",
  },
}));

const session = (
  state: RoomCorrectionState,
  overrides: Partial<RoomCorrectionSession> = {},
) => roomCorrectionSession({ state, ...overrides });

const refusal = (code: string, data: Record<string, unknown> = {}) =>
  new ApiCommandError(code, 12, undefined, { code, ...data });

let sendEvent: (updated: RoomCorrectionSession) => void;

beforeEach(() => {
  vi.clearAllMocks();
  api.state = ref(ConnectionState.INITIALIZED);
  api.players = {};
  client.cancel.mockResolvedValue(undefined);
  client.discard.mockResolvedValue(undefined);
  client.preview.mockResolvedValue(undefined);
  client.subscribe.mockImplementation((_, callback) => {
    let subscribed = true;
    sendEvent = (updated) => subscribed && callback(updated);
    return () => (subscribed = false);
  });
});

function mountSession() {
  const { result: roomCorrection, wrapper } = withSetup(() =>
    useRoomCorrectionSession(() => "player-1"),
  );
  return { wrapper, roomCorrection };
}

const SEAT = { mode: "seat", mono: false, keepRecordings: false } as const;

async function startSession(started: RoomCorrectionSession) {
  const mounted = mountSession();
  client.start.mockResolvedValue(started);
  await mounted.roomCorrection.start(SEAT);
  return mounted;
}

async function reconnect() {
  api.state.value = ConnectionState.RECONNECTING;
  await flushPromises();
  api.state.value = ConnectionState.AUTHENTICATED;
  await flushPromises();
  api.state.value = ConnectionState.INITIALIZED;
  await flushPromises();
}

describe("starting a session", () => {
  it("names the player's session when the server refuses to start another", async () => {
    const { roomCorrection } = mountSession();
    client.start.mockRejectedValue(
      refusal("session_exists", { session_id: "session-0" }),
    );

    expect(await roomCorrection.start(SEAT)).toBe("session-0");
    expect(roomCorrection.session.value).toBeNull();
    expect(roomCorrection.refusal.value).toBeNull();
  });

  it("takes a session id only from a session_exists refusal", async () => {
    const { roomCorrection } = mountSession();
    client.start.mockRejectedValue(
      refusal("grouped_player", { session_id: "session-0" }),
    );

    expect(await roomCorrection.start(SEAT)).toBeNull();
    expect(roomCorrection.refusal.value).toBe(
      "This speaker plays in a group. Ungroup it first.",
    );
  });

  it("keeps the server's own words for a refusal without a room correction code", async () => {
    const { roomCorrection } = mountSession();
    client.start.mockRejectedValue(
      new ApiCommandError("Room correction needs 4 GB of memory", 99),
    );

    await roomCorrection.start(SEAT);

    expect(roomCorrection.refusal.value).toBe(
      "Room correction needs 4 GB of memory",
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  it("words a refusal for the set of speakers it is about", async () => {
    const text =
      "Room correction does not play on a player with a center, surround or rear speaker.";
    api.players["player-1"] = player({ type: PlayerType.MULTI_CHANNEL });
    const { roomCorrection } = mountSession();
    const refused = refusal("multi_channel_output");
    client.start.mockRejectedValue(refused);
    client.editProfile.mockRejectedValue(refused);

    await roomCorrection.start(SEAT);
    expect(roomCorrection.refusal.value).toBe(text);

    await roomCorrection.edit("profile-1");
    expect(roomCorrection.refusal.value).toBe(text);

    await roomCorrection.run(() => Promise.reject(refused));
    expect(toastError).toHaveBeenCalledWith(text);
  });

  it("cancels a session the server started after the wizard closed", async () => {
    let answer!: (started: RoomCorrectionSession) => void;
    client.start.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { wrapper, roomCorrection } = mountSession();

    const starting = roomCorrection.start(SEAT);
    wrapper.unmount();
    answer(session("waiting_for_mic"));
    await starting;

    expect(client.cancel).toHaveBeenCalledWith("session-1");
    expect(client.subscribe).not.toHaveBeenCalled();
  });
});

describe("leaving the wizard", () => {
  it.each<RoomCorrectionState>(["waiting_for_mic", "measuring", "computing"])(
    "cancels a %s session",
    async (state) => {
      const { wrapper } = await startSession(session(state));

      wrapper.unmount();
      await flushPromises();

      expect(client.cancel).toHaveBeenCalledWith("session-1");
    },
  );

  it("keeps a measured result on the server and ends its preview, also one armed while nothing plays", async () => {
    const { wrapper } = await startSession(
      session("result", { preview: null }),
    );

    wrapper.unmount();
    await flushPromises();

    expect(client.preview).toHaveBeenCalledWith("session-1", null);
    expect(client.cancel).not.toHaveBeenCalled();
    expect(client.discard).not.toHaveBeenCalled();
  });

  it("leaves an adjusted profile as it was saved", async () => {
    const { wrapper, roomCorrection } = mountSession();
    client.editProfile.mockResolvedValue(
      session("result", { profile_id: "profile-1", preview: "parametric" }),
    );

    expect(await roomCorrection.edit("profile-1")).toBe(true);
    wrapper.unmount();
    await flushPromises();

    expect(client.discard).toHaveBeenCalledWith("session-1");
    expect(client.preview).not.toHaveBeenCalled();
  });

  it.each<RoomCorrectionState>(["applied", "cancelled", "failed"])(
    "sends nothing for a session that is already %s",
    async (state) => {
      const { wrapper } = await startSession(
        session(state, { preview: "parametric" }),
      );

      wrapper.unmount();
      await flushPromises();

      expect(client.cancel).not.toHaveBeenCalled();
      expect(client.preview).not.toHaveBeenCalled();
    },
  );

  it("sends nothing for a session the bar keeps", async () => {
    const { wrapper, roomCorrection } = await startSession(
      session("result", { preview: "parametric" }),
    );
    roomCorrection.detach();

    wrapper.unmount();
    await flushPromises();

    expect(client.cancel).not.toHaveBeenCalled();
    expect(client.preview).not.toHaveBeenCalled();
  });

  it("leaves a session another device runs as it is", async () => {
    const { wrapper, roomCorrection } = mountSession();
    client.get.mockResolvedValue(session("measuring"));
    await roomCorrection.join("session-1");

    wrapper.unmount();
    await flushPromises();

    expect(client.cancel).not.toHaveBeenCalled();
  });

  it("ends the preview of its own result opened again", async () => {
    const { wrapper, roomCorrection } = mountSession();
    client.get.mockResolvedValue(session("result", { preview: "detailed" }));
    await roomCorrection.resume("session-1");

    wrapper.unmount();
    await flushPromises();

    expect(client.preview).toHaveBeenCalledWith("session-1", null);
  });

  it("plays the selected version again when its own result is opened without a preview", async () => {
    const { wrapper, roomCorrection } = mountSession();
    client.get.mockResolvedValue(
      session("result", {
        preview: null,
        result: roomCorrectionResult({ selected: "detailed" }),
      }),
    );

    await roomCorrection.resume("session-1");
    await flushPromises();

    expect(client.preview).toHaveBeenCalledWith("session-1", "detailed");
    wrapper.unmount();
  });

  it("leaves a running preview alone when its own result is opened again", async () => {
    const { wrapper, roomCorrection } = mountSession();
    client.get.mockResolvedValue(
      session("result", {
        preview: "off",
        result: roomCorrectionResult({ selected: "detailed" }),
      }),
    );

    await roomCorrection.resume("session-1");
    await flushPromises();

    expect(client.preview).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("starts no preview of a result another device runs", async () => {
    const { wrapper, roomCorrection } = mountSession();
    client.get.mockResolvedValue(
      session("result", { preview: null, result: roomCorrectionResult() }),
    );

    await roomCorrection.join("session-1");
    await flushPromises();

    expect(client.preview).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("says so when another device's session to follow is gone", async () => {
    const { wrapper, roomCorrection } = mountSession();
    client.get.mockRejectedValue(refusal("unknown_session"));

    expect(await roomCorrection.join("session-1")).toBe(false);

    expect(toastError).toHaveBeenCalledWith(
      "This measurement is no longer available.",
    );
    wrapper.unmount();
  });

  it("does not call it an error when the session to open again is gone", async () => {
    const { wrapper, roomCorrection } = mountSession();
    client.get.mockRejectedValue(refusal("unknown_session"));

    expect(await roomCorrection.resume("session-1")).toBe(false);

    expect(toastError).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});

describe("closing the tab", () => {
  it("ends the comparison and keeps the result", async () => {
    const { wrapper } = await startSession(
      session("result", { preview: "off" }),
    );
    client.preview.mockRejectedValue(new Error("connection lost"));

    window.dispatchEvent(new Event("pagehide"));
    await flushPromises();

    expect(client.preview.mock.calls).toEqual([["session-1", null]]);
    expect(client.discard).not.toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();

    wrapper.unmount();
    client.preview.mockClear();
    window.dispatchEvent(new Event("pagehide"));
    expect(client.preview).not.toHaveBeenCalled();
  });

  // the server starts a preview on its own with the next music
  it("ends the comparison also before any music plays", async () => {
    const { wrapper } = await startSession(session("result"));

    window.dispatchEvent(new Event("pagehide"));

    expect(client.preview).toHaveBeenCalledWith("session-1", null);
    wrapper.unmount();
  });

  it("keeps a running blind comparison, so a reload goes on with it", async () => {
    const { wrapper } = await startSession(
      session("result", { preview: "unknown" }),
    );

    window.dispatchEvent(new Event("pagehide"));

    expect(client.preview).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("leaves the comparison to the bar once it moved there", async () => {
    const { wrapper, roomCorrection } = await startSession(
      session("result", { preview: "off" }),
    );
    roomCorrection.detach();

    window.dispatchEvent(new Event("pagehide"));

    expect(client.preview).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("sends nothing while no result plays", async () => {
    const { wrapper } = await startSession(session("measuring"));

    window.dispatchEvent(new Event("pagehide"));

    expect(client.preview).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});

describe("confirmReplace", () => {
  it.each([
    [
      { profile_id: "profile-1" },
      "A saved correction is being adjusted. Starting a new measurement discards the unsaved changes.",
    ],
    [{}, "Starting a new measurement discards the unsaved one."],
  ])("names what a new measurement ends, for %o", async (fields, text) => {
    const confirmations = vi.fn();
    eventbus.on("deleteConfirmationDialog", confirmations);
    client.get.mockResolvedValue({ ...session("result"), ...fields });

    await confirmReplace("session-1", () => {});

    expect(confirmations.mock.calls[0][0].message).toBe(text);
    eventbus.off("deleteConfirmationDialog", confirmations);
  });
});

describe("ending a session", () => {
  it("leaves out its own cancelled event while it cancels", async () => {
    const { wrapper, roomCorrection } = await startSession(
      session("measuring"),
    );
    let fail!: (err: Error) => void;
    client.cancel.mockReturnValue(new Promise((_, reject) => (fail = reject)));

    const cancelling = roomCorrection.cancel();
    // the server's own cancelled event must not show as stopped elsewhere
    sendEvent(session("cancelled"));
    expect(roomCorrection.session.value?.state).toBe("measuring");
    fail(new Error("offline"));
    await cancelling;
    sendEvent(session("spot_done"));

    expect(roomCorrection.session.value?.state).toBe("spot_done");
    expect(toastError).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it("shows the result that made the server refuse the cancel", async () => {
    const { wrapper, roomCorrection } = await startSession(
      session("computing"),
    );
    let refuse!: (err: Error) => void;
    client.cancel.mockReturnValue(
      new Promise((_, reject) => (refuse = reject)),
    );

    const cancelling = roomCorrection.cancel();
    sendEvent(session("result"));
    refuse(refusal("invalid_state"));
    await cancelling;

    expect(roomCorrection.session.value?.state).toBe("result");
    expect(toastError).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("lets go of a session the server no longer knows", async () => {
    const { wrapper, roomCorrection } = await startSession(
      session("measuring"),
    );
    client.cancel.mockRejectedValue(refusal("unknown_session"));

    await roomCorrection.cancel();

    expect(roomCorrection.session.value).toBeNull();
    wrapper.unmount();
  });

  it("drops a result with discard, which cancel would refuse", async () => {
    const { wrapper, roomCorrection } = await startSession(session("result"));

    await roomCorrection.discard();

    expect(client.discard).toHaveBeenCalledWith("session-1");
    expect(client.cancel).not.toHaveBeenCalled();
    expect(roomCorrection.session.value).toBeNull();
    wrapper.unmount();
  });
});

describe("commands and events", () => {
  it("leaves a lost connection to the app, which tells about it", async () => {
    const { wrapper, roomCorrection } = await startSession(session("ready"));
    let lose!: (err: Error) => void;
    client.measure.mockReturnValue(new Promise((_, reject) => (lose = reject)));

    const measuring = roomCorrection.run(() => client.measure("session-1"));
    lose(new ConnectionLostError());

    expect(await measuring).toBe(false);
    expect(roomCorrection.busy.value).toBe(false);
    expect(toastError).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("keeps the state of a session event that arrived before the command's answer", async () => {
    const { wrapper, roomCorrection } = await startSession(session("ready"));
    client.measure.mockImplementation(async () => {
      sendEvent(session("measuring"));
      return session("ready");
    });

    await roomCorrection.run(() => client.measure("session-1"));

    expect(roomCorrection.session.value?.state).toBe("measuring");
    wrapper.unmount();
  });

  it("says nothing when another device moved the session on first", async () => {
    const { wrapper, roomCorrection } = await startSession(session("ready"));
    client.measure.mockImplementation(async () => {
      sendEvent(session("measuring"));
      throw refusal("invalid_state");
    });

    expect(await roomCorrection.run(() => client.measure("session-1"))).toBe(
      false,
    );
    expect(toastError).not.toHaveBeenCalled();

    client.measure.mockRejectedValue(refusal("invalid_state"));
    await roomCorrection.run(() => client.measure("session-1"));
    expect(toastError).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it("retires a session whose command the server answers with unknown_session", async () => {
    const { wrapper, roomCorrection } = await startSession(session("ready"));
    client.measure.mockRejectedValue(refusal("unknown_session"));

    await roomCorrection.run(() => client.measure("session-1"));
    sendEvent(session("ready"));

    expect(roomCorrection.session.value).toMatchObject({
      state: "cancelled",
      error: "unknown_session",
    });
    wrapper.unmount();
  });

  it("says nothing of a command for a session it already left", async () => {
    const { wrapper, roomCorrection } = await startSession(session("ready"));
    let refuse!: (err: Error) => void;
    const command = new Promise((_, reject) => (refuse = reject));

    const running = roomCorrection.run(() => command);
    await roomCorrection.cancel();
    client.start.mockResolvedValue(
      session("ready", { session_id: "session-2" }),
    );
    await roomCorrection.start(SEAT);
    refuse(refusal("unknown_session"));
    await running;

    expect(roomCorrection.session.value?.session_id).toBe("session-2");
    expect(roomCorrection.session.value?.state).toBe("ready");
    expect(toastError).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("keeps a newer event over the answer of the get that opens a session", async () => {
    const { wrapper, roomCorrection } = mountSession();
    client.get.mockImplementation(async () => {
      sendEvent(session("cancelled", { error: "replaced" }));
      return session("measuring");
    });

    await roomCorrection.resume("session-1");

    expect(roomCorrection.session.value?.state).toBe("cancelled");
    wrapper.unmount();
  });

  it("shows the session as the server has it after a reconnect", async () => {
    const { wrapper, roomCorrection } = await startSession(session("ready"));
    client.get.mockResolvedValue(session("spot_done"));

    await reconnect();

    expect(client.get).toHaveBeenCalledWith("session-1");
    expect(roomCorrection.session.value?.state).toBe("spot_done");
    wrapper.unmount();
  });

  it("keeps an ended session on screen after a reconnect", async () => {
    const { wrapper, roomCorrection } = await startSession(session("ready"));
    client.get.mockRejectedValue(refusal("unknown_session"));
    sendEvent(session("applied"));

    await reconnect();

    expect(roomCorrection.session.value?.state).toBe("applied");
    wrapper.unmount();
  });

  it("stays busy while another command still runs", async () => {
    const { wrapper, roomCorrection } = mountSession();
    let finishFirst!: () => void;

    const first = roomCorrection.run(
      () => new Promise<void>((resolve) => (finishFirst = resolve)),
    );
    void roomCorrection.run(() => new Promise<void>(() => {}));
    finishFirst();
    await first;

    expect(roomCorrection.busy.value).toBe(true);
    wrapper.unmount();
  });

  it("keeps an event that arrives while the reconnect reads the session", async () => {
    const { wrapper, roomCorrection } = await startSession(session("ready"));
    client.get.mockImplementation(async () => {
      sendEvent(session("result"));
      return session("computing");
    });

    await reconnect();

    expect(roomCorrection.session.value?.state).toBe("result");
    wrapper.unmount();
  });

  it("shows a session the server dropped during the outage as stopped", async () => {
    const { wrapper, roomCorrection } = await startSession(
      session("measuring"),
    );
    client.get.mockRejectedValue(refusal("unknown_session"));

    await reconnect();

    expect(roomCorrection.session.value).toMatchObject({
      state: "cancelled",
      error: "unknown_session",
    });
    wrapper.unmount();
  });
});

describe("saving", () => {
  it("sends nothing when the wizard is left right after a save", async () => {
    const { wrapper, roomCorrection } = await startSession(
      session("result", { preview: "parametric" }),
    );
    client.saveProfile.mockResolvedValue({ name: "Sofa" });

    expect(await roomCorrection.save("parametric", "Sofa")).toBe(true);
    wrapper.unmount();
    await flushPromises();

    expect(client.preview).not.toHaveBeenCalled();
  });

  it("counts a save as done when the server stored it but playback failed to follow", async () => {
    const { wrapper, roomCorrection } = await startSession(session("result"));
    client.saveProfile.mockImplementation(async () => {
      sendEvent(session("applied"));
      throw new ApiCommandError("The player did not respond", 7);
    });

    expect(await roomCorrection.save("parametric", null)).toBe(true);
    expect(toastError).toHaveBeenCalledWith("The player did not respond");
    wrapper.unmount();
  });
});

describe("adjusting a saved profile", () => {
  it("asks for the unsaved result to be dealt with first", async () => {
    client.editProfile.mockRejectedValue(refusal("unsaved_result"));
    const { wrapper, roomCorrection } = mountSession();

    expect(await roomCorrection.edit("profile-1")).toBe("unsaved");
    expect(roomCorrection.session.value).toBeNull();
    wrapper.unmount();
  });

  it("says that the speaker is being measured, not that a step is impossible", async () => {
    client.editProfile.mockRejectedValue(refusal("invalid_state"));
    const { wrapper, roomCorrection } = mountSession();

    expect(await roomCorrection.edit("profile-1")).toBe(false);
    expect(roomCorrection.refusal.value).toBe(
      "This speaker is being measured right now. Finish or stop that first.",
    );
    wrapper.unmount();
  });
});
