/**
 * Tests for the click/play-button behaviour: handlePlayBtnClick follows the
 * play actions of the player_queues core config (default_play_action_*_track)
 * and keeps its default behaviour when that read fails; handleMediaItemClick
 * follows the click actions the user chose in their preferences (click_action_*).
 */
import type { MusicAssistantApi } from "@/plugins/api";
import { describe, expect, it, vi, beforeEach } from "vitest";

const {
  mockPlayMedia,
  mockGetCoreConfigValue,
  mockGetItem,
  mockRouterPush,
  mockCurrentRoute,
  mockItemIsAvailable,
  mockCurrentUser,
} = vi.hoisted(() => ({
  mockPlayMedia: vi.fn<MusicAssistantApi["playMedia"]>(),
  mockGetCoreConfigValue: vi.fn(),
  mockGetItem: vi.fn<MusicAssistantApi["getItem"]>(),
  mockRouterPush: vi.fn(),
  mockCurrentRoute: { value: { fullPath: "" } },
  mockItemIsAvailable: vi.fn(() => true),
  mockCurrentUser: { preferences: {} as Record<string, unknown> },
}));

vi.mock("@/plugins/api", () => ({
  api: {
    serverInfo: { value: null },
    players: {},
    playMedia: mockPlayMedia,
    getCoreConfigValue: mockGetCoreConfigValue,
    getItem: mockGetItem,
  },
}));

vi.mock("@/plugins/store", () => ({
  store: {
    activePlayer: { available: true, player_id: "test_player" },
    activePlayerQueue: {
      queue_id: "test_queue",
      items: 10,
      state: "playing",
    },
    currentUser: mockCurrentUser,
  },
}));

// signed in as a member unless a test says otherwise
vi.mock("@/plugins/auth", async () => {
  const { BUILTIN_ROLE_SCOPES, scopeChecker } =
    await import("../fixtures/scopes");
  return {
    authManager: { hasScope: vi.fn(scopeChecker(BUILTIN_ROLE_SCOPES.user)) },
  };
});

vi.mock("@/plugins/breakpoint", () => ({
  getBreakpointValue: vi.fn(() => false),
}));

vi.mock("@/plugins/router", () => ({
  default: { push: mockRouterPush, currentRoute: mockCurrentRoute },
}));

vi.mock("@/plugins/web_player", () => ({
  webPlayer: { player_id: null },
  WebPlayerMode: {},
}));

vi.mock("@/layouts/default/ItemContextMenu.vue", () => ({
  showContextMenuForMediaItem: vi.fn(),
  showPlayMenuForMediaItem: vi.fn(),
}));

vi.mock("@/plugins/api/helpers", () => ({
  itemIsAvailable: mockItemIsAvailable,
  // what the real helper does, which this module-wide mock would otherwise hide
  isExternalItem: (item: { provider: string }) => item.provider === "external",
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

vi.mock("vue-sonner", () => ({
  toast: { error: vi.fn() },
}));

import { useStartingItems } from "@/composables/useStartingItems";
import {
  handleMediaItemClick,
  handlePlayBtnClick,
} from "@/helpers/media_item_actions";
import {
  showContextMenuForMediaItem,
  showPlayMenuForMediaItem,
} from "@/layouts/default/ItemContextMenu.vue";
import { authManager } from "@/plugins/auth";
import { album } from "../fixtures/album";
import { artist } from "../fixtures/artist";
import { audioSource } from "../fixtures/audioSource";
import { genre } from "../fixtures/genre";
import { playlist } from "../fixtures/playlist";
import { podcastEpisode } from "../fixtures/podcastEpisode";
import { radio } from "../fixtures/radio";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";
import { track } from "../fixtures/track";

const playedTrack = track({ item_id: "track1", name: "Track 1" });
const parentPlaylist = playlist({ item_id: "pl1", name: "Playlist 1" });
const parentAlbum = album({ item_id: "alb1", name: "Album 1" });

beforeEach(() => {
  mockPlayMedia.mockReset();
  mockPlayMedia.mockResolvedValue(undefined);
  mockGetCoreConfigValue.mockReset();
  mockRouterPush.mockReset();
  mockGetItem.mockReset();
  mockCurrentRoute.value.fullPath = "/artists/library/1";
  mockItemIsAvailable.mockReset().mockReturnValue(true);
  mockCurrentUser.preferences = {};
  vi.mocked(showContextMenuForMediaItem).mockClear();
  vi.mocked(authManager.hasScope).mockImplementation(
    scopeChecker(BUILTIN_ROLE_SCOPES.user),
  );
});

describe("handlePlayBtnClick while an item is still starting", () => {
  const otherTrack = track({
    item_id: "track2",
    name: "Track 2",
    uri: "library://track/track2",
  });

  it("ignores another press on that item and plays any other", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    mockPlayMedia.mockReturnValue(promise);

    await handlePlayBtnClick(playedTrack, 0, 0);
    await handlePlayBtnClick(playedTrack, 0, 0);
    expect(mockPlayMedia.mock.calls).toEqual([[playedTrack]]);

    await handlePlayBtnClick(otherTrack, 0, 0);
    expect(mockPlayMedia).toHaveBeenLastCalledWith(otherTrack);

    resolve();
    await promise;
    await handlePlayBtnClick(playedTrack, 0, 0);
    expect(mockPlayMedia).toHaveBeenCalledTimes(3);
  });

  it("ignores another press while the play action is still being read", async () => {
    const { promise, resolve } = Promise.withResolvers<string>();
    mockGetCoreConfigValue.mockReturnValue(promise);
    const { isStarting } = useStartingItems();

    const firstPress = handlePlayBtnClick(playedTrack, 0, 0, parentAlbum);
    const secondPress = handlePlayBtnClick(playedTrack, 0, 0, parentAlbum);
    expect(isStarting(playedTrack.uri)).toBe(true);

    resolve("play_from_here");
    await Promise.all([firstPress, secondPress]);
    expect(mockPlayMedia).toHaveBeenCalledOnce();

    await vi.waitFor(() => expect(isStarting(playedTrack.uri)).toBe(false));
  });

  it("still opens its play menu", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    mockPlayMedia.mockReturnValue(promise);
    vi.mocked(showPlayMenuForMediaItem).mockResolvedValue(undefined);

    await handlePlayBtnClick(playedTrack, 0, 0);
    await handlePlayBtnClick(playedTrack, 0, 0, undefined, true);

    expect(showPlayMenuForMediaItem).toHaveBeenCalledOnce();
    resolve();
    await promise;
  });
});

describe("handlePlayBtnClick honours default_play_action_*_track", () => {
  it("plays just the track when the playlist setting is 'play_track'", async () => {
    mockGetCoreConfigValue.mockResolvedValue("play_track");

    await handlePlayBtnClick(playedTrack, 0, 0, parentPlaylist);

    expect(mockGetCoreConfigValue).toHaveBeenCalledWith(
      "player_queues",
      "default_play_action_playlist_track",
    );
    expect(mockPlayMedia).toHaveBeenCalledWith(playedTrack);
  });

  it("plays just the track when the album setting is 'play_track'", async () => {
    mockGetCoreConfigValue.mockResolvedValue("play_track");

    await handlePlayBtnClick(playedTrack, 0, 0, parentAlbum);

    expect(mockGetCoreConfigValue).toHaveBeenCalledWith(
      "player_queues",
      "default_play_action_album_track",
    );
    expect(mockPlayMedia).toHaveBeenCalledWith(playedTrack);
  });

  it("plays the playlist from the track when the setting is 'play_from_here'", async () => {
    mockGetCoreConfigValue.mockResolvedValue("play_from_here");

    await handlePlayBtnClick(playedTrack, 0, 0, parentPlaylist, false, "name");

    expect(mockPlayMedia).toHaveBeenCalledWith(parentPlaylist.uri, undefined, {
      start_item: playedTrack.item_id,
      sort_by: "name",
    });
  });

  it("plays the album from the track when the setting is any other/unexpected value", async () => {
    mockGetCoreConfigValue.mockResolvedValue("some_future_value");

    await handlePlayBtnClick(playedTrack, 0, 0, parentAlbum);

    expect(mockPlayMedia).toHaveBeenCalledWith(parentAlbum.uri, undefined, {
      start_item: playedTrack.item_id,
      sort_by: undefined,
    });
  });

  it("falls back to play-from-here when the config read rejects", async () => {
    mockGetCoreConfigValue.mockRejectedValue(new Error("no connection"));

    await handlePlayBtnClick(playedTrack, 0, 0, parentPlaylist);

    expect(mockPlayMedia).toHaveBeenCalledWith(parentPlaylist.uri, undefined, {
      start_item: playedTrack.item_id,
      sort_by: undefined,
    });
  });
});

describe("handleMediaItemClick honours the user's click_action_*", () => {
  it.each([
    { item: album({ item_id: "a1" }), key: "click_action_album" },
    { item: artist({ item_id: "ar1" }), key: "click_action_artist" },
    {
      item: playlist({ item_id: "pl2" }),
      key: "click_action_playlist",
    },
    { item: track({ item_id: "t1" }), key: "click_action_track" },
    {
      item: genre({ item_id: "g1", is_playable: true }),
      key: "click_action_genre",
    },
    {
      item: radio({ item_id: "r1" }),
      key: "click_action_radio",
    },
    {
      item: podcastEpisode({ item_id: "ep1" }),
      key: "click_action_podcast_episode",
    },
  ])(
    "plays $item.media_type directly when its click action is 'play'",
    async ({ item, key }) => {
      mockCurrentUser.preferences = { [key]: "play" };

      await handleMediaItemClick(item, 0, 0);

      expect(mockGetCoreConfigValue).not.toHaveBeenCalled();
      expect(mockPlayMedia).toHaveBeenCalledWith(item);
      expect(mockRouterPush).not.toHaveBeenCalled();
    },
  );

  it("plays an audio source directly without reading a click-action setting", async () => {
    const source = audioSource({ item_id: "as1" });

    await handleMediaItemClick(source, 0, 0);

    expect(mockGetCoreConfigValue).not.toHaveBeenCalled();
    expect(mockPlayMedia).toHaveBeenCalledWith(source);
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  it("keeps a non-playable genre on the details view even when its click action is 'play'", async () => {
    const nonPlayableGenre = genre({ item_id: "g2" });
    mockCurrentUser.preferences = { click_action_genre: "play" };

    await handleMediaItemClick(nonPlayableGenre, 0, 0);

    expect(mockRouterPush).toHaveBeenCalledWith({
      name: nonPlayableGenre.media_type,
      params: {
        itemId: nonPlayableGenre.item_id,
        provider: nonPlayableGenre.provider,
      },
    });
    expect(mockPlayMedia).not.toHaveBeenCalled();
  });

  it.each([
    { item: album({ item_id: "a1" }), key: "click_action_album" },
    { item: artist({ item_id: "ar1" }), key: "click_action_artist" },
    { item: playlist({ item_id: "pl2" }), key: "click_action_playlist" },
    { item: track({ item_id: "t1" }), key: "click_action_track" },
    {
      item: genre({ item_id: "g1", is_playable: true }),
      key: "click_action_genre",
    },
    { item: radio({ item_id: "r1" }), key: "click_action_radio" },
    {
      item: podcastEpisode({ item_id: "ep1" }),
      key: "click_action_podcast_episode",
    },
  ])(
    "opens the details view for $item.media_type when its click action is 'browse'",
    async ({ item, key }) => {
      mockCurrentUser.preferences = { [key]: "browse" };

      await handleMediaItemClick(item, 0, 0);

      expect(mockRouterPush).toHaveBeenCalledWith({
        name: item.media_type,
        params: {
          itemId: item.item_id,
          provider: item.provider,
        },
      });
      expect(mockPlayMedia).not.toHaveBeenCalled();
    },
  );

  it("opens the details view when the click action holds an unexpected value", async () => {
    const theAlbum = album({ item_id: "a1" });
    mockCurrentUser.preferences = { click_action_album: "something_else" };

    await handleMediaItemClick(theAlbum, 0, 0);

    expect(mockRouterPush).toHaveBeenCalledWith({
      name: theAlbum.media_type,
      params: {
        itemId: theAlbum.item_id,
        provider: theAlbum.provider,
      },
    });
    expect(mockPlayMedia).not.toHaveBeenCalled();
  });

  it("plays a track and opens an artist until the user chooses", async () => {
    const theTrack = track({ item_id: "t1" });
    const theArtist = artist({ item_id: "ar1" });

    await handleMediaItemClick(theTrack, 0, 0);
    await handleMediaItemClick(theArtist, 0, 0);

    expect(mockPlayMedia).toHaveBeenCalledExactlyOnceWith(theTrack);
    expect(mockRouterPush).toHaveBeenCalledExactlyOnceWith({
      name: theArtist.media_type,
      params: {
        itemId: theArtist.item_id,
        provider: theArtist.provider,
      },
    });
  });
});

describe("handleMediaItemClick on an external item", () => {
  // the server lists items it knows only by an external id without provider
  // mappings, so nothing is available on a music service yet
  const release = album({
    item_id: "musicbrainz_releasegroupid:rg-1",
    provider: "external",
    provider_mappings: [],
    is_playable: false,
  });
  const topTrack = track({
    item_id: "musicbrainz_recordingid:rec-1",
    provider: "external",
    provider_mappings: [],
  });
  // the same album on one of the user's music services
  const resolvedAlbum = album({ item_id: "sp-1", provider: "spotify" });

  beforeEach(() => {
    mockItemIsAvailable.mockReturnValue(false);
  });

  it("opens the page of the album it is found as instead of the menu an unavailable item gets", async () => {
    mockGetItem.mockResolvedValue(resolvedAlbum);

    await handleMediaItemClick(release, 0, 0);

    expect(mockGetItem).toHaveBeenCalledWith(
      release.media_type,
      "musicbrainz_releasegroupid:rg-1",
      "external",
    );
    expect(mockRouterPush).toHaveBeenCalledWith({
      name: resolvedAlbum.media_type,
      params: { itemId: "sp-1", provider: "spotify" },
    });
    expect(showContextMenuForMediaItem).not.toHaveBeenCalled();
    expect(mockPlayMedia).not.toHaveBeenCalled();
  });

  it("never plays an album, whatever its click action says", async () => {
    mockCurrentUser.preferences = { click_action_album: "play" };
    mockGetItem.mockResolvedValue(resolvedAlbum);

    await handleMediaItemClick(release, 0, 0);

    expect(mockPlayMedia).not.toHaveBeenCalled();
    expect(mockRouterPush).toHaveBeenCalledTimes(1);
  });

  it("plays a track when its click action says play", async () => {
    mockCurrentUser.preferences = { click_action_track: "play" };

    await handleMediaItemClick(topTrack, 0, 0);

    expect(mockPlayMedia).toHaveBeenCalledWith(topTrack);
    expect(mockGetItem).not.toHaveBeenCalled();
    expect(showContextMenuForMediaItem).not.toHaveBeenCalled();
  });

  it("opens the page of the track it is found as when tracks open", async () => {
    mockCurrentUser.preferences = { click_action_track: "browse" };
    mockGetItem.mockResolvedValue(track({ item_id: "5", provider: "library" }));

    await handleMediaItemClick(topTrack, 0, 0);

    expect(mockGetItem).toHaveBeenCalledWith(
      topTrack.media_type,
      "musicbrainz_recordingid:rec-1",
      "external",
    );
    expect(mockRouterPush).toHaveBeenCalledWith({
      name: topTrack.media_type,
      params: { itemId: "5", provider: "library" },
    });
    expect(mockPlayMedia).not.toHaveBeenCalled();
    expect(showContextMenuForMediaItem).not.toHaveBeenCalled();
  });
});

describe("click behaviour for a guest", () => {
  beforeEach(() => {
    vi.mocked(authManager.hasScope).mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.guest),
    );
  });

  it("plays the playlist from the track without asking the server", async () => {
    await handlePlayBtnClick(playedTrack, 0, 0, parentPlaylist);

    expect(mockGetCoreConfigValue).not.toHaveBeenCalled();
    expect(mockPlayMedia).toHaveBeenCalledWith(parentPlaylist.uri, undefined, {
      start_item: playedTrack.item_id,
      sort_by: undefined,
    });
  });

  it("opens the details view, whatever the click action says", async () => {
    const item = track({ item_id: "t1" });
    mockCurrentUser.preferences = { click_action_track: "play" };

    await handleMediaItemClick(item, 0, 0);

    expect(mockGetCoreConfigValue).not.toHaveBeenCalled();
    expect(mockPlayMedia).not.toHaveBeenCalled();
    expect(mockRouterPush).toHaveBeenCalledWith({
      name: item.media_type,
      params: { itemId: item.item_id, provider: item.provider },
    });
  });
});
