import { CometSpinner } from "@/components/ui/spinner";
import PlayBtn from "@/layouts/default/PlayerOSD/PlayerControlBtn/PlayBtn.vue";
import api from "@/plugins/api";
import { PlaybackState } from "@/plugins/api/interfaces";
import { Play, Square } from "@lucide/vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { player } from "../fixtures/player";
import { playerQueue } from "../fixtures/playerQueue";

vi.mock("@/plugins/api", () => {
  const api = { playerCommandPlayPause: vi.fn(), playerCommandStop: vi.fn() };
  return { api, default: api };
});

vi.mock("@/plugins/store", () => ({ store: {} }));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

const playerCommandPlayPause = vi.mocked(api.playerCommandPlayPause);
const playerCommandStop = vi.mocked(api.playerCommandStop);

/** The button of a stopped player whose queue starts a track. */
function mountButton() {
  return mount(PlayBtn, {
    props: {
      player: player({
        player_id: "player-1",
        playback_state: PlaybackState.IDLE,
      }),
      playerQueue: playerQueue({
        items: 1,
        extra_attributes: { play_action_in_progress: true },
      }),
    },
  });
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PlayBtn", () => {
  it("waits for a start that is quick", async () => {
    const wrapper = mountButton();
    const button = wrapper.get("button");

    expect(button.attributes("disabled")).toBeDefined();
    expect(wrapper.findComponent(Play).exists()).toBe(true);
    expect(wrapper.findComponent(CometSpinner).exists()).toBe(false);
  });

  it("stops a track that still loads", async () => {
    const wrapper = mountButton();
    vi.runAllTimers();
    await nextTick();
    const button = wrapper.get("button");

    expect(wrapper.findComponent(CometSpinner).exists()).toBe(true);
    expect(wrapper.findComponent(Square).exists()).toBe(true);
    expect(button.attributes("aria-label")).toBe("stop_playback");
    await button.trigger("click");
    expect(playerCommandStop).toHaveBeenCalledWith("player-1");
    expect(playerCommandPlayPause).not.toHaveBeenCalled();
  });

  it("offers play again once the load ended", async () => {
    const wrapper = mountButton();
    vi.runAllTimers();
    await nextTick();

    await wrapper.setProps({
      playerQueue: playerQueue({
        items: 1,
        extra_attributes: { play_action_in_progress: false },
      }),
    });

    expect(wrapper.findComponent(Play).exists()).toBe(true);
    await wrapper.get("button").trigger("click");
    expect(playerCommandPlayPause).toHaveBeenCalledWith("player-1");
    expect(playerCommandStop).not.toHaveBeenCalled();
  });
});
