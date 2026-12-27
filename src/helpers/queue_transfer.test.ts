import { api } from "@/plugins/api";
import { type Player, PlayerType } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "vue-sonner";
import { player } from "../../tests/fixtures/player";
import { playerQueue } from "../../tests/fixtures/playerQueue";
import { isQueueTransferTarget, transferQueue } from "./queue_transfer";

vi.mock("@/plugins/api", () => {
  const api = { queueCommandTransfer: vi.fn() };
  return { api, default: api };
});

vi.mock("@/plugins/store", () => ({
  store: {
    activePlayerId: undefined as string | undefined,
    companionPlayerId: undefined,
  },
}));

const { webPlayerMock } = vi.hoisted(() => ({
  webPlayerMock: {
    player_id: "this_browser",
    tabMode: "sendspin",
    unlockAudio: vi.fn(() => Promise.resolve(true)),
  },
}));

vi.mock("@/plugins/web_player", () => ({
  webPlayer: webPlayerMock,
  isPlaybackMode: (mode: string) => mode === "sendspin",
}));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

vi.mock("vue-sonner", () => ({ toast: { error: vi.fn() } }));

// Living room plays its own queue
const livingRoom = player({ player_id: "living_room", name: "Living room" });
const livingRoomQueue = playerQueue({ queue_id: "living_room", items: 12 });

function takesQueue(target: Partial<Player>, from: Player = livingRoom) {
  return isQueueTransferTarget(player(target), from, livingRoomQueue);
}

describe("isQueueTransferTarget", () => {
  it("takes the queue on another player", () => {
    expect(takesQueue({ player_id: "kitchen" })).toBe(true);
  });

  it("leaves out the player the queue belongs to", () => {
    expect(takesQueue({ player_id: "living_room" })).toBe(false);
  });

  it("leaves out the player that plays it, unless that is this device", () => {
    // Kitchen and this device play along with Living room
    const kitchen = player({ player_id: "kitchen" });
    const thisDevice = player({ player_id: "this_browser" });

    expect(takesQueue({ player_id: "kitchen" }, kitchen)).toBe(false);
    expect(takesQueue({ player_id: "this_browser" }, thisDevice)).toBe(true);
  });

  it.each<Partial<Player>>([
    { available: false },
    { enabled: false },
    { needs_setup: true },
    { type: PlayerType.SOURCE },
  ])("leaves out a player that cannot be selected: %o", (overrides) => {
    expect(takesQueue({ player_id: "kitchen", ...overrides })).toBe(false);
  });

  it.each<Partial<Player>>([{ synced_to: "attic" }, { hide_in_ui: true }])(
    "leaves out a player with %o, unless that is this device",
    (overrides) => {
      expect(takesQueue({ player_id: "kitchen", ...overrides })).toBe(false);
      expect(takesQueue({ player_id: "this_browser", ...overrides })).toBe(
        true,
      );
    },
  );
});

describe("transferQueue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.activePlayerId = "living_room";
  });

  it("moves the queue to the target and selects it", async () => {
    await transferQueue("living_room", player({ player_id: "kitchen" }));

    expect(api.queueCommandTransfer).toHaveBeenCalledWith(
      "living_room",
      "kitchen",
    );
    expect(store.activePlayerId).toBe("kitchen");
    expect(webPlayerMock.unlockAudio).not.toHaveBeenCalled();
  });

  it("unlocks this tab's audio before it moves the queue to this device", async () => {
    await transferQueue("living_room", player({ player_id: "this_browser" }));

    expect(webPlayerMock.unlockAudio).toHaveBeenCalledOnce();
    expect(api.queueCommandTransfer).toHaveBeenCalledWith(
      "living_room",
      "this_browser",
    );
  });

  it("keeps the queue where it is when this tab cannot play audio", async () => {
    webPlayerMock.unlockAudio.mockResolvedValueOnce(false);

    await transferQueue("living_room", player({ player_id: "this_browser" }));

    expect(api.queueCommandTransfer).not.toHaveBeenCalled();
    expect(store.activePlayerId).toBe("living_room");
    expect(toast.error).toHaveBeenCalledWith("transfer_queue_no_audio");
  });

  it("tells the user when the queue could not be moved", async () => {
    vi.mocked(api.queueCommandTransfer).mockImplementationOnce(() => {
      throw new Error("not connected");
    });

    await transferQueue("living_room", player({ player_id: "kitchen" }));

    expect(store.activePlayerId).toBe("living_room");
    expect(toast.error).toHaveBeenCalledWith("error_generic");
  });
});
