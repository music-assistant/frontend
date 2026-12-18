import type { Player, PlayerQueue } from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockApi, mockOpenCommandCenter, mockRouterPush, mockStore } =
  vi.hoisted(() => ({
    mockApi: {
      queues: {} as Record<string, PlayerQueue>,
      getLibraryArtists: vi.fn(),
    },
    mockOpenCommandCenter: vi.fn(),
    mockRouterPush: vi.fn(),
    mockStore: { activePlayer: undefined as Player | undefined },
  }));

vi.mock("@/plugins/api", () => ({ api: mockApi, default: mockApi }));

vi.mock("@/plugins/router", () => ({ default: { push: mockRouterPush } }));

vi.mock("@/plugins/store", () => ({ store: mockStore }));

vi.mock("@/composables/useCommandCenter", () => ({
  useCommandCenter: () => ({ open: mockOpenCommandCenter }),
}));

import {
  openPlayerArtistDetails,
  openPlayerTrackDetails,
} from "@/helpers/now_playing";
import { artist } from "../../tests/fixtures/artist";
import { player } from "../../tests/fixtures/player";
import { playerMedia } from "../../tests/fixtures/playerMedia";
import { playerQueue } from "../../tests/fixtures/playerQueue";
import { queueItem } from "../../tests/fixtures/queueItem";
import { track } from "../../tests/fixtures/track";

/** A player that plays the track from its own queue. */
function playingPlayer(playerId: string, trackId: string) {
  mockApi.queues[playerId] = playerQueue({
    queue_id: playerId,
    current_item: queueItem({
      media_item: track({
        item_id: trackId,
        provider: "library",
        artists: [
          artist({ item_id: `${trackId}-artist`, provider: "library" }),
        ],
      }),
    }),
  });
  return player({
    player_id: playerId,
    active_source: playerId,
    current_media: playerMedia({ title: trackId, artist: `${trackId}-artist` }),
  });
}

beforeEach(() => {
  mockApi.queues = {};
  mockApi.getLibraryArtists.mockReset();
  mockOpenCommandCenter.mockReset();
  mockRouterPush.mockReset();
});

describe("openPlayerTrackDetails", () => {
  it("opens the track of the given player, not of the active player", async () => {
    mockStore.activePlayer = playingPlayer("kitchen", "kitchen-track");
    const livingRoom = playingPlayer("living_room", "living-room-track");

    await openPlayerTrackDetails(livingRoom);

    expect(mockRouterPush).toHaveBeenCalledWith({
      name: "track",
      params: { itemId: "living-room-track", provider: "library" },
    });
  });
});

describe("openPlayerArtistDetails", () => {
  it("opens the artist of the given player, not of the active player", async () => {
    mockStore.activePlayer = playingPlayer("kitchen", "kitchen-track");
    const livingRoom = playingPlayer("living_room", "living-room-track");

    await openPlayerArtistDetails(livingRoom);

    expect(mockRouterPush).toHaveBeenCalledWith({
      name: "artist",
      params: { itemId: "living-room-track-artist", provider: "library" },
    });
  });

  it("searches for an artist the library does not hold", async () => {
    mockApi.getLibraryArtists.mockResolvedValue([]);
    const radioPlayer = player({
      current_media: playerMedia({ title: "Choices", artist: "Jay FM" }),
    });

    await openPlayerArtistDetails(radioPlayer);

    expect(mockRouterPush).not.toHaveBeenCalled();
    expect(mockOpenCommandCenter).toHaveBeenCalledWith({ query: "Jay FM" });
  });
});
