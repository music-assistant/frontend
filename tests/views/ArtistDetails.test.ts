import type { MusicAssistantApi } from "@/plugins/api";
import {
  AlbumType,
  ArtistType,
  ProviderFeature,
  ListingType,
  SortDirection,
  SortField,
  type Artist,
  type Album,
} from "@/plugins/api/interfaces";
import type { LoadDataParams } from "@/components/ItemsListing.vue";
import ArtistDetails from "@/views/ArtistDetails.vue";
import { flushPromises, mount, VueWrapper } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { album } from "../fixtures/album";
import { artist } from "../fixtures/artist";
import { playlist } from "../fixtures/playlist";
import { track } from "../fixtures/track";
import { providerInstance } from "../fixtures/providerInstance";
import { providerMapping } from "../fixtures/providerMapping";

const {
  providersMock,
  mockLoadArtistPlaylists,
  mockGetArtist,
  mockGetArtistAudiobooks,
  mockSubscribe,
  mockAvailableArtistRowIds,
  mockResolveArtistRows,
  mockArtistRowSources,
  mockLoadArtistReleases,
  mockArtistAlbumsCountBySource,
  mockLoadArtistDiscography,
  mockLoadArtistDiscographyCount,
  mockLoadArtistTracks,
  mockLoadArtistTracksCount,
  mockLoadArtistTopTracks,
  mockLoadSimilarArtists,
  mockLoadArtistAppearsOn,
  mockLoadArtistAppearsOnCount,
} = vi.hoisted(() => ({
  providersMock: {} as Record<string, unknown>,
  mockLoadArtistPlaylists: vi.fn(),
  mockGetArtist: vi.fn<MusicAssistantApi["getArtist"]>(),
  mockGetArtistAudiobooks: vi.fn<MusicAssistantApi["getArtistAudiobooks"]>(),
  mockSubscribe: vi.fn(() => () => {}),
  mockAvailableArtistRowIds: vi.fn(),
  mockResolveArtistRows: vi.fn(),
  mockArtistRowSources: vi.fn(),
  mockLoadArtistReleases: vi.fn(),
  mockArtistAlbumsCountBySource: vi.fn(),
  mockLoadArtistDiscography: vi.fn(),
  mockLoadArtistDiscographyCount: vi.fn(),
  mockLoadArtistTracks: vi.fn(),
  mockLoadArtistTracksCount: vi.fn(),
  mockLoadArtistTopTracks: vi.fn(),
  mockLoadSimilarArtists: vi.fn(),
  mockLoadArtistAppearsOn: vi.fn(),
  mockLoadArtistAppearsOnCount: vi.fn(),
}));

const { route, mockRouterReplace } = vi.hoisted(() => ({
  route: { name: "artist", params: {}, query: {} } as {
    name: string;
    params: Record<string, string>;
    query: Record<string, string>;
  },
  mockRouterReplace: vi.fn(),
}));

vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRoute: () => route,
  useRouter: () => ({ replace: mockRouterReplace }),
}));

vi.mock("@/plugins/api", () => {
  const api = {
    getArtist: mockGetArtist,
    getArtistAudiobooks: mockGetArtistAudiobooks,
    subscribe: mockSubscribe,
    subscribe_multi: mockSubscribe,
    providers: providersMock,
    providerManifests: {},
    getProvider: () => undefined,
  };
  return { api, default: api };
});

// row titles are translated in the view's script, so the keys are what the
// stubs report back and the assertions stay independent of en.json
vi.mock("@/plugins/i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/plugins/i18n")>()),
  $t: (key: string) => key,
}));

vi.mock("@/components/artist/artistRows", () => ({
  availableArtistRowIds: mockAvailableArtistRowIds,
  artistRows: {
    resolve: mockResolveArtistRows,
    definition: (id: string) => ({ id, labelKey: id }),
    effectiveSource: () => "all",
    resolveSource: () => "all",
    sources: mockArtistRowSources,
  },
}));

// the loaders are mocked, the pure helpers (sorting, single/EP and library
// checks) are the real ones so the rows are derived the way they are in the app
vi.mock("@/components/artist/artistData", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/artist/artistData")>()),
  loadArtistPlaylists: mockLoadArtistPlaylists,
  loadArtistReleases: mockLoadArtistReleases,
  artistAlbumsCountBySource: mockArtistAlbumsCountBySource,
  loadArtistDiscography: mockLoadArtistDiscography,
  loadArtistDiscographyCount: mockLoadArtistDiscographyCount,
  loadArtistTracks: mockLoadArtistTracks,
  loadArtistTracksCount: mockLoadArtistTracksCount,
  loadArtistTopTracks: mockLoadArtistTopTracks,
  loadSimilarArtists: mockLoadSimilarArtists,
  loadArtistAppearsOn: mockLoadArtistAppearsOn,
  loadArtistAppearsOnCount: mockLoadArtistAppearsOnCount,
}));

vi.mock("@/components/artist/ArtistHero.vue", () => ({
  default: {
    name: "ArtistHero",
    props: ["item"],
    template: "<div data-hero />",
  },
}));
vi.mock("@/components/details/DetailTextRow.vue", () => ({
  default: { name: "DetailTextRow", template: '<div data-row="bio" />' },
}));
vi.mock("@/components/artist/ArtistTopTracksRow.vue", () => ({
  default: {
    name: "ArtistTopTracksRow",
    template: '<div data-row="top_tracks" />',
  },
}));
// one component backs several rows, so it reports which title it was given
vi.mock("@/components/details/ReleaseShelf.vue", () => ({
  default: {
    name: "ReleaseShelf",
    props: ["title", "items", "itemCount", "viewAllTo", "emptyMessage"],
    template: '<div :data-row="title" />',
  },
}));
vi.mock("@/components/artist/ArtistSimilarShelf.vue", () => ({
  default: {
    name: "ArtistSimilarShelf",
    template: '<div data-row="similar_artists" />',
  },
}));
vi.mock("@/components/ProviderDetails.vue", () => ({
  default: {
    name: "ProviderDetails",
    template: '<div data-row="provider_mappings" />',
  },
}));
vi.mock("@/components/MediaItemImages.vue", () => ({
  default: { name: "MediaItemImages", template: '<div data-row="artwork" />' },
}));
vi.mock("@/composables/useHistoryScrollRestore", () => ({
  useHistoryScrollRestore: () => ({ returning: () => false }),
}));
// the stub renders path/itemtype so tests can read which preference key
// (see userPreferences.ts's getItemsListingPreferences) each row was given
vi.mock("@/components/ItemsListing.vue", () => ({
  default: {
    name: "ItemsListing",
    props: [
      "path",
      "itemtype",
      "loadPagedData",
      "sortListing",
      "showFavoritesOnlyFilter",
      "showFavorite",
    ],
    template:
      '<div class="items-listing-stub" :data-path="path" :data-itemtype="itemtype" />',
  },
}));

const MUSIC_ROWS = [
  "bio",
  "top_tracks",
  "albums",
  "singles_eps",
  "appears_on",
  "discography",
  "similar_artists",
];
const AUDIOBOOK_ROWS = ["bio", "audiobooks", "audiobooks_all"];

// one in-library album and one single that is not, so every music row has
// something to render
const RELEASES: Album[] = [
  album({ item_id: "1", provider: "library" }),
  album({
    item_id: "2",
    provider: "spotify--abc",
    album_type: AlbumType.SINGLE,
  }),
];

async function mountDetails(item: Artist) {
  mockGetArtist.mockResolvedValue(item);
  const wrapper = mount(ArtistDetails, {
    props: { itemId: item.item_id, provider: item.provider },
    global: { mocks: { $t: (key: string) => key } },
  });
  await flushPromises();
  return wrapper;
}

function renderedRows(wrapper: VueWrapper) {
  return wrapper.findAll("[data-row]").map((row) => row.attributes("data-row"));
}

// resolves the persisted-preferences path for the listing row of the given
// itemtype (there is at most one such row per artist in these fixtures)
function pathFor(wrapper: VueWrapper, itemtype: string) {
  return wrapper.find(`[data-itemtype="${itemtype}"]`).attributes("data-path");
}

describe("ArtistDetails", () => {
  beforeEach(() => {
    route.name = "artist";
    mockRouterReplace.mockReset();
    mockGetArtist.mockReset();
    mockGetArtistAudiobooks.mockReset().mockResolvedValue([]);
    mockSubscribe.mockReset().mockReturnValue(() => {});
    mockAvailableArtistRowIds
      .mockReset()
      .mockImplementation((isAudiobookArtist: boolean) =>
        isAudiobookArtist ? AUDIOBOOK_ROWS : MUSIC_ROWS,
      );
    mockResolveArtistRows
      .mockReset()
      .mockImplementation((availableIds: string[]) => ({
        order: availableIds,
        hidden: new Set<string>(),
      }));
    // a library artist mapped to a provider that can supply the row
    mockArtistRowSources.mockReset().mockReturnValue(["library", "all"]);
    for (const key of Object.keys(providersMock)) delete providersMock[key];
    mockLoadArtistPlaylists.mockReset().mockResolvedValue([playlist()]);
    mockLoadArtistReleases.mockReset().mockResolvedValue(RELEASES);
    mockArtistAlbumsCountBySource.mockReset().mockResolvedValue(4);
    mockLoadArtistDiscography.mockReset().mockResolvedValue([album()]);
    mockLoadArtistDiscographyCount.mockReset().mockResolvedValue(1);
    mockLoadArtistTracks.mockReset().mockResolvedValue([track()]);
    mockLoadArtistTracksCount.mockReset().mockResolvedValue(1);
    mockLoadArtistTopTracks.mockReset().mockResolvedValue([track()]);
    mockLoadSimilarArtists.mockReset().mockResolvedValue([artist()]);
    mockLoadArtistAppearsOn
      .mockReset()
      .mockResolvedValue([album({ item_id: "3" })]);
    mockLoadArtistAppearsOnCount.mockReset().mockResolvedValue(1);
  });

  function playlistArtist() {
    const provider = providerInstance({
      instance_id: "soundcloud--abc",
      domain: "soundcloud",
      name: "SoundCloud",
      is_streaming_provider: true,
      supported_features: [ProviderFeature.ARTIST_PLAYLISTS],
    });
    providersMock[provider.instance_id] = provider;
    mockAvailableArtistRowIds.mockReturnValue(["playlists"]);
    return artist({
      provider_mappings: [
        providerMapping({
          item_id: "67208",
          provider_instance: provider.instance_id,
          provider_domain: provider.domain,
        }),
      ],
    });
  }

  it("loads playlists on a mapped artist page and respects row visibility", async () => {
    const item = playlistArtist();
    const wrapper = await mountDetails(item);
    expect(renderedRows(wrapper)).toEqual(["playlists"]);
    expect(mockLoadArtistPlaylists).toHaveBeenCalledTimes(1);
    wrapper.unmount();

    mockLoadArtistPlaylists.mockClear();
    mockResolveArtistRows.mockImplementation((order: string[]) => ({
      order,
      hidden: new Set(["playlists"]),
    }));
    const hidden = await mountDetails(item);
    expect(renderedRows(hidden)).not.toContain("playlists");
    expect(mockLoadArtistPlaylists).not.toHaveBeenCalled();
  });

  it("shows the empty message when another playlist source is available", async () => {
    mockArtistRowSources.mockReturnValue([
      "soundcloud--abc",
      "soundcloud--def",
    ]);
    mockLoadArtistPlaylists.mockResolvedValue([]);

    const wrapper = await mountDetails(playlistArtist());

    const shelf = wrapper.getComponent({ name: "ReleaseShelf" });
    expect(shelf.props("items")).toEqual([]);
    expect(shelf.props("emptyMessage")).toBe("artist_row_empty");
  });

  it("renders the rows in the resolved order", async () => {
    const wrapper = await mountDetails(
      artist({ metadata: { description: "A biography" } }),
    );

    expect(renderedRows(wrapper)).toEqual(MUSIC_ROWS);
  });

  it("skips a hidden row", async () => {
    mockResolveArtistRows.mockImplementation((availableIds: string[]) => ({
      order: availableIds,
      hidden: new Set(["albums"]),
    }));

    const wrapper = await mountDetails(
      artist({ metadata: { description: "A biography" } }),
    );

    expect(renderedRows(wrapper)).not.toContain("albums");
    expect(renderedRows(wrapper)).toContain("singles_eps");
  });

  it("keeps an empty release row visible when a provider can still supply it", async () => {
    // no in-library releases, but the artist is mapped to a provider that can
    mockLoadArtistReleases.mockResolvedValue([]);

    const wrapper = await mountDetails(artist());

    // the row stays so its "See all" reaches the provider's catalog
    expect(renderedRows(wrapper)).toContain("albums");
    expect(renderedRows(wrapper)).toContain("singles_eps");
  });

  it("hides an empty release row with no other source to browse", async () => {
    mockLoadArtistReleases.mockResolvedValue([]);
    // only the library feeds the row, so an empty one has nowhere else to go
    mockArtistRowSources.mockReturnValue(["library"]);

    const wrapper = await mountDetails(artist());

    expect(renderedRows(wrapper)).not.toContain("albums");
    expect(renderedRows(wrapper)).not.toContain("singles_eps");
  });

  it("keeps an empty top-tracks or similar row visible while it can switch source", async () => {
    // the picked source and the library fallback both come up empty, so the
    // row's inline picker is the only way back to a source that has content
    mockLoadArtistTopTracks.mockResolvedValue([]);
    mockLoadArtistTracks.mockResolvedValue([]);
    mockLoadSimilarArtists.mockResolvedValue([]);

    const wrapper = await mountDetails(artist());

    expect(renderedRows(wrapper)).toContain("top_tracks");
    expect(renderedRows(wrapper)).toContain("similar_artists");
  });

  it("hides an empty top-tracks or similar row with only one source", async () => {
    mockLoadArtistTopTracks.mockResolvedValue([]);
    mockLoadArtistTracks.mockResolvedValue([]);
    mockLoadSimilarArtists.mockResolvedValue([]);
    // a single source means no picker, so an empty row has nowhere else to go
    mockArtistRowSources.mockReturnValue(["all"]);

    const wrapper = await mountDetails(artist());

    expect(renderedRows(wrapper)).not.toContain("top_tracks");
    expect(renderedRows(wrapper)).not.toContain("similar_artists");
  });

  it("shows the discography of a library artist", async () => {
    const wrapper = await mountDetails(artist());

    expect(renderedRows(wrapper)).toContain("discography");
  });

  it("leaves the discography out for a provider artist", async () => {
    const wrapper = await mountDetails(artist({ provider: "spotify--abc" }));

    expect(renderedRows(wrapper)).not.toContain("discography");
  });

  it("counts a library artist's tracks as in the library in the rows editor", async () => {
    const wrapper = await mountDetails(artist());

    const editor = wrapper.findComponent({ name: "RowsEditor" });
    expect(editor.props("rowMeta").top_tracks).toBe("n_in_library");
  });

  it("counts a provider artist's tracks as plain tracks in the rows editor", async () => {
    const wrapper = await mountDetails(artist({ provider: "spotify--abc" }));

    const editor = wrapper.findComponent({ name: "RowsEditor" });
    expect(editor.props("rowMeta").top_tracks).toBe("n_tracks");
  });

  it("shows the newest releases on the shelf and keeps the rest for the listing", async () => {
    mockLoadArtistDiscography.mockResolvedValue(
      Array.from({ length: 60 }, (_, index) =>
        album({ item_id: String(index) }),
      ),
    );

    const wrapper = await mountDetails(artist());

    const shelf = wrapper
      .findAllComponents({ name: "ReleaseShelf" })
      .find((component) => component.props("title") === "discography");
    expect(shelf?.props("items")).toHaveLength(50);
    expect(shelf?.props("itemCount")).toBe(1);
  });

  // the listing opens on what the shelf shows, an automatic row's provider included
  it("opens a release shelf's listing on the shelf's source", async () => {
    const wrapper = await mountDetails(artist({ item_id: "7" }));

    const viewAll = (title: string) =>
      wrapper
        .findAllComponents({ name: "ReleaseShelf" })
        .find((component) => component.props("title") === title)
        ?.props("viewAllTo");
    expect(viewAll("albums")).toEqual({
      name: "artistlisting",
      params: { provider: "library", itemId: "7", listing: "albums" },
      query: { source: "all" },
    });
    expect(viewAll("singles_eps")).toMatchObject({
      params: { listing: "singles" },
      query: { source: "all" },
    });
  });

  describe("discography heading", () => {
    // which discography rows render, and whether each shows the heading
    function discographyHeadings(wrapper: VueWrapper) {
      return wrapper
        .findAllComponents({ name: "ArtistDiscographyRow" })
        .map((row) => [row.props("rowId"), row.props("showHeading")]);
    }

    function showRows(rows: string[]) {
      mockAvailableArtistRowIds.mockReturnValue(rows);
    }

    it("shows once above discography rows next to each other", async () => {
      showRows(["albums", "discography", "discography_second", "appears_on"]);

      const wrapper = await mountDetails(artist());

      expect(discographyHeadings(wrapper)).toEqual([
        ["discography", true],
        ["discography_second", false],
      ]);
    });

    it("tightens the gap above a continuing discography row", async () => {
      showRows(["discography", "discography_second", "appears_on"]);

      const wrapper = await mountDetails(artist());

      const [first, second] = wrapper.findAllComponents({
        name: "ArtistDiscographyRow",
      });
      expect(first.classes()).toContain("mb-[16px]");
      expect(second.classes()).not.toContain("mb-[16px]");
    });

    it("shows above each discography row once they are apart", async () => {
      showRows(["discography", "appears_on", "discography_second"]);

      const wrapper = await mountDetails(artist());

      expect(discographyHeadings(wrapper)).toEqual([
        ["discography", true],
        ["discography_second", true],
      ]);
    });

    it("stays above the first row when it comes up empty", async () => {
      showRows(["discography", "discography_second"]);
      mockLoadArtistDiscography.mockImplementation(
        async (_artist: Artist, types: AlbumType[]) =>
          types.includes(AlbumType.LIVE) ? [album()] : [],
      );

      const wrapper = await mountDetails(artist());

      expect(discographyHeadings(wrapper)).toEqual([
        ["discography", true],
        ["discography_second", false],
      ]);
    });
  });

  // its type picker stays, so other release types can still be picked
  it("keeps a discography row that comes up empty, with an empty message", async () => {
    mockLoadArtistDiscography.mockResolvedValue([]);

    const wrapper = await mountDetails(artist());

    const shelf = wrapper
      .findAllComponents({ name: "ReleaseShelf" })
      .find((component) => component.props("title") === "discography");
    expect(shelf?.props("items")).toEqual([]);
    expect(shelf?.props("emptyMessage")).toBe("discography_types_empty");
  });

  it.each([
    [ArtistType.AUTHOR, "artist", "authors"],
    [ArtistType.NARRATOR, "artist", "narrators"],
    [ArtistType.AUTHOR, "audiobookartist", undefined],
    [ArtistType.SINGER, "artist", undefined],
  ])(
    "moves a %s opened on the %s route to the audiobooks section as %s",
    async (artistType, routeName, role) => {
      route.name = routeName;
      route.params = { provider: "deezer", itemId: "author_1" };
      await mountDetails(
        artist({
          item_id: "author_1",
          provider: "deezer",
          artist_type: artistType,
        }),
      );

      expect(mockRouterReplace.mock.calls).toEqual(
        role
          ? [
              [
                {
                  name: "audiobookartist",
                  params: { provider: "deezer", itemId: "author_1", role },
                  query: {},
                },
              ],
            ]
          : [],
      );
    },
  );

  it("uses the same audiobooks listing path for every library author/narrator artist", async () => {
    const wrapperA = await mountDetails(
      artist({
        item_id: "author-a",
        provider: "library",
        artist_type: ArtistType.AUTHOR,
      }),
    );
    const wrapperB = await mountDetails(
      artist({
        item_id: "author-b",
        provider: "library",
        artist_type: ArtistType.AUTHOR,
      }),
    );

    const audiobooksPathA = pathFor(wrapperA, "artistaudiobooks");

    // the path must not embed the artist id, otherwise each artist gets its
    // own view mode/sort/filter preferences instead of sharing one
    expect(audiobooksPathA).not.toContain("author-a");
    expect(audiobooksPathA).toBe(pathFor(wrapperB, "artistaudiobooks"));
  });

  it("loads library audiobooks with server paging and collapse settings", async () => {
    const item = artist({
      item_id: "author-1",
      provider: "library",
      artist_type: ArtistType.AUTHOR,
    });
    const wrapper = await mountDetails(item);
    const listing = wrapper.findComponent({ name: "ItemsListing" });
    const params: LoadDataParams = {
      offset: 40,
      limit: 20,
      sortBy: "name:asc",
      sortField: SortField.NAME,
      sortDirection: SortDirection.ASC,
      search: "story",
      collapseCollections: true,
    };

    await listing.props("loadPagedData")(params);

    expect(listing.props("sortListing")).toBe(ListingType.ARTIST_AUDIOBOOKS);
    // the server cannot filter these to favorites, but they can still be liked
    expect(listing.props("showFavoritesOnlyFilter")).toBe(false);
    expect(listing.props("showFavorite")).toBe(true);
    expect(mockGetArtistAudiobooks).toHaveBeenCalledWith(
      "author-1",
      "library",
      ArtistType.AUTHOR,
      true,
      true,
      "story",
      20,
      40,
      SortField.NAME,
      SortDirection.ASC,
      undefined,
    );
  });

  it("forwards the selected audiobook source as a server filter", async () => {
    const item = artist({
      item_id: "author-1",
      provider: "library",
      artist_type: ArtistType.AUTHOR,
      provider_mappings: [
        providerMapping({
          item_id: "provider-author",
          provider_domain: "qobuz",
          provider_instance: "qobuz_1",
        }),
      ],
    });
    const wrapper = await mountDetails(item);
    await wrapper
      .findComponent({ name: "ItemsListing" })
      .props("loadPagedData")({
      offset: 0,
      limit: 20,
      sortBy: "name:asc",
      search: "",
      provider: ["qobuz_1"],
    });

    expect(mockGetArtistAudiobooks).toHaveBeenCalledWith(
      "provider-author",
      "qobuz_1",
      ArtistType.AUTHOR,
      true,
      undefined,
      "",
      20,
      0,
      undefined,
      undefined,
      "qobuz_1",
    );
  });
});
