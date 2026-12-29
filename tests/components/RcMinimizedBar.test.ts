import RcMinimizedBar from "@/components/room-correction/RcMinimizedBar.vue";
import {
  minimizedSession,
  minimizeSession,
  restoreSession,
} from "@/composables/room-correction/useMinimizedSession";
import { api } from "@/plugins/api";
import { PlaybackState, PlayerType } from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  type VueWrapper,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { player } from "../fixtures/player";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";

const { client } = vi.hoisted(() => ({
  client: {
    subscribe: vi.fn(() => () => {}),
    subscribeProfiles: vi.fn(() => () => {}),
    subscribeRoomCorrection: vi.fn(() => () => {}),
    listProfiles: vi.fn(),
    getRoomCorrection: vi.fn(),
    preview: vi.fn(),
  },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));

enableAutoUnmount(afterEach);

const COMPARING = roomCorrectionSession({
  session_id: "session-7",
  player_id: "player-1",
  state: "result",
  preview: "detailed",
  result: roomCorrectionResult({ selected: "detailed" }),
});

beforeEach(() => {
  client.preview.mockReset().mockResolvedValue(undefined);
  client.listProfiles.mockReset().mockResolvedValue([]);
  client.getRoomCorrection.mockReset().mockResolvedValue(setting(null));
  setPlayer(PlaybackState.PLAYING);
});

afterEach(() => {
  restoreSession();
  delete api.players["player-1"];
});

function setting(unavailable_reason: "multi_channel_output" | null) {
  return {
    player_id: "player-1",
    enabled: true,
    profile_id: "profile-1",
    unavailable_reason,
  };
}

function setPlayer(
  playback_state: PlaybackState,
  type: PlayerType = PlayerType.PLAYER,
) {
  api.players["player-1"] = player({
    player_id: "player-1",
    name: "Living room",
    playback_state,
    type,
  });
}

async function mountBar() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { render: () => null } },
      {
        path: "/adjust/:playerId",
        name: "adjustplayersound",
        component: { render: () => null },
      },
    ],
  });
  await router.push("/");
  const wrapper = mount(RcMinimizedBar, {
    global: { plugins: [i18n, router] },
  });
  return { router, wrapper };
}

const button = (wrapper: VueWrapper, label: string) =>
  wrapper.findAll("button").find((item) => item.text() === label)!;

describe("RcMinimizedBar", () => {
  it("names the speaker and switches its correction", async () => {
    minimizeSession(COMPARING);
    const { wrapper } = await mountBar();
    expect(wrapper.text()).toContain(
      "Comparing room correction on Living room",
    );
    expect(button(wrapper, "On").attributes("aria-pressed")).toBe("true");

    client.preview.mockReturnValue(new Promise(() => {}));
    await button(wrapper, "Off").trigger("click");

    expect(client.preview).toHaveBeenCalledWith("session-7", "off");
    expect(button(wrapper, "Off").attributes("aria-pressed")).toBe("true");
  });

  it("offers no comparison and no way back while the player cannot play a correction", async () => {
    client.getRoomCorrection.mockResolvedValue(setting("multi_channel_output"));
    minimizeSession(COMPARING);
    const { router, wrapper } = await mountBar();
    await flushPromises();

    expect(wrapper.text()).toContain(
      "Room correction does not play while this speaker's output is 5.1 or 7.1.",
    );
    expect(button(wrapper, "On")).toBeUndefined();
    const back = button(wrapper, "Back to room correction");
    expect(back.attributes("disabled")).toBeDefined();
    await back.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).not.toBe("adjustplayersound");
  });

  it("says why a set of speakers plays no correction", async () => {
    setPlayer(PlaybackState.PLAYING, PlayerType.MULTI_CHANNEL);
    client.getRoomCorrection.mockResolvedValue(setting("multi_channel_output"));
    minimizeSession(COMPARING);
    const { wrapper } = await mountBar();
    await flushPromises();

    expect(wrapper.text()).toContain(
      "Room correction does not play on a player with a center, surround or rear speaker.",
    );
  });

  it("asks for music while the speaker plays nothing", async () => {
    setPlayer(PlaybackState.PAUSED);
    minimizeSession(COMPARING);
    const { wrapper } = await mountBar();
    expect(wrapper.text()).toContain("Play something on Living room to");
    expect(wrapper.text()).not.toContain("Now playing");

    setPlayer(PlaybackState.PLAYING);
    await flushPromises();
    expect(wrapper.text()).toContain("Now playing with room correction");
  });

  it("offers Off and On again after the server ended an idle preview", async () => {
    minimizeSession({ ...COMPARING, preview: null });
    const { wrapper } = await mountBar();
    expect(wrapper.text()).toContain("Select Off or On to compare.");

    await button(wrapper, "On").trigger("click");

    expect(client.preview).toHaveBeenCalledWith("session-7", "detailed");
  });

  it("says that a blind comparison runs, but not which version plays", async () => {
    minimizeSession({ ...COMPARING, preview: "unknown" });
    const { wrapper } = await mountBar();

    expect(wrapper.text()).toContain("A blind comparison is running");
    expect(button(wrapper, "On")).toBeUndefined();
  });

  it("stops comparing with its close button", async () => {
    minimizeSession(COMPARING);
    const { wrapper } = await mountBar();

    await wrapper.get('[aria-label="Stop comparing"]').trigger("click");
    await flushPromises();

    expect(client.preview.mock.calls).toEqual([["session-7", null]]);
    expect(wrapper.find("[data-testid=room-correction-banner]").exists()).toBe(
      false,
    );
  });

  it("hides only the bar when another device runs the comparison", async () => {
    minimizeSession(COMPARING, undefined, true);
    const { wrapper } = await mountBar();

    expect(wrapper.find('[aria-label="Stop comparing"]').exists()).toBe(false);
    await wrapper.get('[aria-label="Hide comparison bar"]').trigger("click");
    await flushPromises();

    expect(client.preview).not.toHaveBeenCalled();
    expect(wrapper.find("[data-testid=room-correction-banner]").exists()).toBe(
      false,
    );
  });

  it("opens an adjust session again with its saved correction, so a session gone meanwhile opens the correction", async () => {
    minimizeSession({ ...COMPARING, profile_id: "profile-1" });
    const { router, wrapper } = await mountBar();

    await button(wrapper, "Back to room correction").trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.params).toEqual({ playerId: "player-1" });
    expect(router.currentRoute.value.query).toEqual({
      resume: "session-7",
      edit: "profile-1",
    });
  });

  it("keeps the comparison when unsaved changes hold the way back", async () => {
    minimizeSession(COMPARING);
    const { router, wrapper } = await mountBar();
    const release = router.beforeEach(() => false);

    await button(wrapper, "Back to room correction").trigger("click");
    await flushPromises();
    expect(minimizedSession.value?.sessionId).toBe("session-7");

    release();
    await button(wrapper, "Back to room correction").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe(
      "/adjust/player-1?resume=session-7",
    );
  });
});
