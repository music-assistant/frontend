import { CometSpinner } from "@/components/ui/spinner";
import PlayBtn from "@/layouts/default/PlayerOSD/PlayerControlBtn/PlayBtn.vue";
import api from "@/plugins/api";
import { PlaybackState } from "@/plugins/api/interfaces";
import { Play, Square } from "@lucide/vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, reactive } from "vue";
import { player } from "../fixtures/player";
import { playerQueue } from "../fixtures/playerQueue";

vi.mock("@/plugins/api", () => {
  const api = {
    queues: {},
    playerCommandPlayPause: vi.fn(),
    playerCommandStop: vi.fn(),
  };
  return { api, default: api };
});

vi.mock("@/plugins/store", () => ({ store: {} }));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

const playerCommandPlayPause = vi.mocked(api.playerCommandPlayPause);
const playerCommandStop = vi.mocked(api.playerCommandStop);

/**
 * The button of a stopped player whose queue starts a track.
 *
 * @param activeSource - The source that has the player until the track plays.
 */
function mountButton(activeSource = "player-1") {
  const queue = playerQueue({
    queue_id: "player-1",
    items: 1,
    extra_attributes: { play_action_in_progress: true },
  });
  api.queues = reactive({ "player-1": queue });
  return mount(PlayBtn, {
    props: {
      player: player({
        player_id: "player-1",
        active_source: activeSource,
        playback_state: PlaybackState.IDLE,
      }),
      playerQueue: activeSource === "player-1" ? queue : undefined,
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

  it.each([
    ["the queue", "player-1"],
    ["an external source", "spotify"],
  ])("stops a track that still loads behind %s", async (_name, source) => {
    const wrapper = mountButton(source);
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

    api.queues["player-1"].extra_attributes!.play_action_in_progress = false;
    await nextTick();

    expect(wrapper.findComponent(Play).exists()).toBe(true);
    await wrapper.get("button").trigger("click");
    expect(playerCommandPlayPause).toHaveBeenCalledWith("player-1");
    expect(playerCommandStop).not.toHaveBeenCalled();
  });
});
