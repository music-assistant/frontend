import {
  openPlayerArtistDetails,
  openPlayerTrackDetails,
} from "@/helpers/now_playing";
import MoveOrJoinOffer from "@/layouts/default/PlayerOSD/MoveOrJoinOffer.vue";
import { api } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import {
  PlaybackState,
  type Player,
  type PlayerMedia,
} from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import en from "@/translations/en.json";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createI18n } from "vue-i18n";
import { toast } from "vue-sonner";
import { player } from "../fixtures/player";
import { playerMedia } from "../fixtures/playerMedia";
import { playerQueue } from "../fixtures/playerQueue";

const { preferences, setPreference, webPlayerMock } = vi.hoisted(() => ({
  preferences: { values: {} as Record<string, unknown> },
  setPreference: vi.fn(),
  webPlayerMock: {
    player_id: null as string | null,
    tabMode: "sendspin",
    unlockAudio: vi.fn(() => Promise.resolve(true)),
  },
}));

vi.mock("@/plugins/api", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  const api = reactive({
    players: {} as Record<string, Player>,
    queues: {},
    playerCommandSetMembers: vi.fn(async () => {}),
    queueCommandTransfer: vi.fn(),
  });
  return { api, default: api };
});

vi.mock("@/plugins/store", async () => {
  const { computed, reactive, ref } =
    await vi.importActual<typeof import("vue")>("vue");
  const { api } = await import("@/plugins/api");
  const activePlayerId = ref<string>();
  return {
    store: reactive({
      activePlayerId,
      activePlayer: computed(() =>
        activePlayerId.value ? api.players[activePlayerId.value] : undefined,
      ),
      companionPlayerId: undefined,
    }),
  };
});

vi.mock("@/helpers/now_playing", () => ({
  openPlayerTrackDetails: vi.fn(),
  openPlayerArtistDetails: vi.fn(),
}));

vi.mock("@/plugins/web_player", () => ({
  webPlayer: webPlayerMock,
  isPlaybackMode: (mode: string) => mode === "sendspin",
}));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

vi.mock("vue-sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

vi.mock("@/composables/userPreferences", async () => {
  const { computed, reactive } =
    await vi.importActual<typeof import("vue")>("vue");
  const values = reactive(preferences.values);
  setPreference.mockImplementation(async (key: string, value: unknown) => {
    values[key] = value;
  });
  return {
    useUserPreferences: () => ({
      getPreference: (key: string, defaultValue?: unknown) =>
        computed(() => (key in values ? values[key] : defaultValue)),
      setPreference,
    }),
  };
});

enableAutoUnmount(afterEach);

const OFFER_PREFERENCE = "playerSelect.offerMoveOrJoin";

/** Kitchen is selected and idle, Living room plays a queue that can move to it. */
function setUp(media: Partial<PlayerMedia>, livingRoom: Partial<Player> = {}) {
  api.players = {
    kitchen: player({ player_id: "kitchen", name: "Kitchen" }),
    living_room: player({
      player_id: "living_room",
      name: "Living room",
      playback_state: PlaybackState.PLAYING,
      active_source: "living_room",
      can_group_with: ["kitchen"],
      current_media: playerMedia(media),
      ...livingRoom,
    }),
  };
  api.queues = {
    living_room: playerQueue({ queue_id: "living_room", items: 12 }),
  };
  store.activePlayerId = "kitchen";
}

function mountOffer(floating = false) {
  const i18n = createI18n({
    legacy: false,
    locale: "en",
    messages: { en: { move_or_join: en.move_or_join } },
  });
  return mount(MoveOrJoinOffer, {
    props: { floating },
    global: { plugins: [i18n] },
  });
}

function button(wrapper: ReturnType<typeof mountOffer>, label: string) {
  return wrapper.findAll("button").find((b) => b.text() === label);
}

function link(wrapper: ReturnType<typeof mountOffer>, label: string) {
  return wrapper.get(`[role="button"][aria-label="${label}"]`);
}

function toastAction(options: Parameters<typeof toast>[1]) {
  const action = options?.action;
  if (!action || !("onClick" in action)) throw new Error("no toast action");
  return action;
}

async function selectAnotherPlayerAndBack() {
  store.activePlayerId = "living_room";
  await flushPromises();
  store.activePlayerId = "kitchen";
  await flushPromises();
}

beforeEach(() => {
  preferences.values[OFFER_PREFERENCE] = true;
  webPlayerMock.player_id = null;
  vi.clearAllMocks();
});

describe("MoveOrJoinOffer", () => {
  it.each([
    [
      { title: "Harbor Lights", artist: "The Paper Lanterns" },
      "Living room is playing Harbor Lights · The Paper Lanterns",
    ],
    [{ title: "Harbor Lights" }, "Living room is playing Harbor Lights"],
    [{}, "Living room is playing"],
  ])("names what plays for %o", (media, text) => {
    setUp(media);

    expect(mountOffer().get("p").text()).toBe(text);
  });

  it("leaves the track out of the row in the floating player", () => {
    setUp({ title: "Harbor Lights", artist: "The Paper Lanterns" });

    expect(mountOffer(true).get("p").text()).toBe("Living room is playing");
  });

  it("offers to join only when the selected player can join", () => {
    setUp({ title: "Harbor Lights" });
    const joinable = mountOffer();
    expect(button(joinable, "Join")).toBeDefined();
    joinable.unmount();

    setUp({ title: "Harbor Lights" }, { can_group_with: [] });
    const notJoinable = mountOffer();
    expect(button(notJoinable, "Join")).toBeUndefined();
    expect(button(notJoinable, "Move here")).toBeDefined();
  });

  it("has the selected player join the source and selects the source", async () => {
    setUp({ title: "Harbor Lights" });
    const wrapper = mountOffer();

    await button(wrapper, "Join")!.trigger("click");
    await flushPromises();

    expect(api.playerCommandSetMembers).toHaveBeenCalledWith("living_room", [
      "kitchen",
    ]);
    expect(store.activePlayerId).toBe("living_room");
  });

  it("unlocks this tab's audio before this device joins", async () => {
    setUp({ title: "Harbor Lights" });
    webPlayerMock.player_id = "kitchen";
    const wrapper = mountOffer();

    await button(wrapper, "Join")!.trigger("click");
    await flushPromises();

    expect(webPlayerMock.unlockAudio).toHaveBeenCalledOnce();
    expect(api.playerCommandSetMembers).toHaveBeenCalledWith("living_room", [
      "kitchen",
    ]);
  });

  it("does not join when this tab cannot play audio", async () => {
    setUp({ title: "Harbor Lights" });
    webPlayerMock.player_id = "kitchen";
    webPlayerMock.unlockAudio.mockResolvedValueOnce(false);
    const wrapper = mountOffer();

    await button(wrapper, "Join")!.trigger("click");
    await flushPromises();

    expect(api.playerCommandSetMembers).not.toHaveBeenCalled();
    expect(store.activePlayerId).toBe("kitchen");
    expect(toast.error).toHaveBeenCalledWith("transfer_queue_no_audio");
  });

  it("tells the user when joining could not be asked for", async () => {
    setUp({ title: "Harbor Lights" });
    vi.mocked(api.playerCommandSetMembers).mockRejectedValueOnce(
      new Error("connection lost"),
    );
    const wrapper = mountOffer();

    await button(wrapper, "Join")!.trigger("click");
    await flushPromises();

    expect(toast.error).toHaveBeenCalledWith("error_generic");
    expect(store.activePlayerId).toBe("kitchen");
  });

  it("leaves an error of the server to the api to report", async () => {
    setUp({ title: "Harbor Lights" });
    vi.mocked(api.playerCommandSetMembers).mockRejectedValueOnce(
      new ApiCommandError("Player is not available", 9),
    );
    const wrapper = mountOffer();

    await button(wrapper, "Join")!.trigger("click");
    await flushPromises();

    expect(toast.error).not.toHaveBeenCalled();
    expect(store.activePlayerId).toBe("kitchen");
  });

  it("moves the music of the source to the selected player", async () => {
    setUp({ title: "Harbor Lights" });
    const wrapper = mountOffer();

    await button(wrapper, "Move here")!.trigger("click");
    await flushPromises();

    expect(api.queueCommandTransfer).toHaveBeenCalledWith(
      "living_room",
      "kitchen",
    );
    expect(store.activePlayerId).toBe("kitchen");
  });

  it("hides the offer on close until another player is selected", async () => {
    setUp({ title: "Harbor Lights" });
    const wrapper = mountOffer();

    await wrapper.get('button[aria-label="Hide"]').trigger("click");

    expect(wrapper.find("p").exists()).toBe(false);
    expect(setPreference).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith("move_or_join.hidden_for_now", {
      description: "move_or_join.hidden_for_now_description",
      action: expect.objectContaining({
        label: "move_or_join.dont_show_again",
      }),
    });

    await selectAnotherPlayerAndBack();

    expect(wrapper.find("p").exists()).toBe(true);
  });

  it("turns the offer off with Don't show again, and back on with Undo", async () => {
    setUp({ title: "Harbor Lights" });
    const wrapper = mountOffer();
    await wrapper.get('button[aria-label="Hide"]').trigger("click");

    toastAction(vi.mocked(toast).mock.calls[0][1]).onClick(
      new MouseEvent("click"),
    );
    await flushPromises();

    expect(setPreference).toHaveBeenCalledWith(OFFER_PREFERENCE, false);
    const undo = toastAction(vi.mocked(toast.success).mock.calls[0][1]);
    expect(undo.label).toBe("move_or_join.undo");

    undo.onClick(new MouseEvent("click"));
    await flushPromises();

    expect(setPreference).toHaveBeenLastCalledWith(OFFER_PREFERENCE, true);
    expect(wrapper.find("p").exists()).toBe(true);
  });

  it.each([false, true])(
    "selects the source on a click on its name, floating %s",
    async (floating) => {
      setUp({ title: "Harbor Lights" });
      const wrapper = mountOffer(floating);

      await link(wrapper, "Switch to Living room").trigger("click");

      expect(store.activePlayerId).toBe("living_room");
    },
  );

  it("shows in the floating player, without a hover, that the name is a link", () => {
    setUp({ title: "Harbor Lights" });

    const floatingName = link(mountOffer(true), "Switch to Living room");
    const name = link(mountOffer(), "Switch to Living room");

    expect(floatingName.classes()).toContain("underline");
    expect(name.classes()).not.toContain("underline");
  });

  it.each([
    ["keydown", "Enter"],
    ["keyup", " "],
  ])("selects the source on %s of %j on its name", async (event, key) => {
    setUp({ title: "Harbor Lights" });
    const wrapper = mountOffer();

    await link(wrapper, "Switch to Living room").trigger(event, { key });

    expect(store.activePlayerId).toBe("living_room");
  });

  it("opens the details of what the source plays on a click on the title", async () => {
    setUp({ title: "Harbor Lights" });
    const wrapper = mountOffer();

    await link(wrapper, "Show details of Harbor Lights").trigger("click");

    expect(openPlayerTrackDetails).toHaveBeenCalledWith(
      api.players.living_room,
    );
  });

  it("opens the artist of what the source plays on a click on the artist", async () => {
    setUp({ title: "Harbor Lights", artist: "Nova Bay" });
    const wrapper = mountOffer();

    await link(wrapper, "View artist Nova Bay").trigger("click");

    expect(openPlayerArtistDetails).toHaveBeenCalledWith(
      api.players.living_room,
    );
  });
});
