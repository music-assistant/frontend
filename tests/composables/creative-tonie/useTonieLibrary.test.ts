import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref, type EffectScope } from "vue";

const { api } = vi.hoisted(() => ({
  api: {
    providers: {
      local: { domain: "filesystem_local", instance_id: "local" },
      builtin: { domain: "builtin", instance_id: "builtin" },
    } as Record<string, { domain: string; instance_id: string }>,
    getLibraryAlbums: vi.fn(),
    getLibraryArtists: vi.fn(),
    getLibraryTracks: vi.fn(),
    getLibraryPlaylists: vi.fn(),
    getArtistAlbums: vi.fn(),
    getAlbumTracks: vi.fn(),
    getPlaylistTracks: vi.fn(),
  },
}));

vi.mock("@/plugins/api", () => ({ default: api }));

import { useTonieLibrary } from "@/composables/creative-tonie/useTonieLibrary";

const PAGE_SIZE = 100;

function albums(from: number, count: number) {
  return Array.from({ length: count }, (_, i) => ({
    item_id: String(from + i),
    media_type: "album",
  }));
}

function item(itemId: string, mediaType: string, ...instances: string[]) {
  return {
    item_id: itemId,
    provider: "library",
    media_type: mediaType,
    provider_mappings: instances.map((instance) => ({
      provider_instance: instance,
      available: true,
    })),
  };
}

describe("useTonieLibrary", () => {
  let scope: EffectScope;

  // the instances of the own files, as the server tells
  const sources = ref(["local"]);

  beforeEach(() => {
    vi.clearAllMocks();
    sources.value = ["local"];
    scope = effectScope();
  });

  afterEach(() => scope.stop());

  it("asks only the user's own file sources for albums", async () => {
    api.getLibraryAlbums.mockResolvedValue(albums(0, 3));
    const library = scope.run(() => useTonieLibrary(sources))!;

    await vi.waitFor(() => expect(library.items.value).toHaveLength(3));
    expect(api.getLibraryAlbums.mock.calls[0][7]).toEqual(["local"]);
    expect(library.hasMore.value).toBe(false);
  });

  it("loads the next page once, however often more is asked for", async () => {
    api.getLibraryAlbums.mockResolvedValueOnce(albums(0, PAGE_SIZE));
    const library = scope.run(() => useTonieLibrary(sources))!;
    await vi.waitFor(() => expect(library.hasMore.value).toBe(true));
    api.getLibraryAlbums.mockResolvedValueOnce(albums(PAGE_SIZE, 10));

    await Promise.all([library.loadMore(), library.loadMore()]);

    expect(api.getLibraryAlbums).toHaveBeenCalledTimes(2);
    expect(library.items.value).toHaveLength(PAGE_SIZE + 10);
    expect(library.hasMore.value).toBe(false);
    expect(library.loadingMore.value).toBe(false);
  });

  it("asks the own file sources and Music Assistant for playlists", async () => {
    api.getLibraryPlaylists.mockResolvedValue([]);
    const library = scope.run(() => useTonieLibrary(sources))!;
    library.kind.value = "playlist";

    await vi.waitFor(() => expect(api.getLibraryPlaylists).toHaveBeenCalled());
    expect(api.getLibraryPlaylists.mock.calls[0][6]).toEqual([
      "local",
      "builtin",
    ]);
  });

  it.each([
    ["artist", "album", "getArtistAlbums"],
    ["album", "track", "getAlbumTracks"],
    ["playlist", "track", "getPlaylistTracks"],
  ] as const)(
    "shows only the own items inside the %s",
    async (parentType, childType, fetcher) => {
      api.getLibraryAlbums.mockResolvedValue([]);
      api[fetcher].mockResolvedValue([
        item("own", childType, "local"),
        item("both", childType, "spotify", "local"),
        item("streamed", childType, "spotify"),
      ]);
      const library = scope.run(() => useTonieLibrary(sources))!;
      await vi.waitFor(() => expect(library.loading.value).toBe(false));

      library.open(item("parent", parentType, "local") as never);

      await vi.waitFor(() => expect(api[fetcher]).toHaveBeenCalled());
      await vi.waitFor(() =>
        expect(library.items.value.map((i) => i.item_id)).toEqual([
          "own",
          "both",
        ]),
      );
    },
  );

  it("leaves out an own item a missing file made unavailable", async () => {
    api.getLibraryAlbums.mockResolvedValue([]);
    const gone = item("gone", "track", "local");
    gone.provider_mappings[0].available = false;
    api.getAlbumTracks.mockResolvedValue([item("own", "track", "local"), gone]);
    const library = scope.run(() => useTonieLibrary(sources))!;

    library.open(item("parent", "album", "local") as never);

    await vi.waitFor(() =>
      expect(library.items.value.map((i) => i.item_id)).toEqual(["own"]),
    );
  });

  it("stays inside an album when the same sources come again", async () => {
    api.getLibraryAlbums.mockResolvedValue([]);
    api.getAlbumTracks.mockResolvedValue([item("own", "track", "local")]);
    const library = scope.run(() => useTonieLibrary(sources))!;
    library.open(item("parent", "album", "local") as never);
    await vi.waitFor(() => expect(library.items.value).toHaveLength(1));

    sources.value = ["local"];
    await Promise.resolve();
    expect(library.parent.value?.item_id).toBe("parent");

    sources.value = ["local", "nas"];
    await vi.waitFor(() => expect(library.parent.value).toBeNull());
  });
});
