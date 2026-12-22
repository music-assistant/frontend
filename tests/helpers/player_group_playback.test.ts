import {
  passSelectionToRemainingMembers,
  togglePlayerPower,
} from "@/helpers/player_group_playback";
import type { MusicAssistantApi } from "@/plugins/api";
import {
  EventType,
  type Player,
  PlaybackState,
  type PlayerQueue,
  PlayerType,
} from "@/plugins/api/interfaces";
import { player } from "../fixtures/player";
import { playerQueue } from "../fixtures/playerQueue";
import { queueItem } from "../fixtures/queueItem";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiMock, callbacks, storeMock, unsubscribe } = vi.hoisted(() => ({
  apiMock: {
    players: {} as Record<string, Player>,
    queues: {} as Record<string, PlayerQueue>,
    playerCommandPower: vi.fn<MusicAssistantApi["playerCommandPower"]>(),
    playerCommandSetMembers:
      vi.fn<MusicAssistantApi["playerCommandSetMembers"]>(),
    subscribe_multi: vi.fn(),
  },
  callbacks: [] as CallableFunction[],
  storeMock: {
    activePlayerId: undefined as string | undefined,
  },
  unsubscribe: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  default: apiMock,
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

function createPlayer(overrides: Partial<Player> = {}): Player {
  return player({
    player_id: "leader",
    group_members: ["leader", "child"],
    active_source: "leader",
    ...overrides,
  });
}

function setActiveGroup(state = PlaybackState.PLAYING) {
  const leader = createPlayer();
  const child = createPlayer({
    player_id: "child",
    name: "Office",
    group_members: [],
    synced_to: leader.player_id,
    active_source: leader.player_id,
  });
  apiMock.players = {
    [leader.player_id]: leader,
    [child.player_id]: child,
  };
  apiMock.queues = {
    [leader.player_id]: playerQueue({
      queue_id: leader.player_id,
      state,
      current_item: queueItem({ queue_id: leader.player_id }),
    }),
  };
  return { child, leader };
}

function addGroupMember(leader: Player, playerId: string): Player {
  const member = createPlayer({
    player_id: playerId,
    group_members: [],
    synced_to: leader.player_id,
    active_source: leader.player_id,
  });
  leader.group_members.push(playerId);
  apiMock.players[playerId] = member;
  return member;
}

type PlayerChange = (leader: Player, child: Player) => void;

// the selection moves at once, the first look for the new leader comes right after
async function leaveGroup(leader: Player) {
  passSelectionToRemainingMembers(leader);
  await Promise.resolve();
}

describe("player group playback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    callbacks.length = 0;
    apiMock.players = {};
    apiMock.queues = {};
    apiMock.playerCommandPower.mockResolvedValue();
    apiMock.playerCommandSetMembers.mockResolvedValue();
    apiMock.subscribe_multi.mockImplementation((_events, callback) => {
      callbacks.push(callback);
      return unsubscribe;
    });
    storeMock.activePlayerId = undefined;
  });

  it.each<[string, PlayerChange]>([
    [
      "no other member is available",
      (_leader, child) => {
        child.available = false;
      },
    ],
    [
      "it is synced to another player",
      (leader) => {
        leader.synced_to = "other";
      },
    ],
    [
      "it is a group player",
      (leader) => {
        leader.type = PlayerType.GROUP;
      },
    ],
  ])("does not wait for a new leader when %s", (_case, change) => {
    const { child, leader } = setActiveGroup();
    storeMock.activePlayerId = leader.player_id;
    change(leader, child);

    passSelectionToRemainingMembers(leader);

    expect(apiMock.subscribe_multi).not.toHaveBeenCalled();
  });

  it("follows the leader reported by the server", async () => {
    const { child, leader } = setActiveGroup();
    storeMock.activePlayerId = leader.player_id;

    passSelectionToRemainingMembers(leader);
    expect(storeMock.activePlayerId).toBe(child.player_id);
    await Promise.resolve();
    expect(apiMock.subscribe_multi).toHaveBeenCalledWith(
      [EventType.PLAYER_UPDATED, EventType.QUEUE_UPDATED],
      expect.any(Function),
    );

    child.synced_to = null;
    callbacks[0]();
    expect(storeMock.activePlayerId).toBe(child.player_id);

    child.active_source = child.player_id;
    apiMock.queues[child.player_id] = playerQueue({
      queue_id: child.player_id,
      state: PlaybackState.PLAYING,
      current_item: queueItem({ queue_id: child.player_id }),
    });
    callbacks[0]();
    await Promise.resolve();

    expect(storeMock.activePlayerId).toBe(child.player_id);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("moves on to the member the server hands the queue to", async () => {
    const { child, leader } = setActiveGroup();
    const livingRoom = addGroupMember(leader, "living_room");
    storeMock.activePlayerId = leader.player_id;
    await leaveGroup(leader);
    expect(storeMock.activePlayerId).toBe(child.player_id);

    livingRoom.synced_to = null;
    callbacks[0]();
    expect(storeMock.activePlayerId).toBe(child.player_id);

    apiMock.queues[livingRoom.player_id] = playerQueue({
      queue_id: livingRoom.player_id,
      state: PlaybackState.PLAYING,
      current_item: queueItem({ queue_id: livingRoom.player_id }),
    });
    callbacks[0]();
    await Promise.resolve();

    expect(storeMock.activePlayerId).toBe(livingRoom.player_id);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("selects the remaining member when there is no item to follow", async () => {
    const { child, leader } = setActiveGroup();
    apiMock.queues[leader.player_id].current_item = null;
    storeMock.activePlayerId = leader.player_id;

    await leaveGroup(leader);

    expect(storeMock.activePlayerId).toBe(child.player_id);
    expect(apiMock.subscribe_multi).not.toHaveBeenCalled();
  });

  it("follows a paused queue to the leader that received it", async () => {
    const { child, leader } = setActiveGroup(PlaybackState.PAUSED);
    storeMock.activePlayerId = leader.player_id;
    await leaveGroup(leader);

    child.synced_to = null;
    apiMock.queues[leader.player_id] = playerQueue({
      queue_id: leader.player_id,
    });
    apiMock.queues[child.player_id] = playerQueue({
      queue_id: child.player_id,
      active: false,
      state: PlaybackState.IDLE,
      current_item: queueItem({ queue_id: child.player_id }),
    });
    callbacks[0]();
    await Promise.resolve();

    expect(storeMock.activePlayerId).toBe(child.player_id);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it.each([
    ["the first member that stays", "child"],
    ["another member", "living_room"],
  ])(
    "follows a stopped queue that the server hands to %s",
    async (_case, newLeaderId) => {
      const { child, leader } = setActiveGroup(PlaybackState.IDLE);
      addGroupMember(leader, "living_room");
      storeMock.activePlayerId = leader.player_id;
      await leaveGroup(leader);
      expect(storeMock.activePlayerId).toBe(child.player_id);
      expect(apiMock.subscribe_multi).toHaveBeenCalledOnce();

      apiMock.players[newLeaderId].synced_to = null;
      apiMock.queues[leader.player_id] = playerQueue({
        queue_id: leader.player_id,
      });
      apiMock.queues[newLeaderId] = playerQueue({
        queue_id: newLeaderId,
        state: PlaybackState.IDLE,
        current_item: queueItem({ queue_id: newLeaderId }),
      });
      callbacks[0]();
      await Promise.resolve();

      expect(storeMock.activePlayerId).toBe(newLeaderId);
      expect(unsubscribe).toHaveBeenCalledOnce();
    },
  );

  it("selects the first member that stays when a stopped queue is empty", async () => {
    const { child, leader } = setActiveGroup(PlaybackState.IDLE);
    addGroupMember(leader, "living_room");
    apiMock.queues[leader.player_id] = playerQueue({
      queue_id: leader.player_id,
    });
    storeMock.activePlayerId = leader.player_id;

    await leaveGroup(leader);

    expect(storeMock.activePlayerId).toBe(child.player_id);
    expect(apiMock.subscribe_multi).not.toHaveBeenCalled();
  });

  it.each([
    ["another item", queueItem({ queue_id: "child", queue_item_id: "item-2" })],
    ["no item", null],
  ])(
    "does not follow a member whose own queue holds %s",
    async (_case, currentItem) => {
      const { child, leader } = setActiveGroup();
      storeMock.activePlayerId = leader.player_id;
      await leaveGroup(leader);

      child.synced_to = null;
      child.active_source = child.player_id;
      apiMock.queues[child.player_id] = playerQueue({
        queue_id: child.player_id,
        state: PlaybackState.PLAYING,
        current_item: currentItem,
      });
      callbacks[0]();
      await Promise.resolve();

      expect(storeMock.activePlayerId).toBe(child.player_id);
      expect(unsubscribe).not.toHaveBeenCalled();
    },
  );

  it("does not override a newer player selection", async () => {
    const { child, leader } = setActiveGroup();
    storeMock.activePlayerId = leader.player_id;
    await leaveGroup(leader);

    storeMock.activePlayerId = "bedroom";
    child.synced_to = null;
    callbacks[0]();
    await Promise.resolve();

    expect(storeMock.activePlayerId).toBe("bedroom");
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("does not override the previous leader when it is selected again", async () => {
    const { child, leader } = setActiveGroup();
    storeMock.activePlayerId = leader.player_id;
    await leaveGroup(leader);

    storeMock.activePlayerId = leader.player_id;
    child.synced_to = null;
    apiMock.queues[child.player_id] = playerQueue({
      queue_id: child.player_id,
      state: PlaybackState.PLAYING,
      current_item: queueItem({ queue_id: child.player_id }),
    });
    callbacks[0]();
    await Promise.resolve();

    expect(storeMock.activePlayerId).toBe(leader.player_id);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("leaves the selection of another player alone", async () => {
    const { leader } = setActiveGroup();
    storeMock.activePlayerId = "bedroom";

    await leaveGroup(leader);

    expect(storeMock.activePlayerId).toBe("bedroom");
    expect(apiMock.subscribe_multi).not.toHaveBeenCalled();
  });

  it("powers off a playing leader without asking", async () => {
    const { child, leader } = setActiveGroup();
    storeMock.activePlayerId = leader.player_id;

    await togglePlayerPower(leader);

    expect(apiMock.playerCommandPower).toHaveBeenCalledWith(
      leader.player_id,
      false,
    );
    expect(apiMock.playerCommandSetMembers).not.toHaveBeenCalled();
    expect(storeMock.activePlayerId).toBe(child.player_id);
    expect(apiMock.subscribe_multi).toHaveBeenCalledOnce();
  });

  it("stops waiting for a new leader when powering off fails", async () => {
    const { leader } = setActiveGroup();
    storeMock.activePlayerId = leader.player_id;
    apiMock.playerCommandPower.mockRejectedValue(new Error("unreachable"));

    await expect(togglePlayerPower(leader)).rejects.toThrow("unreachable");

    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("changes power directly when no playback transfer is possible", async () => {
    const { leader } = setActiveGroup(PlaybackState.IDLE);
    storeMock.activePlayerId = leader.player_id;

    await togglePlayerPower(leader);
    expect(apiMock.playerCommandPower).toHaveBeenCalledWith(
      leader.player_id,
      false,
    );
    expect(storeMock.activePlayerId).toBe(leader.player_id);
    expect(apiMock.subscribe_multi).not.toHaveBeenCalled();

    leader.powered = false;
    await togglePlayerPower(leader);
    expect(apiMock.playerCommandPower).toHaveBeenLastCalledWith(
      leader.player_id,
      true,
    );
  });

  it("selects the first other member that can be selected", () => {
    const { child, leader } = setActiveGroup(PlaybackState.IDLE);
    const livingRoom = addGroupMember(leader, "living_room");
    child.type = PlayerType.DISPLAY;
    livingRoom.available = false;
    storeMock.activePlayerId = leader.player_id;

    passSelectionToRemainingMembers(leader);
    expect(storeMock.activePlayerId).toBe(leader.player_id);

    livingRoom.available = true;
    passSelectionToRemainingMembers(leader);
    expect(storeMock.activePlayerId).toBe(livingRoom.player_id);
  });

  it("keeps a group player or a synced player selected", () => {
    const { leader } = setActiveGroup();
    storeMock.activePlayerId = leader.player_id;

    leader.type = PlayerType.GROUP;
    passSelectionToRemainingMembers(leader);
    expect(storeMock.activePlayerId).toBe(leader.player_id);

    leader.type = PlayerType.PLAYER;
    leader.synced_to = "other";
    passSelectionToRemainingMembers(leader);
    expect(storeMock.activePlayerId).toBe(leader.player_id);
  });
});
