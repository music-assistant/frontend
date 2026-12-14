import { api } from "@/plugins/api";
import {
  PlaybackState,
  type Player,
  type User,
} from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import { afterEach, describe, expect, it, vi } from "vitest";
import { player } from "../../tests/fixtures/player";
import { playerQueue } from "../../tests/fixtures/playerQueue";
import { user } from "../../tests/fixtures/user";
import { getMoveOrJoinSource } from "./move_or_join";

vi.mock("@/plugins/api", () => {
  const api = { players: {}, queues: {} };
  return { api, default: api };
});

vi.mock("@/plugins/store", () => ({
  store: {
    companionPlayerId: undefined,
    currentUser: undefined as User | undefined,
  },
}));

vi.mock("@/plugins/web_player", () => ({
  webPlayer: { player_id: null },
  isPlaybackMode: () => false,
}));

const kitchen = player({ player_id: "kitchen", name: "Kitchen" });

/** A player that plays a queue of its own with items in it. */
function playing(playerId: string, overrides: Partial<Player> = {}): Player {
  api.queues[playerId] = playerQueue({ queue_id: playerId, items: 12 });
  return player({
    player_id: playerId,
    name: playerId,
    playback_state: PlaybackState.PLAYING,
    active_source: playerId,
    ...overrides,
  });
}

function sourceOf(
  players: Player[],
  previousPlayerId?: string,
  selectedPlayer: Player = kitchen,
) {
  return getMoveOrJoinSource({
    enabled: true,
    selectedPlayer,
    previousPlayerId,
    players: [selectedPlayer, ...players],
  })?.player_id;
}

afterEach(() => {
  api.queues = {};
  store.currentUser = undefined;
});

describe("getMoveOrJoinSource", () => {
  it("offers the previously selected player over the others", () => {
    const players = [playing("bedroom"), playing("living_room")];
    expect(sourceOf(players, "living_room")).toBe("living_room");
    expect(sourceOf(players, "bedroom")).toBe("bedroom");
  });

  it("offers the only player that plays", () => {
    expect(sourceOf([playing("living_room")])).toBe("living_room");
  });

  it("offers the only player that plays when the previous one stopped", () => {
    const players = [playing("living_room"), player({ player_id: "bedroom" })];
    expect(sourceOf(players, "bedroom")).toBe("living_room");
  });

  it("offers nothing when several play and none was selected before", () => {
    const players = [playing("bedroom"), playing("living_room")];
    expect(sourceOf(players)).toBeUndefined();
    expect(sourceOf(players, "office")).toBeUndefined();
  });

  it("offers nothing when no other player plays", () => {
    expect(sourceOf([player({ player_id: "bedroom" })])).toBeUndefined();
  });

  it("offers nothing when the user turned it off", () => {
    expect(
      getMoveOrJoinSource({
        enabled: false,
        selectedPlayer: kitchen,
        previousPlayerId: "living_room",
        players: [kitchen, playing("living_room")],
      }),
    ).toBeUndefined();
  });

  it("offers nothing while the selected player plays or is paused", () => {
    const players = [playing("living_room")];
    for (const playbackState of [PlaybackState.PLAYING, PlaybackState.PAUSED]) {
      const selected = player({
        player_id: "kitchen",
        playback_state: playbackState,
      });
      expect(sourceOf(players, "living_room", selected)).toBeUndefined();
    }
  });

  it("offers nothing to a selected player that is not available", () => {
    const selected = player({ player_id: "kitchen", available: false });
    expect(sourceOf([playing("living_room")], undefined, selected)).toBe(
      undefined,
    );
  });

  it("leaves out a paused player", () => {
    const paused = playing("living_room", {
      playback_state: PlaybackState.PAUSED,
    });
    expect(sourceOf([paused], "living_room")).toBeUndefined();
  });

  it("leaves out a player whose queue is empty or not its active source", () => {
    const bedroom = playing("bedroom");
    api.queues.bedroom.items = 0;
    const office = playing("office", { active_source: "spotify_connect" });
    expect(sourceOf([bedroom, office])).toBeUndefined();
  });

  it("counts a group once, by the player that leads it", () => {
    const players = [
      playing("living_room", { group_members: ["living_room", "office"] }),
      playing("office", {
        synced_to: "living_room",
        active_source: "living_room",
      }),
    ];
    expect(sourceOf(players, "office")).toBe("living_room");
  });

  it("leaves out a player the player list does not show", () => {
    // the browser of another user
    const hidden = playing("browser", { hide_in_ui: true, private: true });
    expect(sourceOf([hidden], "browser")).toBeUndefined();
    // a hidden player does not keep the only listed one from being offered
    expect(sourceOf([hidden, playing("living_room")])).toBe("living_room");
  });

  it("leaves out a player the user's own player filter leaves out", () => {
    store.currentUser = user({ player_filter: ["kitchen", "living_room"] });
    const players = [playing("bedroom"), playing("living_room")];
    expect(sourceOf(players, "bedroom")).toBe("living_room");
  });

  it("offers nothing to a selected player that is grouped with another", () => {
    const players = [playing("living_room")];
    for (const grouped of [
      { active_group: "house" },
      { synced_to: "bedroom" },
    ]) {
      const selected = player({ player_id: "kitchen", ...grouped });
      expect(sourceOf(players, "living_room", selected)).toBeUndefined();
    }
  });

  it("leaves out a player whose queue cannot move to the selected player", () => {
    const hidden = player({ player_id: "kitchen", hide_in_ui: true });
    expect(sourceOf([playing("living_room")], undefined, hidden)).toBe(
      undefined,
    );
  });
});
