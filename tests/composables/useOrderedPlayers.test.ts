import {
  SHOW_GROUPED_PLAYERS_PREFERENCE,
  useOrderedPlayers,
} from "@/composables/useOrderedPlayers";
import type { Player, User } from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { player } from "../fixtures/player";
import { user } from "../fixtures/user";

const { apiMock, storeMock } = vi.hoisted(() => ({
  apiMock: { players: {} as Record<string, Player> },
  storeMock: {
    activePlayerId: undefined as string | undefined,
    companionPlayerId: undefined as string | undefined,
    currentUser: undefined as User | undefined,
  },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));

vi.mock("@/plugins/store", () => ({ store: storeMock }));

vi.mock("@/plugins/web_player", () => ({
  webPlayer: { player_id: null },
  WebPlayerMode: {},
}));

function listedNames() {
  return useOrderedPlayers().value.map((listed) => listed.name);
}

describe("useOrderedPlayers", () => {
  beforeEach(() => {
    apiMock.players = {
      kitchen: player({ player_id: "kitchen", name: "Kitchen" }),
      study: player({
        player_id: "study",
        name: "Study",
        synced_to: "kitchen",
      }),
      attic: player({
        player_id: "attic",
        name: "Attic",
        active_group: "downstairs",
      }),
      hidden: player({
        player_id: "hidden",
        name: "Hidden",
        synced_to: "kitchen",
        hide_in_ui: true,
      }),
    };
    storeMock.currentUser = user();
  });

  it("lists grouped players by default", () => {
    expect(listedNames()).toEqual(["Attic", "Kitchen", "Study"]);
  });

  it("leaves grouped players out when the user hides them", () => {
    storeMock.currentUser = user({
      preferences: { [SHOW_GROUPED_PLAYERS_PREFERENCE]: false },
    });

    expect(listedNames()).toEqual(["Kitchen"]);
  });
});
