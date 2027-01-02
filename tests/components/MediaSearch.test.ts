import MediaSearch from "@/components/MediaSearch.vue";
import {
  MediaType,
  type Album,
  type Artist,
  type Genre,
  type ItemMapping,
  type Playlist,
  type SearchResults,
  type Track,
} from "@/plugins/api/interfaces";
import type { MusicAssistantApi } from "@/plugins/api";
import { enableAutoUnmount, mount, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { track } from "../fixtures/track";
import { playlist } from "../fixtures/playlist";
import { genre } from "../fixtures/genre";
import { album } from "../fixtures/album";
import { artist } from "../fixtures/artist";
import { audiobook } from "../fixtures/audiobook";

const { mockSearch, mockGetLibraryGenres, storeMock } = vi.hoisted(() => ({
  mockSearch: vi.fn<MusicAssistantApi["search"]>(),
  mockGetLibraryGenres: vi.fn<MusicAssistantApi["getLibraryGenres"]>(),
  storeMock: { isTouchscreen: false },
}));

vi.mock("@/plugins/api", () => ({
  api: {
    providers: {},
    providerManifests: {},
    search: mockSearch,
    getLibraryGenres: mockGetLibraryGenres,
  },
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

// helpers/utils transitively imports router/auth, which need a real browser
// environment; MediaSearch only needs getArtistsString from it
vi.mock("@/helpers/utils", () => ({
  getArtistsString: (artists?: Array<{ name: string }>) =>
    artists?.map((artist) => artist.name).join(" / ") || "",
}));

vi.mock("@/components/MediaItemThumb.vue", () => ({
  default: {
    name: "MediaItemThumb",
    template: "<div />",
  },
}));

vi.mock("@/components/ProviderIcon.vue", () => ({
  default: {
    name: "ProviderIcon",
    props: ["domain", "size"],
    template:
      '<i data-testid="provider-icon" :data-domain="domain" :data-size="size" />',
  },
}));

const MUSIC_QUIZ_SOURCE_MEDIA_TYPES = [
  MediaType.TRACK,
  MediaType.PLAYLIST,
  MediaType.GENRE,
  MediaType.ALBUM,
  MediaType.ARTIST,
];

async function flushPromises() {
  await Promise.resolve();
  await nextTick();
}

function mountSearch(
  props: Partial<InstanceType<typeof MediaSearch>["$props"]>,
) {
  return mount(MediaSearch, { props, attachTo: document.body });
}

// types the term and presses Enter, the way a user submits a search
async function submitQuery(wrapper: VueWrapper, term: string) {
  const input = wrapper.find("input");
  await input.setValue(term);
  await input.trigger("keydown.enter");
  await flushPromises();
}

function searchButton(wrapper: VueWrapper) {
  return wrapper.findAll("button").find((button) => button.text() === "search");
}

// the results float in a popover portalled out of the wrapper, so they are only
// reachable through the document
function resultRows() {
  return Array.from(
    document.querySelectorAll<HTMLElement>(".media-search-result"),
  );
}

function resultsPanel() {
  return document.querySelector<HTMLElement>(".media-search-results");
}

/**
 * Pins the search box `bottom` pixels from the top of a `viewport`-tall window,
 * so a case can say how much room the panel has underneath it.
 */
function placeSearchBox(bottom: number, viewport: number) {
  vi.stubGlobal("innerHeight", viewport);
  const original = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      if (!this.matches('[data-slot="popover-anchor"]'))
        return original.call(this);
      return {
        top: bottom - 36,
        bottom,
        left: 0,
        right: 320,
        width: 320,
        height: 36,
        x: 0,
        y: bottom - 36,
        toJSON: () => ({}),
      } as DOMRect;
    },
  );
}

// api.search always returns every result list, so fill the ones a case does not
// exercise rather than letting a partial mock stand in for a server response
const searchResults = (lists: Partial<SearchResults> = {}): SearchResults => ({
  artists: [],
  albums: [],
  tracks: [],
  playlists: [],
  radio: [],
  podcasts: [],
  audiobooks: [],
  genres: [],
  ...lists,
});

// an open results popover keeps document-level listeners and portalled nodes,
// so tear it down even when an assertion fails
enableAutoUnmount(afterEach);

describe("MediaSearch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
    mockSearch.mockReset();
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    storeMock.isTouchscreen = false;
  });

  it("searches only the default-selected media types", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        tracks: [],
        playlists: [],
        albums: [],
        artists: [],
      }),
    );
    const wrapper = mountSearch({
      allowedMediaTypes: MUSIC_QUIZ_SOURCE_MEDIA_TYPES,
      defaultSelectedMediaTypes: [MediaType.PLAYLIST, MediaType.GENRE],
    });

    await submitQuery(wrapper, "test");

    expect(mockSearch).toHaveBeenCalledWith(
      "test",
      [MediaType.PLAYLIST, MediaType.GENRE],
      8,
      ["library"],
    );
    vi.useRealTimers();
  });

  it("renders a result for each allowed media type", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        tracks: [trackFixture({ uri: "track:1", name: "Some track" })],
        playlists: [
          playlistFixture({ uri: "playlist:1", name: "Some playlist" }),
        ],
        albums: [albumFixture({ uri: "album:1", name: "Some album" })],
        artists: [artistFixture({ uri: "artist:1", name: "Some artist" })],
        genres: [genreFixture({ uri: "genre:1", name: "Some genre" })],
      }),
    );
    const wrapper = mountSearch({
      allowedMediaTypes: MUSIC_QUIZ_SOURCE_MEDIA_TYPES,
      defaultSelectedMediaTypes: MUSIC_QUIZ_SOURCE_MEDIA_TYPES,
    });

    await submitQuery(wrapper, "test");

    expect(
      resultRows().map((result) => result.querySelector("strong")?.textContent),
    ).toEqual([
      "Some track",
      "Some playlist",
      "Some genre",
      "Some album",
      "Some artist",
    ]);
    vi.useRealTimers();
  });

  it("emits select with the chosen item", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        tracks: [],
        playlists: [
          playlistFixture({ uri: "playlist:1", name: "Some playlist" }),
        ],
      }),
    );
    const wrapper = mountSearch({
      allowedMediaTypes: MUSIC_QUIZ_SOURCE_MEDIA_TYPES,
      defaultSelectedMediaTypes: [MediaType.PLAYLIST],
    });

    await submitQuery(wrapper, "test");
    resultRows()[0]!.click();
    await flushPromises();

    expect(wrapper.emitted("select")?.[0]?.[0]).toMatchObject({
      uri: "playlist:1",
      name: "Some playlist",
    });
    vi.useRealTimers();
  });

  it("hides excluded uris from the results", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        tracks: [],
        playlists: [
          playlistFixture({ uri: "playlist:1", name: "Some playlist" }),
        ],
      }),
    );
    const wrapper = mountSearch({
      allowedMediaTypes: MUSIC_QUIZ_SOURCE_MEDIA_TYPES,
      defaultSelectedMediaTypes: [MediaType.PLAYLIST],
      excludeUris: ["playlist:1"],
    });

    await submitQuery(wrapper, "test");

    expect(resultRows()).toHaveLength(0);
    vi.useRealTimers();
  });

  it("collapses the same item from multiple providers", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        tracks: [
          trackFixture({
            uri: "library://track/1",
            name: "Song",
            artists: [artistRef("Band")],
          }),
          trackFixture({
            uri: "spotify://track/9",
            name: "Song",
            artists: [artistRef("Band")],
          }),
        ],
        playlists: [
          playlistFixture({
            uri: "library://playlist/1",
            name: "Party",
          }),
          playlistFixture({
            uri: "spotify://playlist/9",
            name: "Party",
          }),
        ],
      }),
    );
    const wrapper = mountSearch({
      allowedMediaTypes: [MediaType.TRACK, MediaType.PLAYLIST],
    });

    await submitQuery(wrapper, "test");

    const rows = resultRows();
    // the duplicate track collapses, same-named playlists never do
    expect(
      rows.filter((row) => row.textContent?.includes("Song")),
    ).toHaveLength(1);
    expect(
      rows.filter((row) => row.textContent?.includes("Party")),
    ).toHaveLength(2);
    vi.useRealTimers();
  });

  it("keeps equally named artists apart", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        artists: [
          artistFixture({ uri: "spotify://artist/1", name: "Genesis" }),
          artistFixture({ uri: "spotify://artist/2", name: "Genesis" }),
        ],
      }),
    );
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.ARTIST] });

    await submitQuery(wrapper, "genesis");

    expect(
      resultRows().filter((row) => row.textContent?.includes("Genesis")),
    ).toHaveLength(2);
    vi.useRealTimers();
  });

  it("displays provider icons for track and artist search results", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        tracks: [
          trackFixture({
            uri: "spotify://track/1",
            name: "Song A",
            artists: [artistRef("Band")],
          }),
          trackFixture({
            uri: "library://track/2",
            name: "Song B",
            artists: [artistRef("Band")],
          }),
        ],
        artists: [
          artistFixture({ uri: "spotify://artist/1", name: "Artist X" }),
          artistFixture({ uri: "library://artist/2", name: "Artist Y" }),
        ],
      }),
    );
    const wrapper = mountSearch({
      allowedMediaTypes: [MediaType.TRACK, MediaType.ARTIST],
    });

    await submitQuery(wrapper, "test");

    const rows = resultRows();
    expect(rows).toHaveLength(4);

    const icons = rows.map((row) =>
      row.querySelector('[data-testid="provider-icon"]'),
    );
    expect(icons.every((icon) => icon !== null)).toBe(true);

    expect(icons.map((icon) => icon?.getAttribute("data-domain"))).toEqual([
      "spotify",
      "library",
      "spotify",
      "library",
    ]);
    expect(icons.map((icon) => icon?.getAttribute("data-size"))).toEqual([
      "18",
      "18",
      "18",
      "18",
    ]);

    vi.useRealTimers();
  });

  it("reopens a dismissed panel when the field is focused again", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        playlists: [playlistFixture({ uri: "playlist:1", name: "Some list" })],
      }),
    );
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });
    const input = wrapper.find("input");

    await submitQuery(wrapper, "test");
    expect(resultsPanel()).not.toBeNull();

    // Escape hides the panel without clearing the query, so nothing about the
    // query can bring it back
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await flushPromises();
    expect(resultsPanel()).toBeNull();

    await input.trigger("focus");
    await flushPromises();

    expect(resultsPanel()).not.toBeNull();
    vi.useRealTimers();
  });

  it("hides the results when focus moves on past the search", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        playlists: [playlistFixture({ uri: "playlist:1", name: "Some list" })],
      }),
    );
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });
    const next = document.createElement("button");
    document.body.append(next);

    await submitQuery(wrapper, "test");
    expect(resultsPanel()).not.toBeNull();

    // focus within the search field keeps the results open
    wrapper.get("input").element.focus();
    for (let tick = 0; tick < 3; tick++) await flushPromises();
    expect(resultsPanel()).not.toBeNull();

    next.focus();
    // the popover only reports focus outside a couple of ticks later
    for (let tick = 0; tick < 3; tick++) await flushPromises();

    expect(resultsPanel()).toBeNull();
    vi.useRealTimers();
  });

  it("reaches and picks a result with the arrow keys", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        playlists: [
          playlistFixture({ uri: "playlist:1", name: "First list" }),
          playlistFixture({ uri: "playlist:2", name: "Second list" }),
        ],
      }),
    );
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });
    const input = wrapper.get("input");

    await submitQuery(wrapper, "test");
    input.element.focus();
    await input.trigger("keydown", { key: "ArrowDown" });
    expect(document.activeElement).toBe(resultRows()[0]);

    resultRows()[0]!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    expect(document.activeElement).toBe(resultRows()[1]);
    // focus inside the results keeps them open
    for (let tick = 0; tick < 3; tick++) await flushPromises();
    expect(resultsPanel()).not.toBeNull();

    resultRows()[1]!.click();
    await flushPromises();
    expect(wrapper.emitted("select")?.[0]?.[0]).toMatchObject({
      uri: "playlist:2",
    });
    vi.useRealTimers();
  });

  it("goes back to the field with the up arrow on the first result", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        playlists: [playlistFixture({ uri: "playlist:1", name: "Some list" })],
      }),
    );
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });
    const input = wrapper.get("input");

    await submitQuery(wrapper, "test");
    resultRows()[0]!.focus();
    resultRows()[0]!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
    );

    expect(document.activeElement).toBe(input.element);
    vi.useRealTimers();
  });

  it("hides the results while the media type filter is open", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        playlists: [playlistFixture({ uri: "playlist:1", name: "Some list" })],
      }),
    );
    const wrapper = mountSearch({
      allowedMediaTypes: [MediaType.TRACK, MediaType.PLAYLIST],
    });
    const input = wrapper.find("input");
    const filterTrigger = wrapper.find('button[aria-label="media_type"]');

    await submitQuery(wrapper, "test");
    expect(resultsPanel()).not.toBeNull();

    await filterTrigger.trigger("click");
    await flushPromises();
    expect(resultsPanel()).toBeNull();
    expect((input.element as HTMLInputElement).value).toBe("test");

    await filterTrigger.trigger("click");
    await flushPromises();
    expect(resultsPanel()).not.toBeNull();
    expect((input.element as HTMLInputElement).value).toBe("test");
    vi.useRealTimers();
  });

  it.each([
    { room: "too little", boxBottom: 560, viewport: 600, side: "top" },
    { room: "enough", boxBottom: 120, viewport: 900, side: "bottom" },
  ])(
    "opens the results $side of the search box when there is $room room below",
    async ({ boxBottom, viewport, side }) => {
      placeSearchBox(boxBottom, viewport);
      mockSearch.mockResolvedValue(
        searchResults({
          playlists: [
            playlistFixture({ uri: "playlist:1", name: "Some list" }),
          ],
        }),
      );
      const wrapper = mountSearch({
        allowedMediaTypes: [MediaType.PLAYLIST],
      });

      await submitQuery(wrapper, "test");

      expect(resultsPanel()?.getAttribute("data-side")).toBe(side);
      vi.useRealTimers();
    },
  );

  it("keeps audiobooks that only differ by their subtitle", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        audiobooks: [
          audiobook({ item_id: "1", name: "Saga", subtitle: "Part 1" }),
          audiobook({ item_id: "2", name: "Saga", subtitle: "Part 2" }),
        ],
      }),
    );
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.AUDIOBOOK] });

    await submitQuery(wrapper, "saga");

    const names = resultRows().map(
      (row) => row.querySelector("strong")?.textContent,
    );
    expect(names).toEqual(["Saga | Part 1", "Saga | Part 2"]);

    vi.useRealTimers();
  });

  it("collapses duplicates of a track that lists no artists", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        tracks: [
          trackFixture({
            uri: "library://track/1",
            name: "Untitled",
            artists: [],
          }),
          trackFixture({
            uri: "spotify://track/9",
            name: "Untitled",
            artists: [],
          }),
        ],
      }),
    );
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.TRACK] });

    await submitQuery(wrapper, "test");

    expect(
      resultRows().filter((row) => row.textContent?.includes("Untitled")),
    ).toHaveLength(1);

    vi.useRealTimers();
  });

  it("does not search while typing and asks to press Enter", async () => {
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });

    await wrapper.find("input").setValue("test");
    await vi.advanceTimersByTimeAsync(2000);
    await flushPromises();

    expect(mockSearch).not.toHaveBeenCalled();
    expect(resultsPanel()?.textContent).toContain("command_center_press_enter");
    vi.useRealTimers();
  });

  it("searches from the search button once the query is long enough", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        playlists: [playlistFixture({ uri: "playlist:1", name: "Some list" })],
      }),
    );
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });
    const input = wrapper.find("input");

    await input.setValue("t");
    expect(searchButton(wrapper)?.attributes("disabled")).toBeDefined();

    await input.setValue("test");
    await searchButton(wrapper)!.trigger("click");
    await flushPromises();

    expect(mockSearch).toHaveBeenCalledWith("test", [MediaType.PLAYLIST], 8, [
      "library",
    ]);
    expect(resultRows()).toHaveLength(1);
    vi.useRealTimers();
  });

  it("hides the results once the submitted query is edited", async () => {
    mockSearch.mockResolvedValue(
      searchResults({
        playlists: [playlistFixture({ uri: "playlist:1", name: "Some list" })],
      }),
    );
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });

    await submitQuery(wrapper, "test");
    expect(resultRows()).toHaveLength(1);

    await wrapper.find("input").setValue("tests");
    await flushPromises();

    expect(resultRows()).toHaveLength(0);
    expect(resultsPanel()?.textContent).toContain("command_center_press_enter");
    vi.useRealTimers();
  });

  it("ignores a late response once the submitted query is edited", async () => {
    const response = Promise.withResolvers<SearchResults>();
    mockSearch.mockReturnValue(response.promise);
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });

    await submitQuery(wrapper, "test");
    await wrapper.find("input").setValue("tests");
    response.resolve(
      searchResults({
        playlists: [playlistFixture({ uri: "playlist:1", name: "Some list" })],
      }),
    );
    await flushPromises();

    expect(mockSearch).toHaveBeenCalledTimes(1);
    expect(resultRows()).toHaveLength(0);
    expect(resultsPanel()?.textContent).toContain("command_center_press_enter");
    vi.useRealTimers();
  });

  it("keeps the latest result when an older search finishes later", async () => {
    const oldResponse = Promise.withResolvers<SearchResults>();
    const newResponse = Promise.withResolvers<SearchResults>();
    mockSearch.mockImplementation((query: string) =>
      query === "old" ? oldResponse.promise : newResponse.promise,
    );
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });

    await submitQuery(wrapper, "old");
    await submitQuery(wrapper, "new");
    newResponse.resolve(
      searchResults({
        playlists: [
          playlistFixture({ uri: "playlist:new", name: "Newest result" }),
        ],
      }),
    );
    await flushPromises();
    expect(document.body.textContent).toContain("Newest result");

    oldResponse.resolve(
      searchResults({
        playlists: [
          playlistFixture({ uri: "playlist:old", name: "Older result" }),
        ],
      }),
    );
    await flushPromises();

    expect(document.body.textContent).toContain("Newest result");
    expect(document.body.textContent).not.toContain("Older result");
    vi.useRealTimers();
  });

  it("ignores the Enter that commits an IME composition", async () => {
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });
    const input = wrapper.find("input");

    await input.setValue("test");
    await input.trigger("keydown.enter", { isComposing: true });
    await flushPromises();

    expect(mockSearch).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("ignores an IME Enter that only keyCode 229 reveals", async () => {
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });
    const input = wrapper.find("input");

    await input.setValue("test");
    // not "keydown.enter": that modifier forces keyCode 13
    await input.trigger("keydown", { key: "Enter", keyCode: 229 });
    await flushPromises();

    expect(mockSearch).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("does not search a query shorter than the minimum length", async () => {
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });

    await submitQuery(wrapper, "t");

    expect(mockSearch).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("searches again when the same query is submitted again", async () => {
    mockSearch.mockResolvedValue(searchResults());
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });

    await submitQuery(wrapper, "test");
    await submitQuery(wrapper, "test");

    expect(mockSearch).toHaveBeenCalledTimes(2);
    expect(mockSearch).toHaveBeenNthCalledWith(
      2,
      "test",
      [MediaType.PLAYLIST],
      8,
      ["library"],
    );
    vi.useRealTimers();
  });

  it("puts the on-screen keyboard away on submit on a touchscreen", async () => {
    storeMock.isTouchscreen = true;
    mockSearch.mockResolvedValue(searchResults());
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });
    const input = wrapper.find("input");
    input.element.focus();

    await submitQuery(wrapper, "test");

    expect(mockSearch).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(input.element);
    vi.useRealTimers();
  });

  it("keeps the field focused on submit on a non-touch device", async () => {
    mockSearch.mockResolvedValue(searchResults());
    const wrapper = mountSearch({ allowedMediaTypes: [MediaType.PLAYLIST] });
    const input = wrapper.find("input");
    input.element.focus();

    await submitQuery(wrapper, "test");

    expect(mockSearch).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(input.element);
    vi.useRealTimers();
  });
});

// keep the fixture's provider in step with its uri, so the dedupe cases really
// do carry results from two different providers
function providerOf(uri: string): string {
  const [scheme] = uri.split("://");
  return scheme === uri ? "library" : scheme;
}

function artistRef(name: string): ItemMapping {
  return {
    available: true,
    is_playable: true,
    item_id: name,
    media_type: MediaType.ARTIST,
    name,
    provider: "library",
    version: "",
    uri: `library://artist/${name}`,
    external_ids: [],
  };
}

function trackFixture(
  overrides: Omit<Partial<Track>, "item_id" | "provider"> & Pick<Track, "uri">,
): Track {
  return track({
    ...overrides,
    item_id: overrides.uri,
    provider: providerOf(overrides.uri),
  });
}

function playlistFixture(
  overrides: Omit<Partial<Playlist>, "item_id" | "provider"> &
    Pick<Playlist, "uri">,
): Playlist {
  return playlist({
    ...overrides,
    item_id: overrides.uri,
    provider: providerOf(overrides.uri),
  });
}

function albumFixture(
  overrides: Omit<Partial<Album>, "item_id" | "provider"> & Pick<Album, "uri">,
): Album {
  return album({
    ...overrides,
    item_id: overrides.uri,
    provider: providerOf(overrides.uri),
  });
}

function artistFixture(
  overrides: Omit<Partial<Artist>, "item_id" | "provider"> &
    Pick<Artist, "uri">,
): Artist {
  return artist({
    ...overrides,
    item_id: overrides.uri,
    provider: providerOf(overrides.uri),
  });
}

function genreFixture(
  overrides: Omit<Partial<Genre>, "item_id" | "provider"> & Pick<Genre, "uri">,
): Genre {
  return genre({
    ...overrides,
    item_id: overrides.uri,
    provider: providerOf(overrides.uri),
  });
}
