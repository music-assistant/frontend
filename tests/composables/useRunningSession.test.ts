import {
  confirmDiscard,
  useRunningSession,
} from "@/composables/room-correction/useRunningSession";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { ApiCommandError } from "@/plugins/api/errors";
import { eventbus } from "@/plugins/eventbus";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";
import { withSetup } from "./withSetup";

const { client, apiMock, toast } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn() },
  apiMock: { state: { value: "initialized" } },
  client: {
    list: vi.fn(),
    subscribePlayer: vi.fn(),
    discard: vi.fn(),
  },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));
vi.mock("vue-sonner", () => ({ toast }));
vi.mock("@/plugins/api", async () => {
  const { reactive } = await import("vue");
  const { ConnectionState } =
    await vi.importActual<typeof import("@/plugins/api")>("@/plugins/api");
  apiMock.state = reactive({ value: ConnectionState.INITIALIZED });
  return { api: apiMock, default: apiMock, ConnectionState };
});

let sendEvent: (session: RoomCorrectionSession) => void;

beforeEach(() => {
  vi.clearAllMocks();
  client.subscribePlayer.mockImplementation((_, callback) => {
    sendEvent = callback;
    return () => {};
  });
});

describe("useRunningSession", () => {
  it("finds a session another device starts later", async () => {
    client.list.mockResolvedValueOnce([]);
    const { result: running, wrapper } = withSetup(() =>
      useRunningSession(() => "player-1"),
    );
    await flushPromises();
    expect(running.value).toBeNull();

    const started = roomCorrectionSession({ state: "waiting_for_mic" });
    client.list.mockResolvedValueOnce([started]);
    sendEvent(started);
    await flushPromises();

    expect(client.subscribePlayer).toHaveBeenCalledWith(
      "player-1",
      expect.any(Function),
    );
    expect(running.value).toEqual(started);
    wrapper.unmount();
  });

  it("asks again after a reconnect, when the events of the outage are lost", async () => {
    client.list.mockResolvedValueOnce([roomCorrectionSession()]);
    const { result: running, wrapper } = withSetup(() =>
      useRunningSession(() => "player-1"),
    );
    await flushPromises();

    client.list.mockResolvedValueOnce([]);
    apiMock.state.value = "reconnecting";
    await flushPromises();
    apiMock.state.value = "initialized";
    await flushPromises();

    expect(running.value).toBeNull();
    wrapper.unmount();
  });

  it("shows an answer that arrives while a newer list is still on its way", async () => {
    const measuring = roomCorrectionSession({ state: "measuring" });
    let first!: (sessions: RoomCorrectionSession[]) => void;
    client.list
      .mockReturnValueOnce(new Promise((resolve) => (first = resolve)))
      .mockReturnValueOnce(new Promise(() => {}));
    const { result: running, wrapper } = withSetup(() =>
      useRunningSession(() => "player-1"),
    );
    sendEvent({ ...measuring, state: "computing" });

    first([measuring]);
    await flushPromises();

    expect(running.value).toEqual(measuring);
    wrapper.unmount();
  });

  it("keeps a finished session gone when an older list answer arrives late", async () => {
    const measuring = roomCorrectionSession({ state: "measuring" });
    client.list.mockResolvedValueOnce([measuring]);
    const { result: running, wrapper } = withSetup(() =>
      useRunningSession(() => "player-1"),
    );
    await flushPromises();
    let older!: (sessions: RoomCorrectionSession[]) => void;
    client.list
      .mockReturnValueOnce(new Promise((resolve) => (older = resolve)))
      .mockResolvedValueOnce([]);

    sendEvent({ ...measuring, state: "computing" });
    sendEvent({ ...measuring, state: "cancelled" });
    await flushPromises();
    older([measuring]);
    await flushPromises();

    expect(running.value).toBeNull();
    wrapper.unmount();
  });
});

describe("confirmDiscard", () => {
  const confirmations = vi.fn();
  beforeEach(() => eventbus.on("deleteConfirmationDialog", confirmations));
  afterEach(() => eventbus.off("deleteConfirmationDialog", confirmations));

  async function discard() {
    confirmDiscard(roomCorrectionSession({ state: "result" }));
    expect(client.discard).not.toHaveBeenCalled();
    await confirmations.mock.calls[0][0].onConfirm();
  }

  it("discards the measurement once confirmed and says so", async () => {
    client.discard.mockResolvedValue(undefined);

    await discard();

    expect(client.discard.mock.calls).toEqual([["session-1"]]);
    expect(toast.success).toHaveBeenCalledWith("Measurement discarded");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("tells why a measurement could not be discarded", async () => {
    client.discard.mockRejectedValue(new ApiCommandError("Disk is full", 99));

    await discard();

    expect(toast.error).toHaveBeenCalledWith("Disk is full");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("counts a measurement the server no longer has as discarded", async () => {
    client.discard.mockRejectedValue(
      new ApiCommandError("Unknown session", 12, undefined, {
        code: "unknown_session",
      }),
    );

    await discard();

    expect(toast.success).toHaveBeenCalledOnce();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
