import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockSetupSubmitSearch } = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return {
    mockSetupSubmitSearch: vi.fn((_options: unknown) => ({
      submit: vi.fn(async () => {}),
      isSubmitted: ref(false),
    })),
  };
});

vi.mock("@/composables/smart-playlist/useSmartPlaylistSearchHelpers", () => ({
  setupSubmitSearch: mockSetupSubmitSearch,
}));

vi.mock("@/helpers/utils", () => ({
  buildItemUri: vi.fn(
    (
      mediaType: string,
      mapping: { provider_domain?: string; item_id?: string } | null,
      fallbackItemId: string,
    ) => {
      const domain = mapping?.provider_domain ?? "library";
      const itemId = mapping?.item_id ?? fallbackItemId;
      return `${domain}://${mediaType}/${itemId}`;
    },
  ),
}));

vi.mock("@/plugins/api", () => ({
  default: {
    providers: {
      spotify_instance: {
        instance_id: "spotify_instance",
        supported_features: ["similar_tracks"],
      },
      tidal_instance: {
        instance_id: "tidal_instance",
        supported_features: ["similar_artists"],
      },
      other_instance: {
        instance_id: "other_instance",
        supported_features: [],
      },
    },
    search: vi.fn<MusicAssistantApi["search"]>(),
  },
}));

import api from "@/plugins/api";
import type { MusicAssistantApi } from "@/plugins/api";
import { useSmartPlaylistSeedItems } from "@/composables/smart-playlist/useSmartPlaylistSeedItems";
import { album } from "../../fixtures/album";
import { artist } from "../../fixtures/artist";
import { providerMapping } from "../../fixtures/providerMapping";
import { track } from "../../fixtures/track";

interface SearchFnArg {
  searchFn: (q: string) => Promise<unknown[]>;
}

describe("useSmartPlaylistSeedItems", () => {
  beforeEach(() => {
    mockSetupSubmitSearch.mockClear();
  });

  it("reports SIMILAR_TRACKS provider availability and wires four searches", () => {
    const seed = useSmartPlaylistSeedItems();

    expect(seed.hasSimilarTracksProvider.value).toBe(true);
    expect(mockSetupSubmitSearch).toHaveBeenCalledTimes(4);
  });

  it("submitSearch submits only the active kind's search", () => {
    const seed = useSmartPlaylistSeedItems();
    const [trackSearch, artistSearch, albumSearch, playlistSearch] =
      mockSetupSubmitSearch.mock.results.map((r) => r.value);

    seed.activeKind.value = "album";
    const done = seed.submitSearch();

    expect(albumSearch.submit).toHaveBeenCalledTimes(1);
    expect(done).toBe(albumSearch.submit.mock.results[0].value);
    expect(trackSearch.submit).not.toHaveBeenCalled();
    expect(artistSearch.submit).not.toHaveBeenCalled();
    expect(playlistSearch.submit).not.toHaveBeenCalled();
  });

  it("isSearchSubmitted follows the active kind's search", () => {
    const seed = useSmartPlaylistSeedItems();
    const albumSearch = mockSetupSubmitSearch.mock.results[2].value;

    seed.activeKind.value = "album";
    expect(seed.isSearchSubmitted.value).toBe(false);

    albumSearch.isSubmitted.value = true;
    expect(seed.isSearchSubmitted.value).toBe(true);

    seed.activeKind.value = "track";
    expect(seed.isSearchSubmitted.value).toBe(false);

    seed.activeKind.value = "album";
    expect(seed.isSearchSubmitted.value).toBe(true);
  });

  it("addSeedFromSearch picks a SIMILAR_TRACKS-capable mapping URI and clears search state", () => {
    const seed = useSmartPlaylistSeedItems();

    seed.trackSearch.value = "query";
    seed.trackResults.value = [track()];

    const added = seed.addSeedFromSearch(
      track({
        provider_mappings: [
          providerMapping({
            item_id: "lib-1",
            provider_instance: "library",
            provider_domain: "library",
          }),
          providerMapping({
            item_id: "sp-track-1",
            provider_instance: "spotify_instance",
            provider_domain: "spotify",
          }),
        ],
        artists: [artist({ name: "Artist" })],
        name: "Song",
      }),
      "track",
    );

    expect(added).toBe(true);
    expect(seed.seeds.value).toEqual([
      {
        uri: "spotify://track/sp-track-1",
        kind: "track",
        name: "Song",
        subtitle: "Artist",
      },
    ]);
    expect(seed.trackSearch.value).toBe("");
    expect(seed.trackResults.value).toEqual([]);
  });

  it("addSeedFromSearch falls back to library:// when no SIMILAR_TRACKS mapping exists", () => {
    const seed = useSmartPlaylistSeedItems();

    const added = seed.addSeedFromSearch(
      album({
        item_id: "62",
        uri: "library://album/62",
        provider_mappings: [
          providerMapping({
            item_id: "tidal-album",
            provider_instance: "tidal_instance",
            provider_domain: "tidal",
          }),
        ],
        artists: [artist({ name: "RAM" })],
        name: "One Last Call",
      }),
      "album",
    );

    expect(added).toBe(true);
    expect(seed.seeds.value[0]).toMatchObject({
      uri: "library://album/62",
      kind: "album",
      name: "One Last Call",
      subtitle: "RAM",
    });
  });

  it("rejects duplicate seed URIs and enforces the 10-seed cap", () => {
    const seed = useSmartPlaylistSeedItems();

    for (let i = 0; i < 10; i++) {
      expect(
        seed.addSeed({
          uri: `library://track/${i}`,
          kind: "track",
          name: `t${i}`,
        }),
      ).toBe(true);
    }
    expect(seed.isFull.value).toBe(true);
    expect(
      seed.addSeed({ uri: "library://track/extra", kind: "track", name: "x" }),
    ).toBe(false);
    expect(
      seed.addSeed({ uri: "library://track/0", kind: "track", name: "dup" }),
    ).toBe(false);
    expect(seed.seeds.value).toHaveLength(10);
  });

  it("removeSeed removes the matching URI", () => {
    const seed = useSmartPlaylistSeedItems();
    seed.addSeed({ uri: "library://track/1", kind: "track", name: "a" });
    seed.addSeed({ uri: "library://artist/2", kind: "artist", name: "b" });
    seed.removeSeed("library://track/1");
    expect(seed.seeds.value).toEqual([
      { uri: "library://artist/2", kind: "artist", name: "b" },
    ]);
  });

  it("loadSeedsFromUris hydrates seeds with names lookup", () => {
    const seed = useSmartPlaylistSeedItems();
    seed.loadSeedsFromUris(
      [
        { uri: "library://track/1", kind: "track" },
        { uri: "library://artist/2", kind: "artist" },
      ],
      { "library://track/1": "Song" },
    );
    expect(seed.seeds.value).toEqual([
      { uri: "library://track/1", kind: "track", name: "Song" },
      { uri: "library://artist/2", kind: "artist", name: "library://artist/2" },
    ]);
  });

  describe("track search filter", () => {
    const originalProviders = (api as unknown as { providers: unknown })
      .providers;

    beforeEach(() => {
      vi.mocked(api.search).mockClear();
      (api as unknown as { providers: unknown }).providers = originalProviders;
    });

    it("returns library/streaming results when a provider supplies SIMILAR_TRACKS", async () => {
      useSmartPlaylistSeedItems();
      const trackSearchFn = (
        mockSetupSubmitSearch.mock.calls[0][0] as SearchFnArg
      ).searchFn;

      vi.mocked(api.search).mockResolvedValueOnce({
        tracks: [
          track({
            item_id: "lib-1",
            name: "Library Track",
            provider_mappings: [
              providerMapping({
                provider_instance: "library",
                provider_domain: "library",
              }),
              providerMapping({
                provider_instance: "filesystem_local",
                provider_domain: "filesystem_local",
              }),
            ],
          }),
        ],
        artists: [],
        albums: [],
        playlists: [],
        radio: [],
        audiobooks: [],
        podcasts: [],
        genres: [],
        collections: [],
      });

      const results = await trackSearchFn("anything");

      expect(results).toHaveLength(1);
      expect(api.search).toHaveBeenCalledWith("anything", ["track"], 20);
    });

    it("returns [] without searching when no provider supplies SIMILAR_TRACKS", async () => {
      (api as unknown as { providers: Record<string, unknown> }).providers = {
        only_unrelated: {
          instance_id: "only_unrelated",
          supported_features: [],
        },
      };
      useSmartPlaylistSeedItems();
      const trackSearchFn = (
        mockSetupSubmitSearch.mock.calls.at(-1)![0] as SearchFnArg
      ).searchFn;

      const results = await trackSearchFn("anything");

      expect(results).toEqual([]);
      expect(api.search).not.toHaveBeenCalled();
    });
  });
});
