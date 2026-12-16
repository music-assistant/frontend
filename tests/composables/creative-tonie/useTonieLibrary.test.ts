import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, type EffectScope } from "vue";

const { api } = vi.hoisted(() => ({
  api: {
    providers: {
      local: { domain: "filesystem_local", instance_id: "local" },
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

describe("useTonieLibrary", () => {
  let scope: EffectScope;

  beforeEach(() => {
    vi.clearAllMocks();
    scope = effectScope();
  });

  afterEach(() => scope.stop());

  it("asks only the user's own file sources for albums", async () => {
    api.getLibraryAlbums.mockResolvedValue(albums(0, 3));
    const library = scope.run(() => useTonieLibrary())!;

    await vi.waitFor(() => expect(library.items.value).toHaveLength(3));
    expect(api.getLibraryAlbums.mock.calls[0][7]).toEqual(["local"]);
    expect(library.hasMore.value).toBe(false);
  });

  it("loads the next page once, however often more is asked for", async () => {
    api.getLibraryAlbums.mockResolvedValueOnce(albums(0, PAGE_SIZE));
    const library = scope.run(() => useTonieLibrary())!;
    await vi.waitFor(() => expect(library.hasMore.value).toBe(true));
    api.getLibraryAlbums.mockResolvedValueOnce(albums(PAGE_SIZE, 10));

    await Promise.all([library.loadMore(), library.loadMore()]);

    expect(api.getLibraryAlbums).toHaveBeenCalledTimes(2);
    expect(library.items.value).toHaveLength(PAGE_SIZE + 10);
    expect(library.hasMore.value).toBe(false);
    expect(library.loadingMore.value).toBe(false);
  });
});
