import NextBtn from "@/layouts/default/PlayerOSD/PlayerControlBtn/NextBtn.vue";
import PreviousBtn from "@/layouts/default/PlayerOSD/PlayerControlBtn/PreviousBtn.vue";
import api from "@/plugins/api";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { player } from "../fixtures/player";
import { playerQueue } from "../fixtures/playerQueue";

vi.mock("@/plugins/api", () => {
  const api = { playerCommandNext: vi.fn(), playerCommandPrevious: vi.fn() };
  return { api, default: api };
});

vi.mock("@/plugins/store", () => ({ store: {} }));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
});

describe.each([
  { name: "NextBtn", component: NextBtn, command: "playerCommandNext" },
  {
    name: "PreviousBtn",
    component: PreviousBtn,
    command: "playerCommandPrevious",
  },
] as const)("$name", ({ component, command }) => {
  const mountButton = (currentIndex: number) =>
    mount(component, {
      global: { mocks: { $t: (key: string) => key } },
      props: {
        player: player({ player_id: "player-1", active_source: "player-1" }),
        playerQueue: playerQueue({
          queue_id: "player-1",
          items: 3,
          current_index: currentIndex,
          extra_attributes: { play_action_in_progress: true },
        }),
      },
    });

  it("moves on from a track that still loads", async () => {
    await mountButton(1).get("button").trigger("click");

    expect(api[command]).toHaveBeenCalledExactlyOnceWith("player-1");
  });

  it("is off with nothing to move to", () => {
    const button = mountButton(command === "playerCommandNext" ? 2 : 0);

    expect(button.get("button").attributes("disabled")).toBeDefined();
  });
});
