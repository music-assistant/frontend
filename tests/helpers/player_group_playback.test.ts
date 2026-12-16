import {
  requestGroupPlaybackConfirmation,
  selectRemainingGroupMember,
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
import {
  eventbus,
  type PlayerGroupPlaybackDialogEvent,
} from "@/plugins/eventbus";
import { player } from "../fixtures/player";
import { playerQueue } from "../fixtures/playerQueue";
import { queueItem } from "../fixtures/queueItem";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
    companionPlayerId: undefined as string | undefined,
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

let dialogEvent: PlayerGroupPlaybackDialogEvent | undefined;
const captureDialog = (event: PlayerGroupPlaybackDialogEvent) => {
  dialogEvent = event;
};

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
    storeMock.companionPlayerId = undefined;
    dialogEvent = undefined;
    eventbus.on("playerGroupPlaybackDialog", captureDialog);
  });

  afterEach(() => {
    eventbus.off("playerGroupPlaybackDialog", captureDialog);
  });

  it.each([PlaybackState.PLAYING, PlaybackState.PAUSED])(
    "asks what to do with an active %s queue",
    (state) => {
      const { leader } = setActiveGroup(state);

      expect(requestGroupPlaybackConfirmation(leader, "remove", vi.fn())).toBe(
        true,
      );
      expect(dialogEvent).toMatchObject({
        change: "remove",
        playerName: leader.name,
        isThisDevice: false,
      });
    },
  );

  it("tells the dialog when the player is this device", () => {
    const { leader } = setActiveGroup();
    storeMock.companionPlayerId = leader.player_id;

    expect(requestGroupPlaybackConfirmation(leader, "remove", vi.fn())).toBe(
      true,
    );
    expect(dialogEvent).toMatchObject({ isThisDevice: true });
  });

  it("does not ask when the server cannot transfer playback", () => {
    const { child, leader } = setActiveGroup(PlaybackState.IDLE);
    expect(requestGroupPlaybackConfirmation(leader, "remove", vi.fn())).toBe(
      false,
    );

    apiMock.queues[leader.player_id].state = PlaybackState.PLAYING;
    child.available = false;
    expect(requestGroupPlaybackConfirmation(leader, "remove", vi.fn())).toBe(
      false,
    );

    child.available = true;
    leader.synced_to = "other";
    expect(requestGroupPlaybackConfirmation(leader, "remove", vi.fn())).toBe(
      false,
    );

    leader.synced_to = null;
    leader.type = PlayerType.GROUP;
    expect(requestGroupPlaybackConfirmation(leader, "remove", vi.fn())).toBe(
      false,
    );
  });

  it("follows the leader reported by the server", async () => {
    const { child, leader } = setActiveGroup();
    const keepPlaying = vi.fn();
    storeMock.activePlayerId = leader.player_id;
    requestGroupPlaybackConfirmation(leader, "remove", keepPlaying);

    await dialogEvent?.onKeepPlaying();
    expect(keepPlaying).toHaveBeenCalledOnce();
    expect(storeMock.activePlayerId).toBe(child.player_id);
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

  it("selects the remaining member as soon as playback is kept", async () => {
    const { child, leader } = setActiveGroup();
    const removeLeader = vi.fn();
    storeMock.activePlayerId = leader.player_id;
    requestGroupPlaybackConfirmation(leader, "remove", removeLeader);

    const keepingPlayback = dialogEvent?.onKeepPlaying();

    expect(storeMock.activePlayerId).toBe(child.player_id);
    expect(removeLeader).toHaveBeenCalledOnce();
    await keepingPlayback;
  });

  it("moves on to the member the server hands the queue to", async () => {
    const { child, leader } = setActiveGroup();
    const livingRoom = addGroupMember(leader, "living_room");
    storeMock.activePlayerId = leader.player_id;
    requestGroupPlaybackConfirmation(leader, "remove", vi.fn());
    await dialogEvent?.onKeepPlaying();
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
    requestGroupPlaybackConfirmation(leader, "remove", vi.fn());

    await dialogEvent?.onKeepPlaying();

    expect(storeMock.activePlayerId).toBe(child.player_id);
    expect(apiMock.subscribe_multi).not.toHaveBeenCalled();
  });

  it("follows a paused queue to the leader that received it", async () => {
    const { child, leader } = setActiveGroup(PlaybackState.PAUSED);
    storeMock.activePlayerId = leader.player_id;
    requestGroupPlaybackConfirmation(leader, "remove", vi.fn());
    await dialogEvent?.onKeepPlaying();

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
    ["another item", queueItem({ queue_id: "child", queue_item_id: "item-2" })],
    ["no item", null],
  ])(
    "does not follow a member whose own queue holds %s",
    async (_case, currentItem) => {
      const { child, leader } = setActiveGroup();
      storeMock.activePlayerId = leader.player_id;
      requestGroupPlaybackConfirmation(leader, "remove", vi.fn());
      await dialogEvent?.onKeepPlaying();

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
    requestGroupPlaybackConfirmation(leader, "remove", vi.fn());
    await dialogEvent?.onKeepPlaying();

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
    requestGroupPlaybackConfirmation(leader, "remove", vi.fn());
    await dialogEvent?.onKeepPlaying();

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

  it("stops playback by removing every group member", async () => {
    const { leader } = setActiveGroup();
    requestGroupPlaybackConfirmation(leader, "remove", vi.fn());

    await dialogEvent?.onStopAndUngroup();

    expect(apiMock.playerCommandSetMembers).toHaveBeenCalledWith(
      leader.player_id,
      undefined,
      ["leader", "child"],
    );
    expect(apiMock.playerCommandPower).not.toHaveBeenCalled();
  });

  it("selects the remaining member when stopping and ungrouping", async () => {
    const { child, leader } = setActiveGroup();
    storeMock.activePlayerId = leader.player_id;
    requestGroupPlaybackConfirmation(leader, "remove", vi.fn());

    const stopping = dialogEvent?.onStopAndUngroup();

    expect(storeMock.activePlayerId).toBe(child.player_id);
    await stopping;
    expect(apiMock.playerCommandSetMembers).toHaveBeenCalledWith(
      leader.player_id,
      undefined,
      ["leader", "child"],
    );
  });

  it.each([
    ["keeping playback", "onKeepPlaying"],
    ["stopping", "onStopAndUngroup"],
  ] as const)(
    "leaves the selection of another player alone when %s",
    async (_case, choice) => {
      const { leader } = setActiveGroup();
      storeMock.activePlayerId = "bedroom";
      requestGroupPlaybackConfirmation(leader, "remove", vi.fn());

      await dialogEvent?.[choice]();

      expect(storeMock.activePlayerId).toBe("bedroom");
      expect(apiMock.subscribe_multi).not.toHaveBeenCalled();
    },
  );

  it("ungroups before powering off the leader", async () => {
    const { leader } = setActiveGroup();
    togglePlayerPower(leader);

    expect(dialogEvent?.change).toBe("power_off");
    expect(apiMock.playerCommandPower).not.toHaveBeenCalled();

    await dialogEvent?.onStopAndUngroup();

    expect(apiMock.playerCommandSetMembers).toHaveBeenCalledBefore(
      apiMock.playerCommandPower,
    );
    expect(apiMock.playerCommandPower).toHaveBeenCalledWith(
      leader.player_id,
      false,
    );
  });

  it("keeps the selection when stopping to power off", async () => {
    const { leader } = setActiveGroup();
    storeMock.activePlayerId = leader.player_id;
    togglePlayerPower(leader);

    await dialogEvent?.onStopAndUngroup();

    expect(storeMock.activePlayerId).toBe(leader.player_id);
    expect(apiMock.playerCommandPower).toHaveBeenCalledWith(
      leader.player_id,
      false,
    );
  });

  it("changes power directly when no playback transfer is possible", async () => {
    const { leader } = setActiveGroup(PlaybackState.IDLE);

    await togglePlayerPower(leader);
    expect(apiMock.playerCommandPower).toHaveBeenCalledWith(
      leader.player_id,
      false,
    );
    expect(dialogEvent).toBeUndefined();

    leader.powered = false;
    await togglePlayerPower(leader);
    expect(apiMock.playerCommandPower).toHaveBeenLastCalledWith(
      leader.player_id,
      true,
    );
  });

  it("selects the first other member that can be selected", () => {
    const { child, leader } = setActiveGroup();
    const livingRoom = addGroupMember(leader, "living_room");
    child.type = PlayerType.DISPLAY;
    livingRoom.available = false;
    storeMock.activePlayerId = leader.player_id;

    selectRemainingGroupMember(leader);
    expect(storeMock.activePlayerId).toBe(leader.player_id);

    livingRoom.available = true;
    selectRemainingGroupMember(leader);
    expect(storeMock.activePlayerId).toBe(livingRoom.player_id);
  });

  it("keeps a group player or a synced player selected", () => {
    const { leader } = setActiveGroup();
    storeMock.activePlayerId = leader.player_id;

    leader.type = PlayerType.GROUP;
    selectRemainingGroupMember(leader);
    expect(storeMock.activePlayerId).toBe(leader.player_id);

    leader.type = PlayerType.PLAYER;
    leader.synced_to = "other";
    selectRemainingGroupMember(leader);
    expect(storeMock.activePlayerId).toBe(leader.player_id);
  });
});
