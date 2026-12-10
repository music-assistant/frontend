import {
  getPlaybackContextMenuItems,
  showPlayMenuForMediaItem,
  type ContextMenuItem,
} from "@/layouts/default/ItemContextMenu.vue";
import type { ContextMenuDialogEvent } from "@/plugins/eventbus";
import {
  QueueOption,
  SortDirection,
  SortField,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { $t } from "@/plugins/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { album } from "../fixtures/album";
import { audioSource } from "../fixtures/audioSource";
import { podcast } from "../fixtures/podcast";
import { playlist } from "../fixtures/playlist";
import { podcastEpisode } from "../fixtures/podcastEpisode";
import { providerMapping } from "../fixtures/providerMapping";
import { radio } from "../fixtures/radio";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";
import { track } from "../fixtures/track";

const { apiMock, emittedMenus, storeMock } = vi.hoisted(() => ({
  emittedMenus: [] as ContextMenuDialogEvent[],
  apiMock: {
    getCoreConfigValue: vi.fn(),
    playMedia: vi.fn(),
    providers: { "test_provider--1": { available: true } },
    providerManifests: {},
    players: {},
  },
  storeMock: {
    activePlayer: { player_id: "player-1" },
    activePlayerId: "player-1",
    currentUser: undefined as
      { preferences: Record<string, unknown> } | undefined,
  },
}));

vi.mock("@/plugins/api", () => ({ default: apiMock, api: apiMock }));
vi.mock("@/plugins/store", () => ({ store: storeMock }));
// signed in as a member unless a test says otherwise
vi.mock("@/plugins/auth", async () => {
  const { BUILTIN_ROLE_SCOPES, scopeChecker } =
    await import("../fixtures/scopes");
  return {
    authManager: { hasScope: vi.fn(scopeChecker(BUILTIN_ROLE_SCOPES.user)) },
  };
});
vi.mock("@/plugins/eventbus", () => ({
  eventbus: {
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn((_type: string, payload: ContextMenuDialogEvent) => {
      emittedMenus.push(payload);
    }),
  },
}));

// an item only counts as available when one of its mappings resolves to a loaded provider
const mappings = [providerMapping()];

beforeEach(() => {
  vi.clearAllMocks();
  emittedMenus.length = 0;
  apiMock.getCoreConfigValue.mockResolvedValue(QueueOption.REPLACE);
  vi.mocked(authManager.hasScope).mockImplementation(
    scopeChecker(BUILTIN_ROLE_SCOPES.user),
  );
  // every enqueue option is the expert's; the standard menu has its own tests
  storeMock.currentUser = { preferences: { expert_mode: true } };
});

/** The queue option each of these menu entries plays with, in their order. */
function queueOptionsOf(entries: ContextMenuItem[]): unknown[] {
  return entries.map((entry) => {
    apiMock.playMedia.mockClear();
    entry.action?.();
    return apiMock.playMedia.mock.calls[0]?.[1];
  });
}

describe("getPlaybackContextMenuItems", () => {
  it("offers a single play action for an audio source", async () => {
    const source = audioSource({ provider_mappings: mappings });

    const items = await getPlaybackContextMenuItems([source]);
    items[0].action?.();

    expect(items.map((x) => x.label)).toEqual(["play_now"]);
    expect(apiMock.playMedia).toHaveBeenCalledWith(
      [source.uri],
      QueueOption.REPLACE,
    );
  });

  it("keeps the queue for an audio source when the configured default does", async () => {
    apiMock.getCoreConfigValue.mockResolvedValue(QueueOption.PLAY);
    const source = audioSource({ provider_mappings: mappings });

    const items = await getPlaybackContextMenuItems([source]);
    items[0].action?.();

    expect(items.map((x) => x.label)).toEqual(["play_now"]);
    expect(apiMock.playMedia).toHaveBeenCalledWith(
      [source.uri],
      QueueOption.PLAY,
    );
  });

  it("keeps the enqueue options for radio, which shares the live sources default", async () => {
    const items = await getPlaybackContextMenuItems([
      radio({ provider_mappings: mappings }),
    ]);

    expect(items.find((x) => x.label == "enqueue")?.subItems).toHaveLength(5);
  });

  it("keeps the enqueue options for a track", async () => {
    const items = await getPlaybackContextMenuItems([
      track({ provider_mappings: mappings }),
    ]);

    expect(items.find((x) => x.label == "enqueue")?.subItems).toHaveLength(5);
  });
});

describe("showPlayMenuForMediaItem", () => {
  const emittedItems = (): ContextMenuItem[] => emittedMenus[0].items;

  it("offers a single play action for an audio source", async () => {
    await showPlayMenuForMediaItem(audioSource());

    expect(emittedItems().map((x) => x.label)).toEqual(["play_now"]);
  });

  it("offers every enqueue option for a track", async () => {
    await showPlayMenuForMediaItem(track());

    expect(emittedItems()).toHaveLength(5);
  });

  it("offers to play an episode on to the latest one of its podcast", async () => {
    const episode = podcastEpisode({ item_id: "ep1" });
    const show = podcast({ item_id: "pod1" });

    await showPlayMenuForMediaItem(episode, show);

    const [first] = emittedItems();
    expect(first.label).toBe("play_from_here_to_latest");
    first.action?.();
    expect(apiMock.playMedia).toHaveBeenCalledWith(show.uri, undefined, {
      start_item: "ep1",
    });
  });

  it("leaves that out for an episode without its podcast", async () => {
    await showPlayMenuForMediaItem(podcastEpisode());

    expect(emittedItems().map((x) => x.label)).not.toContain(
      "play_from_here_to_latest",
    );
  });
});

describe("playback in the order an album or playlist page lists its tracks", () => {
  const listingSort = {
    sort_field: SortField.DURATION,
    sort_direction: SortDirection.DESC,
  };

  it.each([
    { parent: playlist({ item_id: "pl1" }), label: "play_playlist_from" },
    { parent: album({ item_id: "al1" }), label: "play_album_from" },
  ])("plays on from a track with $label", async ({ parent, label }) => {
    const item = track({ item_id: "t2", provider_mappings: mappings });

    const items = await getPlaybackContextMenuItems(
      [item],
      parent,
      undefined,
      SortField.DURATION,
      SortDirection.DESC,
    );
    items.find((x) => x.label == label)?.action?.();

    expect(apiMock.playMedia).toHaveBeenCalledWith(parent.uri, undefined, {
      start_item: "t2",
      ...listingSort,
    });
  });

  it("plays an album from its play menu", async () => {
    const item = album({ item_id: "al1" });

    await showPlayMenuForMediaItem(
      item,
      undefined,
      0,
      0,
      undefined,
      SortField.DURATION,
      SortDirection.DESC,
    );
    emittedMenus[0].items[0].action?.();

    expect(apiMock.playMedia).toHaveBeenCalledWith(
      [item.uri],
      QueueOption.PLAY,
      listingSort,
    );
  });
});

describe("the play menu for a role that may not read the core settings", () => {
  beforeEach(() => {
    vi.mocked(authManager.hasScope).mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.guest),
    );
  });

  it("starts an audio source the server's default way without asking it", async () => {
    const source = audioSource({ provider_mappings: mappings });

    const items = await getPlaybackContextMenuItems([source]);
    items[0].action?.();

    expect(apiMock.getCoreConfigValue).not.toHaveBeenCalled();
    expect(apiMock.playMedia).toHaveBeenCalledWith([source.uri], undefined);
  });

  it("plays a track now the server's default way without asking it", async () => {
    const item = track({ provider_mappings: mappings });

    const items = await getPlaybackContextMenuItems([item]);
    items.find((x) => x.label == "play_now")?.action?.();

    expect(apiMock.getCoreConfigValue).not.toHaveBeenCalled();
    expect(apiMock.playMedia).toHaveBeenCalledWith([item.uri], undefined);
  });

  it.each([
    { item: track({ provider_mappings: mappings }) },
    { item: radio({ provider_mappings: mappings }) },
  ])(
    "marks none of the enqueue options for a $item.media_type",
    async ({ item }) => {
      const items = await getPlaybackContextMenuItems([item]);
      const options = items.find((x) => x.label == "enqueue")?.subItems ?? [];

      expect(apiMock.getCoreConfigValue).not.toHaveBeenCalled();
      expect(options).toHaveLength(5);
      expect(options.some((x) => x.selected)).toBe(false);
    },
  );
});

describe("the play menu for a track set to the automatic default", () => {
  beforeEach(() => {
    // the server keeps the queue while it plays or is paused, else replaces it
    apiMock.getCoreConfigValue.mockResolvedValue("auto");
  });

  it("plays a track now from the top of the menu, leaving the choice to the server", async () => {
    const item = track({ provider_mappings: mappings });

    const items = await getPlaybackContextMenuItems([item]);
    items[0].action?.();

    expect(items[0].label).toBe("play_now");
    expect(apiMock.playMedia).toHaveBeenCalledWith([item.uri], undefined);
  });

  it("marks none of the enqueue options", async () => {
    const items = await getPlaybackContextMenuItems([
      track({ provider_mappings: mappings }),
    ]);
    const options = items.find((x) => x.label == "enqueue")?.subItems ?? [];

    expect(options).toHaveLength(5);
    expect(options.some((x) => x.selected)).toBe(false);
  });
});

describe("the play menu in the standard experience", () => {
  beforeEach(() => {
    storeMock.currentUser = { preferences: {} };
  });

  const enqueueOptions = async () => {
    const items = await getPlaybackContextMenuItems([
      track({ provider_mappings: mappings }),
    ]);
    return items.find((x) => x.label == "enqueue")?.subItems ?? [];
  };

  it("offers three ways, under plain names", async () => {
    apiMock.getCoreConfigValue.mockResolvedValue(QueueOption.PLAY);

    const options = await enqueueOptions();

    expect(queueOptionsOf(options)).toEqual([
      QueueOption.PLAY,
      QueueOption.NEXT,
      QueueOption.ADD,
    ]);
    expect(options.map((x) => x.label)).toEqual([
      $t("play_now"),
      $t("play_next"),
      $t("queue_option.add"),
    ]);
  });

  it("plays now the way the configured default does", async () => {
    const options = await enqueueOptions();

    expect(queueOptionsOf(options)).toEqual([
      QueueOption.REPLACE,
      QueueOption.NEXT,
      QueueOption.ADD,
    ]);
    expect(options.map((x) => x.selected)).toEqual([true, false, false]);
  });

  it("leaves playing now to the server for a role that may not read the default", async () => {
    vi.mocked(authManager.hasScope).mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.guest),
    );

    const options = await enqueueOptions();

    expect(queueOptionsOf(options)).toEqual([
      undefined,
      QueueOption.NEXT,
      QueueOption.ADD,
    ]);
    expect(options.map((x) => x.selected)).toEqual([false, false, false]);
  });

  it("plays the configured default from the top of the menu", async () => {
    const items = await getPlaybackContextMenuItems([
      track({ provider_mappings: mappings }),
    ]);

    expect(items[0].label).toBe("play_now");
    expect(queueOptionsOf([items[0]])).toEqual([QueueOption.REPLACE]);
  });

  it("offers the same options in the play menu", async () => {
    await showPlayMenuForMediaItem(track());

    expect(queueOptionsOf(emittedMenus[0].items)).toEqual([
      QueueOption.REPLACE,
      QueueOption.NEXT,
      QueueOption.ADD,
    ]);
  });

  it("offers every option to the expert, under its full name", async () => {
    storeMock.currentUser = { preferences: { expert_mode: true } };
    apiMock.getCoreConfigValue.mockResolvedValue(QueueOption.PLAY);

    const options = await enqueueOptions();

    expect(queueOptionsOf(options)).toEqual([
      QueueOption.PLAY,
      QueueOption.NEXT,
      QueueOption.ADD,
      QueueOption.REPLACE,
      QueueOption.REPLACE_NEXT,
    ]);
    expect(options.map((x) => x.label)).toEqual([
      $t("queue_option.play"),
      $t("queue_option.next"),
      $t("queue_option.add"),
      $t("queue_option.replace"),
      $t("queue_option.replace_next"),
    ]);
  });
});
