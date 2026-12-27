import {
  getPlayerSection,
  SHOW_GROUPED_PLAYERS_PREFERENCE,
  useOrderedPlayers,
} from "@/composables/useOrderedPlayers";
import {
  PlaybackState,
  type Player,
  type User,
} from "@/plugins/api/interfaces";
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

  it("leaves grouped players out by default", () => {
    expect(listedNames()).toEqual(["Kitchen"]);
  });

  it("lists grouped players when the user shows them", () => {
    storeMock.currentUser = user({
      preferences: { [SHOW_GROUPED_PLAYERS_PREFERENCE]: true },
    });

    expect(listedNames()).toEqual(["Attic", "Kitchen", "Study"]);
  });
});

describe("getPlayerSection", () => {
  const playing = player({ playback_state: PlaybackState.PLAYING });
  const paused = player({ playback_state: PlaybackState.PAUSED });
  const idle = player();

  beforeEach(() => {
    storeMock.activePlayerId = "selected";
    // this device, as the companion app's player
    storeMock.companionPlayerId = "builtin";
  });

  it("puts a playing player in the active section and an idle one in the idle section", () => {
    expect(getPlayerSection(playing)).toBe("active");
    expect(getPlayerSection(idle)).toBe("idle");
  });

  it("counts a paused player as active only when asked to", () => {
    expect(getPlayerSection(paused)).toBe("idle");
    expect(getPlayerSection(paused, { includePausedAsActive: true })).toBe(
      "active",
    );
  });

  it("gives the players kept on top of the list no section", () => {
    expect(
      getPlayerSection(
        player({
          player_id: "selected",
          playback_state: PlaybackState.PLAYING,
        }),
      ),
    ).toBeUndefined();
    expect(getPlayerSection(player({ player_id: "builtin" }))).toBeUndefined();
  });

  it("puts the selected player in its section when it is not kept on top", () => {
    expect(
      getPlayerSection(player({ player_id: "selected" }), {
        selectedPlayerFirst: false,
      }),
    ).toBe("idle");
  });

  it("gives no player a section when active players do not come first", () => {
    for (const listed of [playing, idle, player({ player_id: "selected" })]) {
      expect(
        getPlayerSection(listed, { activePlayersFirst: false }),
      ).toBeUndefined();
    }
  });
});
