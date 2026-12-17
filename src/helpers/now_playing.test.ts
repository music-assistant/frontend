import type { Player, PlayerQueue } from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockApi, mockRouterPush, mockStore } = vi.hoisted(() => ({
  mockApi: { queues: {} as Record<string, PlayerQueue> },
  mockRouterPush: vi.fn(),
  mockStore: { activePlayer: undefined as Player | undefined },
}));

vi.mock("@/plugins/api", () => ({ api: mockApi, default: mockApi }));

vi.mock("@/plugins/router", () => ({ default: { push: mockRouterPush } }));

vi.mock("@/plugins/store", () => ({ store: mockStore }));

vi.mock("@/composables/useCommandCenter", () => ({
  useCommandCenter: () => ({ open: vi.fn() }),
}));

import { openPlayerTrackDetails } from "@/helpers/now_playing";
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
      media_item: track({ item_id: trackId, provider: "library" }),
    }),
  });
  return player({
    player_id: playerId,
    active_source: playerId,
    current_media: playerMedia({ title: trackId }),
  });
}

beforeEach(() => {
  mockApi.queues = {};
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
