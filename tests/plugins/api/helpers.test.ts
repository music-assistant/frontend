import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

const mocks = vi.hoisted(() => ({
  apiState: { value: "connected" as string },
  getProvider: vi.fn(),
  getProviderManifest: vi.fn(),
}));

vi.mock("@/plugins/api", async () => {
  // waitForApiInitialization watches api.state, so the mock has to carry a real
  // ref: assignments to a plain { value } would never reach the watcher.
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  mocks.apiState = ref(mocks.apiState.value);
  return {
    default: {
      serverInfo: { value: null },
      providers: {},
      queues: {},
      state: mocks.apiState,
      getProvider: mocks.getProvider,
      getProviderManifest: mocks.getProviderManifest,
    },
    ConnectionState: { INITIALIZED: "initialized" },
  };
});

import api from "@/plugins/api";
import {
  getCollectionFolder,
  getDeviceName,
  getListItemProviderIconDomain,
  getPlaylistMigrationProviders,
  getProviderRootDomain,
  mappedServices,
  isAudioSource,
  isExternalItem,
  isQueueInfiniteStream,
  isUnmatchedExternalItem,
  queueSourceCrossfadeProvider,
  resolvePlayerQueue,
  waitForApiInitialization,
} from "@/plugins/api/helpers";
import {
  CrossfadeMode,
  MediaType,
  ProviderFeature,
  ProviderType,
} from "@/plugins/api/interfaces";
import type {
  MediaItemType,
  PlayableMediaItemType,
  Player,
  ProviderInstance,
  ProviderMapping,
  QueueItem,
} from "@/plugins/api/interfaces";
import { album } from "../../fixtures/album";
import { collection } from "../../fixtures/collection";
import { itemMapping } from "../../fixtures/itemMapping";
import { playerQueue } from "../../fixtures/playerQueue";
import { playlist } from "../../fixtures/playlist";
import { providerInstance } from "../../fixtures/providerInstance";
import { providerMapping } from "../../fixtures/providerMapping";
import { queueItem } from "../../fixtures/queueItem";
import { track } from "../../fixtures/track";
import { user } from "../../fixtures/user";

describe("isAudioSource", () => {
  it("returns true for AUDIO_SOURCE media type", () => {
    const item = { media_type: MediaType.AUDIO_SOURCE } as MediaItemType;
    expect(isAudioSource(item)).toBe(true);
  });

  it("returns false for non-AudioSource media types", () => {
    for (const type of [
      MediaType.TRACK,
      MediaType.RADIO,
      MediaType.ALBUM,
      MediaType.PLAYLIST,
      MediaType.AUDIOBOOK,
    ]) {
      const item = { media_type: type } as MediaItemType;
      expect(isAudioSource(item)).toBe(false);
    }
  });

  it("returns false for undefined", () => {
    expect(isAudioSource(undefined)).toBe(false);
  });
});

describe("isExternalItem", () => {
  it("is true for an item known only by an external id", () => {
    expect(
      isExternalItem(
        track({
          item_id: "musicbrainz_recordingid:rec-1",
          provider: "external",
        }),
      ),
    ).toBe(true);
    // a track's album, as an item mapping in the same form
    expect(
      isExternalItem(
        itemMapping({ item_id: "isrc:USRC17607839", provider: "external" }),
      ),
    ).toBe(true);
  });

  it("is false for items of the library and of a music service", () => {
    expect(isExternalItem(album({ provider: "library" }))).toBe(false);
    expect(isExternalItem(track({ provider: "spotify" }))).toBe(false);
  });
});

describe("isUnmatchedExternalItem", () => {
  const release = (mappings: ProviderMapping[] = []) =>
    album({
      item_id: "musicbrainz_releasegroupid:rg-1",
      provider: "external",
      provider_mappings: mappings,
    });

  beforeEach(() => {
    api.providers["test_provider--1"] = providerInstance();
  });

  afterEach(() => {
    delete api.providers["test_provider--1"];
  });

  it("is true for an external item no music service is known to have", () => {
    expect(isUnmatchedExternalItem(release())).toBe(true);
    expect(
      isUnmatchedExternalItem(release([providerMapping({ available: false })])),
    ).toBe(true);
  });

  it("is false for an external item one of the user's services has", () => {
    expect(isUnmatchedExternalItem(release([providerMapping()]))).toBe(false);
  });

  it("is true while that service is unavailable", () => {
    api.providers["test_provider--1"] = providerInstance({ available: false });

    expect(isUnmatchedExternalItem(release([providerMapping()]))).toBe(true);
  });

  it("is false for items of the library and of a music service", () => {
    expect(isUnmatchedExternalItem(album({ provider: "library" }))).toBe(false);
  });
});

describe("queueSourceCrossfadeProvider", () => {
  const makeQueue = (crossfadeMode: CrossfadeMode | undefined) =>
    playerQueue({
      current_item: queueItem({
        streamdetails: {
          provider: "spotify--1",
          audio_processing: crossfadeMode
            ? { queue_processing: { crossfade_mode: crossfadeMode } }
            : undefined,
        },
      } as unknown as Partial<QueueItem>),
    });

  it("returns the provider that applies the fade itself", () => {
    expect(queueSourceCrossfadeProvider(makeQueue(CrossfadeMode.SOURCE))).toBe(
      "spotify--1",
    );
  });

  it("returns undefined when the fade is ours or absent", () => {
    for (const mode of [
      CrossfadeMode.SMART_CROSSFADE,
      CrossfadeMode.STANDARD_CROSSFADE,
      CrossfadeMode.DISABLED,
      undefined,
    ]) {
      expect(queueSourceCrossfadeProvider(makeQueue(mode))).toBeUndefined();
    }
  });

  it("returns undefined without a queue or a current item", () => {
    expect(queueSourceCrossfadeProvider(undefined)).toBeUndefined();
    expect(
      queueSourceCrossfadeProvider(playerQueue({ current_item: null })),
    ).toBeUndefined();
  });
});

describe("isQueueInfiniteStream", () => {
  const makeQueue = (mediaType: MediaType | undefined) =>
    playerQueue({
      current_item: mediaType
        ? queueItem({
            media_item: { media_type: mediaType } as PlayableMediaItemType,
          })
        : null,
    });

  it("returns true when the current item is a radio", () => {
    expect(isQueueInfiniteStream(makeQueue(MediaType.RADIO))).toBe(true);
  });

  it("returns true when the current item is an AudioSource", () => {
    expect(isQueueInfiniteStream(makeQueue(MediaType.AUDIO_SOURCE))).toBe(true);
  });

  it("returns false for finite media types", () => {
    for (const type of [
      MediaType.TRACK,
      MediaType.AUDIOBOOK,
      MediaType.PODCAST_EPISODE,
    ]) {
      expect(isQueueInfiniteStream(makeQueue(type))).toBe(false);
    }
  });

  it("returns false when the queue or current item is missing", () => {
    expect(isQueueInfiniteStream(undefined)).toBe(false);
    expect(isQueueInfiniteStream(makeQueue(undefined))).toBe(false);
  });
});

describe("resolvePlayerQueue", () => {
  const player = (fields: Partial<Player>) =>
    ({ player_id: "p1", ...fields }) as Player;

  beforeEach(() => {
    for (const key of Object.keys(api.queues)) delete api.queues[key];
  });

  it("returns the queue of the source the player is attached to", () => {
    api.queues["source-q"] = playerQueue({ queue_id: "source-q" });

    expect(
      resolvePlayerQueue(player({ active_source: "source-q" }))?.queue_id,
    ).toBe("source-q");
  });

  it("returns the player's own active queue when it has no source", () => {
    api.queues["p1"] = playerQueue({ queue_id: "p1", active: true });

    expect(resolvePlayerQueue(player({}))?.queue_id).toBe("p1");
  });

  it("returns the player's own queue reached through its source while inactive", () => {
    api.queues["p1"] = playerQueue({ queue_id: "p1", active: false });

    expect(resolvePlayerQueue(player({ active_source: "p1" }))?.queue_id).toBe(
      "p1",
    );
  });

  it("ignores the player's own queue while it is inactive", () => {
    api.queues["p1"] = playerQueue({ queue_id: "p1", active: false });

    expect(resolvePlayerQueue(player({}))).toBeUndefined();
  });

  it("returns undefined for an unknown source and for no player", () => {
    expect(
      resolvePlayerQueue(player({ active_source: "gone" })),
    ).toBeUndefined();
    expect(resolvePlayerQueue(undefined)).toBeUndefined();
  });
});

describe("waitForApiInitialization", () => {
  beforeEach(() => {
    mocks.apiState.value = "connected";
  });

  it("resolves immediately when the api is already initialized", async () => {
    mocks.apiState.value = "initialized";

    await expect(waitForApiInitialization()).resolves.toBeUndefined();
  });

  it("waits for the api to reach the initialized state", async () => {
    let resolved = false;
    const pending = waitForApiInitialization().then(() => {
      resolved = true;
    });

    mocks.apiState.value = "authenticated";
    await nextTick();
    expect(resolved).toBe(false);

    mocks.apiState.value = "initialized";
    await pending;
    expect(resolved).toBe(true);
  });
});

describe("getProviderRootDomain", () => {
  const folder = (item_id: string, path: string) =>
    ({
      media_type: MediaType.FOLDER,
      item_id,
      path,
      provider: "spotify",
    }) as unknown as MediaItemType;

  it("returns the provider domain for a browse root entry", () => {
    expect(getProviderRootDomain(folder("root", "spotify--abc://"))).toBe(
      "spotify",
    );
  });

  it("ignores the back entry that shares the provider path", () => {
    expect(getProviderRootDomain(folder("back", "spotify--abc://"))).toBe(
      undefined,
    );
  });

  it("ignores the back entry that leads out of a provider", () => {
    expect(getProviderRootDomain(folder("root", "root"))).toBe(undefined);
  });

  it("ignores folders inside a provider", () => {
    expect(getProviderRootDomain(folder("root", "spotify--abc://Rock"))).toBe(
      undefined,
    );
  });

  it("ignores media items and missing items", () => {
    expect(
      getProviderRootDomain({ media_type: MediaType.TRACK } as MediaItemType),
    ).toBe(undefined);
    expect(getProviderRootDomain(undefined)).toBe(undefined);
  });
});

describe("getPlaylistMigrationProviders", () => {
  const me = user({ user_id: "me" });
  const provider = (
    overrides: Partial<ProviderInstance>,
  ): ProviderInstance => ({
    type: ProviderType.MUSIC,
    domain: "spotify",
    name: "Spotify",
    instance_id: "spotify--1",
    supported_features: [
      ProviderFeature.PLAYLIST_CREATE_TRACKS,
      ProviderFeature.PLAYLIST_TRACKS_EDIT,
    ],
    available: true,
    is_streaming_provider: true,
    supported_artist_types: [],
    owner: null,
    ...overrides,
  });

  beforeEach(() => {
    for (const key of Object.keys(api.providers)) delete api.providers[key];
    api.providers["builtin"] = provider({
      domain: "builtin",
      name: "Music Assistant",
      instance_id: "builtin",
      is_streaming_provider: false,
      supported_features: [
        ProviderFeature.PLAYLIST_CREATE,
        ProviderFeature.PLAYLIST_TRACKS_EDIT,
      ],
    });
    api.providers["spotify--1"] = provider({});
  });

  it("returns an empty list for a dynamic playlist", () => {
    expect(
      getPlaylistMigrationProviders(playlist({ is_dynamic: true }), me),
    ).toEqual([]);
  });

  it("returns an empty list for a playlist that isn't in the library", () => {
    expect(
      getPlaylistMigrationProviders(playlist({ provider: "spotify" }), me),
    ).toEqual([]);
  });

  it("returns an empty list for a playlist that doesn't support tracks", () => {
    expect(
      getPlaylistMigrationProviders(
        playlist({
          supported_mediatypes: [
            MediaType.PODCAST_EPISODE,
            MediaType.AUDIOBOOK,
            MediaType.RADIO,
          ],
        }),
        me,
      ),
    ).toEqual([]);
  });

  it("includes providers for a playlist that supports tracks alongside other media types", () => {
    const result = getPlaylistMigrationProviders(
      playlist({
        supported_mediatypes: [MediaType.TRACK, MediaType.RADIO],
      }),
      me,
    );
    expect(result.map((p) => p.instance_id).sort()).toEqual([
      "builtin",
      "spotify--1",
    ]);
  });

  it("includes the builtin provider and eligible streaming providers, sorted by name", () => {
    api.providers["another--1"] = provider({
      instance_id: "another--1",
      name: "Another Provider",
    });
    const result = getPlaylistMigrationProviders(playlist(), me);
    expect(result.map((p) => p.name)).toEqual([
      "Another Provider",
      "Music Assistant",
      "Spotify",
    ]);
  });

  it("excludes providers that can't create playlists, can't edit tracks, are unavailable, aren't streaming providers, or aren't music providers", () => {
    delete api.providers["spotify--1"];
    api.providers["no-create"] = provider({
      instance_id: "no-create",
      supported_features: [ProviderFeature.PLAYLIST_TRACKS_EDIT],
    });
    api.providers["no-edit"] = provider({
      instance_id: "no-edit",
      supported_features: [ProviderFeature.PLAYLIST_CREATE_TRACKS],
    });
    api.providers["unavailable"] = provider({
      instance_id: "unavailable",
      available: false,
    });
    api.providers["non-streaming"] = provider({
      instance_id: "non-streaming",
      is_streaming_provider: false,
    });
    api.providers["non-music"] = provider({
      instance_id: "non-music",
      type: ProviderType.PLAYER,
    });

    // only the builtin provider from beforeEach remains eligible
    expect(
      getPlaylistMigrationProviders(playlist(), me).map((p) => p.instance_id),
    ).toEqual(["builtin"]);
  });

  it("only offers sources the user may write to", () => {
    api.providers["mine"] = provider({ instance_id: "mine", owner: "me" });
    api.providers["theirs"] = provider({
      instance_id: "theirs",
      owner: "other",
    });

    expect(
      getPlaylistMigrationProviders(playlist(), me)
        .map((p) => p.instance_id)
        .sort(),
    ).toEqual(["builtin", "mine", "spotify--1"]);
  });

  it("doesn't exclude a provider merely because the playlist is already mapped there (allows same-provider copies)", () => {
    const source = playlist({
      provider_mappings: [
        providerMapping({
          provider_domain: "spotify",
          provider_instance: "spotify--1",
        }),
      ],
    });
    expect(
      getPlaylistMigrationProviders(source, me)
        .map((p) => p.instance_id)
        .sort(),
    ).toEqual(["builtin", "spotify--1"]);
  });
});

describe("mappedServices", () => {
  const SPOTIFY = { name: "Spotify", domain: "spotify" };

  const item = (
    ...mappings: Array<{ domain: string; instance: string; url?: string }>
  ) => ({
    provider_mappings: mappings.map(({ domain, instance, url = null }) => ({
      provider_domain: domain,
      provider_instance: instance,
      url,
    })) as ProviderMapping[],
  });

  beforeEach(() => {
    mocks.getProvider.mockReset();
    mocks.getProviderManifest.mockReset();
  });

  it("lists a service once, however many accounts of it are mapped", () => {
    mocks.getProviderManifest.mockReturnValue(SPOTIFY);

    expect(
      mappedServices(
        item(
          { domain: "spotify", instance: "spotify--one" },
          { domain: "spotify", instance: "spotify--two" },
        ),
      ),
    ).toEqual([{ domain: "spotify", name: "Spotify" }]);
  });

  it("names the service, not the account it is configured as", () => {
    mocks.getProviderManifest.mockReturnValue(SPOTIFY);
    mocks.getProvider.mockReturnValue({ name: "Spotify [account]" });

    expect(
      mappedServices(item({ domain: "spotify", instance: "spotify--one" })),
    ).toEqual([{ domain: "spotify", name: "Spotify" }]);
  });

  it("falls back to the instance name when the service has no manifest", () => {
    mocks.getProvider.mockReturnValue({ name: "My files" });

    expect(
      mappedServices(item({ domain: "filesystem_smb", instance: "smb--one" })),
    ).toEqual([{ domain: "filesystem_smb", name: "My files" }]);
  });

  it("links to the first web page any account of the service has", () => {
    mocks.getProviderManifest.mockReturnValue(SPOTIFY);

    expect(
      mappedServices(
        item(
          { domain: "spotify", instance: "spotify--one" },
          { domain: "spotify", instance: "spotify--path", url: "/music/a" },
          { domain: "spotify", instance: "spotify--two", url: "https://a" },
          { domain: "spotify", instance: "spotify--three", url: "https://b" },
        ),
      ),
    ).toEqual([{ domain: "spotify", name: "Spotify", url: "https://a" }]);
  });

  // a local file's link is its path, which a browser cannot open
  it("does not link a path", () => {
    mocks.getProvider.mockReturnValue({ name: "Local files" });

    expect(
      mappedServices(
        item({ domain: "filesystem_local", instance: "fs", url: "ZZ Top" }),
      ),
    ).toEqual([{ domain: "filesystem_local", name: "Local files" }]);
  });

  // the server sends mappings whose provider fields are the string "None";
  // there is no service to name, so the chip row is better off without them
  it("leaves out a mapping nothing can name", () => {
    mocks.getProviderManifest.mockImplementation((domain: string) =>
      domain === "spotify" ? SPOTIFY : undefined,
    );

    expect(
      mappedServices(
        item(
          { domain: "spotify", instance: "spotify--one" },
          { domain: "None", instance: "None" },
        ),
      ),
    ).toEqual([{ domain: "spotify", name: "Spotify" }]);
  });
});

describe("getDeviceName", () => {
  const originalUserAgent = Object.getOwnPropertyDescriptor(
    navigator,
    "userAgent",
  );

  afterEach(() => {
    if (originalUserAgent) {
      Object.defineProperty(navigator, "userAgent", originalUserAgent);
    } else {
      Reflect.deleteProperty(navigator, "userAgent");
    }
    vi.unstubAllGlobals();
  });

  it("names the browser and device this app runs on", () => {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    });
    vi.stubGlobal("matchMedia", () => ({ matches: false }));

    expect(getDeviceName()).toBe("Web (Chrome on Mac)");
  });
});

describe("getCollectionFolder", () => {
  beforeEach(() => {
    api.providers["spotify--1"] = providerInstance({ domain: "spotify" });
  });

  afterEach(() => {
    delete api.providers["spotify--1"];
  });

  it("lists the folders down to a subfolder, by their plain titles", () => {
    const item = collection({
      item_id: "playlist___spotify--1___Rock%2FPop/90%25___best",
    });

    expect(getCollectionFolder(item)).toEqual({
      providerInstance: "spotify--1",
      levels: [
        { title: "Rock/Pop", itemId: "playlist___spotify--1___Rock%2FPop" },
        { title: "90%___best", itemId: item.item_id },
      ],
    });
    expect(getListItemProviderIconDomain(item)).toBe("spotify");
  });

  it.each([
    ["a series", collection({ item_id: "audiobook___100% Wolf/Fox" })],
    [
      "a series with the separator in its title",
      collection({ item_id: "audiobook___100% Wolf___Fox" }),
    ],
    ["a playlist", playlist({ item_id: "playlist___spotify--1___Rock" })],
  ])("is not set for %s", (_, item) => {
    expect(getCollectionFolder(item)).toBeUndefined();
  });
});
