/**
 * The row's own looks for an item that is not in the library: the muted
 * treatment (instead of the unavailable one) until a music service is known to
 * have it, its artwork kept, a subtitle that
 * says where a release stands, and a play button only for what the server says
 * can be played. Also the subtitle of a slim album mapping, of a podcast
 * episode and of a live source, and the Dolby Atmos mark.
 */
import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import DolbyAtmosLogo from "@/components/DolbyAtmosLogo.vue";
import ListviewItem from "@/components/ListviewItem.vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import { useResolvingItems } from "@/composables/useResolvingItems";
import { useStartingItems } from "@/composables/useStartingItems";
import {
  handleMediaItemClick,
  handleMenuBtnClick,
  handlePlayBtnClick,
} from "@/helpers/media_item_actions";
import TouchEvents from "@/plugins/touchEvents";
import {
  AlbumType,
  MediaType,
  SpatialFormat,
  type Album,
  type ItemMapping,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { api } from "@/plugins/api";
import { getBreakpointValue } from "@/plugins/breakpoint";
import { store } from "@/plugins/store";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { album } from "../fixtures/album";
import { artist } from "../fixtures/artist";
import { audioFormat } from "../fixtures/audioFormat";
import { audioSource } from "../fixtures/audioSource";
import { audiobook } from "../fixtures/audiobook";
import { collection } from "../fixtures/collection";
import { player } from "../fixtures/player";
import { playlist } from "../fixtures/playlist";
import { podcastEpisode } from "../fixtures/podcastEpisode";
import { providerInstance } from "../fixtures/providerInstance";
import { providerMapping } from "../fixtures/providerMapping";
import { track } from "../fixtures/track";

vi.mock("@/plugins/api", () => {
  const api = { providers: {}, providerManifests: {} };
  return { api, default: api };
});

vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: vi.fn(),
  handleMenuBtnClick: vi.fn(),
  handlePlayBtnClick: vi.fn(),
}));

vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: () => true },
}));

vi.mock("@/plugins/breakpoint", () => ({
  getBreakpointValue: vi.fn(() => false),
}));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

vi.mock("@/components/ListviewItemTitle.vue", () => ({
  default: { name: "ListviewItemTitle", props: ["item"], template: "<span />" },
}));
vi.mock("@/components/FavoriteButton.vue", () => ({
  default: { name: "FavoriteButton", props: ["item"], template: "<button />" },
}));
vi.mock("@/components/MediaItemThumb.vue", () => ({
  default: { name: "MediaItemThumb", props: ["item"], template: "<img />" },
}));

const release = (overrides: Partial<Album> = {}) =>
  album({
    item_id: "musicbrainz_releasegroupid:rg-1",
    provider: "external",
    provider_mappings: [],
    is_playable: false,
    name: "Grace",
    artists: [artist({ name: "Jeff Buckley" })],
    ...overrides,
  });

// a screen that hovers, or a touch screen where nothing does
function onScreen(touch: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: touch && query === "(hover: none)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function mountRow(
  item: MediaItemType,
  isAvailable = true,
  albumTrackView = false,
) {
  return mount(ListviewItem, {
    props: { item, isSelected: false, isAvailable, albumTrackView },
    global: {
      plugins: [TouchEvents],
      mocks: {
        $t: (key: string) => key,
      },
    },
  });
}

afterEach(() => vi.unstubAllGlobals());

it("opens a folder menu at the context-menu position", async () => {
  const folder = {
    item_id: "albums",
    provider: "filesystem",
    name: "Albums",
    version: "",
    uri: "filesystem://folder/albums",
    external_ids: [],
    is_playable: false,
    media_type: MediaType.FOLDER as const,
    path: "filesystem://albums",
    image: null,
  };
  const wrapper = mountRow(folder);
  await wrapper.trigger("contextmenu", { clientX: 90, clientY: 240 });

  expect(handleMenuBtnClick).toHaveBeenCalledExactlyOnceWith(
    folder,
    90,
    240,
    undefined,
    true,
    undefined,
    undefined,
    undefined,
  );
});

it.each([
  {
    where: "the play button",
    touch: false,
    item: track(),
    slot: ".listitem-media-thumb.is-starting .listitem-play-blue",
  },
  {
    where: "the play button of a touch screen",
    touch: true,
    item: album(),
    slot: ".listitem-mobile-play",
  },
  {
    where: "the artwork where a tap plays it",
    touch: true,
    item: track(),
    slot: ".listitem-media-thumb",
  },
])(
  "shows the progress of an item that is starting on $where",
  async ({ touch, item, slot }) => {
    onScreen(touch);
    const wrapper = mountRow(item);
    const done = useStartingItems().markStarting([item.uri]);
    await nextTick();
    expect(wrapper.attributes("aria-busy")).toBe("true");
    expect(wrapper.find(`${slot} .animate-spin`).exists()).toBe(true);
    expect(wrapper.findAll(".animate-spin")).toHaveLength(1);

    done();
    await nextTick();
    expect(wrapper.find(".animate-spin").exists()).toBe(false);
  },
);

it("shows the progress of an item that is opening on its artwork", async () => {
  const item = album();
  const wrapper = mountRow(item);
  const opened = Promise.withResolvers<void>();
  const opening = useResolvingItems().markResolving(item.uri, opened.promise);
  await nextTick();
  expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(true);
  expect(wrapper.find(".listitem-play-blue").exists()).toBe(false);

  opened.resolve();
  await opening;
  await nextTick();
  expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(false);
  expect(wrapper.find(".listitem-play-blue").exists()).toBe(true);
});

it.each([
  { screen: "mouse", touch: false, slot: ".track-number-play.is-starting" },
  { screen: "touch", touch: true, slot: ".track-number" },
])(
  "shows progress in place of the number of an album track ($screen)",
  async ({ touch, slot }) => {
    onScreen(touch);
    const item = track({ track_number: 3 });
    const wrapper = mountRow(item, true, true);
    expect(wrapper.find(".animate-spin").exists()).toBe(false);

    const done = useStartingItems().markStarting([item.uri]);
    await nextTick();
    expect(wrapper.find(`${slot} .animate-spin`).exists()).toBe(true);

    done();
    await nextTick();
    expect(wrapper.find(".animate-spin").exists()).toBe(false);
    expect(wrapper.find(".track-number").text()).toBe("3");
  },
);

it.each([
  { screen: "mouse", touch: false, play: ".listitem-media-thumb" },
  { screen: "touch", touch: true, play: ".listitem-mobile-play" },
])(
  "takes a press on play without playing or opening an item that is starting ($screen)",
  async ({ touch, play }) => {
    onScreen(touch);
    vi.mocked(handlePlayBtnClick).mockClear();
    vi.mocked(handleMediaItemClick).mockClear();
    const item = album();
    const wrapper = mountRow(item);
    await nextTick();
    const done = useStartingItems().markStarting([item.uri]);
    await nextTick();

    await wrapper.get(play).trigger("click");
    expect(handlePlayBtnClick).not.toHaveBeenCalled();
    expect(handleMediaItemClick).not.toHaveBeenCalled();

    done();
    await nextTick();
    await wrapper.get(play).trigger("click");
    expect(handlePlayBtnClick).toHaveBeenCalledOnce();
  },
);

describe("ListviewItem interactions", () => {
  beforeAll(() => {
    (window as unknown as { ontouchstart: null }).ontouchstart = null;
  });
  afterAll(() => {
    delete (window as unknown as { ontouchstart?: null }).ontouchstart;
  });
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });
  afterEach(() => vi.useRealTimers());

  it("opens the menu on long-press without activating the row", async () => {
    const wrapper = mountRow(album());
    const row = wrapper.get('[data-slot="item"]');
    const event = new Event("touchstart", { bubbles: true, cancelable: true });
    const touch = { clientX: 90, clientY: 240, target: row.element };
    Object.assign(event, { touches: [touch], changedTouches: [touch] });
    row.element.dispatchEvent(event);
    vi.advanceTimersByTime(600);
    await row.trigger("click");

    expect(handleMenuBtnClick).toHaveBeenCalledOnce();
    expect(handleMediaItemClick).not.toHaveBeenCalled();
  });

  it("opens the menu button without activating the row", async () => {
    const wrapper = mountRow(album());
    await wrapper.get('button[aria-label^="more_options"]').trigger("click");

    expect(handleMenuBtnClick).toHaveBeenCalledOnce();
    expect(handleMediaItemClick).not.toHaveBeenCalled();
  });

  it("activates the row on a normal click", async () => {
    const wrapper = mountRow(album());
    await wrapper.get('[data-slot="item"]').trigger("click");

    expect(handleMediaItemClick).toHaveBeenCalledOnce();
    expect(handleMenuBtnClick).not.toHaveBeenCalled();
  });

  it("keeps keyboard activation without hiding the row's nested controls", async () => {
    const wrapper = mountRow(album());
    const row = wrapper.get('[data-slot="item"]');
    const menuButton = wrapper.get('button[aria-label^="more_options"]');

    expect(row.attributes("role")).toBeUndefined();
    expect(row.attributes("tabindex")).toBe("0");
    // Let the generated click pass Vue's event-listener timestamp guard.
    vi.advanceTimersByTime(1);
    await row.trigger("keydown", { key: "Enter" });
    expect(handleMediaItemClick).toHaveBeenCalledOnce();

    vi.clearAllMocks();
    await menuButton.trigger("keydown", { key: "Enter" });
    expect(handleMediaItemClick).not.toHaveBeenCalled();
    await menuButton.trigger("click");
    expect(handleMenuBtnClick).toHaveBeenCalledOnce();
    expect(handleMediaItemClick).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});

describe("ListviewItem of the item menu", () => {
  afterEach(() => {
    store.contextMenuItemUri = undefined;
  });

  it("stays marked, also under the pointer, while its item's menu is in use", async () => {
    const item = track();
    const wrapper = mountRow(item);
    expect(wrapper.classes()).toContain("hover:bg-foreground/[0.04]");

    store.contextMenuItemUri = item.uri;
    await nextTick();

    expect(wrapper.classes()).toEqual(
      expect.arrayContaining(["bg-primary/10", "hover:bg-primary/15"]),
    );
    expect(wrapper.classes()).not.toContain("hover:bg-foreground/[0.04]");
  });

  it("leaves the row of another item alone", async () => {
    const wrapper = mountRow(track());

    store.contextMenuItemUri = "library://track/other";
    await nextTick();

    expect(wrapper.classes()).not.toContain("bg-primary/10");
  });
});

describe("ListviewItem for a release that is not in the library", () => {
  it("mutes the row instead of greying it out", () => {
    const wrapper = mountRow(release(), false);
    const row = wrapper.get('[data-slot="item"]');

    expect(row.classes()).toContain("not-in-library");
    expect(row.classes()).not.toContain("unavailable");
  });

  describe("once a music service is known to have it", () => {
    beforeEach(() => {
      api.providers["test_provider--1"] = providerInstance();
    });

    afterEach(() => {
      delete api.providers["test_provider--1"];
    });

    it("shows the row in colour, still as not in the library", () => {
      const wrapper = mountRow(
        release({ provider_mappings: [providerMapping()], year: 1994 }),
      );
      const row = wrapper.get('[data-slot="item"]');

      expect(row.classes()).not.toContain("not-in-library");
      expect(row.classes()).not.toContain("unavailable");
      expect(wrapper.get(".subtitle").text()).toBe("not_in_library • 1994");
    });
  });

  // an unavailable row is handed no item at all, which blanks its artwork
  it("keeps showing its artwork", () => {
    const wrapper = mountRow(release(), false);

    expect(
      wrapper.getComponent({ name: "MediaItemThumb" }).props("item"),
    ).toMatchObject({ item_id: "musicbrainz_releasegroupid:rg-1" });
  });

  // the server says an external album can not be played as it is
  it("offers no play button", () => {
    const wrapper = mountRow(release(), false);

    expect(wrapper.find(".listitem-play-blue").exists()).toBe(false);
    expect(wrapper.find(".is-playable").exists()).toBe(false);
  });

  it("says it is not in the library, with the year", () => {
    const wrapper = mountRow(release({ year: 1994 }));

    expect(wrapper.get(".subtitle").text()).toBe("not_in_library • 1994");
  });

  it("keeps the play button on a release that is on a music service", () => {
    const wrapper = mountRow(album({ item_id: "1" }));

    expect(wrapper.find(".listitem-play-blue").exists()).toBe(true);
  });

  it("describes a release that is on a music service as before", () => {
    const wrapper = mountRow(
      album({
        item_id: "1",
        album_type: AlbumType.SINGLE,
        artists: [artist({ name: "Jeff Buckley" })],
        year: 1994,
      }),
    );

    expect(wrapper.get(".subtitle").text()).toBe(
      "album_type.single • Jeff Buckley • 1994",
    );
  });
});

describe("ListviewItem for a track that is not in the library", () => {
  // a top track known by its recording id, which the server looks up when played
  const topTrack = track({
    item_id: "musicbrainz_recordingid:rec-1",
    provider: "external",
    provider_mappings: [],
    name: "Hallelujah",
  });

  it("is muted like a release and keeps its play button", () => {
    const wrapper = mount(ListviewItem, {
      props: { item: topTrack, isSelected: false, isAvailable: false },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        plugins: [TouchEvents],
      },
    });
    const row = wrapper.get('[data-slot="item"]');

    expect(row.classes()).toContain("not-in-library");
    expect(row.classes()).not.toContain("unavailable");
    expect(wrapper.find(".listitem-play-blue").exists()).toBe(true);
  });
});

// a track's album is a slim mapping, e.g. in an artist's "Appears on" list
describe("ListviewItem for an album mapping", () => {
  it("shows only its year", () => {
    const mapping: ItemMapping = {
      item_id: "2",
      provider: "library",
      name: "CM",
      version: "",
      uri: "library://album/2",
      external_ids: [],
      is_playable: true,
      media_type: MediaType.ALBUM,
      available: true,
      year: 2009,
    };

    // the listing hands mappings over cast to full media items
    const wrapper = mountRow(mapping as unknown as Album);

    expect(wrapper.get(".subtitle").text()).toBe("2009");
  });
});

describe("ListviewItem for a podcast episode", () => {
  it("shows the publisher's season and episode number", () => {
    const wrapper = mountRow(podcastEpisode({ season: 1, episode_number: 53 }));

    const subtitle = wrapper.get(".subtitle");
    expect(subtitle.get("[aria-hidden='true']").text()).toBe(
      "season_episode_number_short",
    );
    expect(subtitle.get(".sr-only").text()).toBe("season_episode_number");
  });

  it("shows nothing for an episode without a number", () => {
    const wrapper = mountRow(podcastEpisode());

    expect(wrapper.get(".subtitle").text()).toBe("");
  });
});

describe("ListviewItem for a live source", () => {
  beforeEach(() => {
    api.players = { linein_wohnen: player({ name: "linein_wohnen" }) };
  });

  afterEach(() => {
    api.players = {};
  });

  it("shows the player it belongs to", () => {
    const wrapper = mountRow(
      audioSource({
        provider: "sendspin--z",
        name: "Line-in",
        owner_player_id: "linein_wohnen",
      }),
    );

    expect(wrapper.get(".subtitle").text()).toBe("linein_wohnen");
  });
});

describe("ListviewItem in Dolby Atmos", () => {
  const withFormat = (spatial_format: SpatialFormat | null) => ({
    provider_mappings: [
      providerMapping({ audio_format: audioFormat({ spatial_format }) }),
    ],
  });
  const showAt = (...reached: string[]) =>
    vi
      .mocked(getBreakpointValue)
      .mockImplementation((breakpoint) =>
        reached.includes(breakpoint as string),
      );

  afterEach(() => showAt());

  it.each([
    ["track", track],
    ["album", album],
  ])("marks a %s, with the full logo on a wide screen", (_type, make) => {
    const item = make(withFormat(SpatialFormat.DOLBY_ATMOS));

    showAt("bp3");
    let logo = mountRow(item).getComponent(DolbyAtmosLogo);
    expect(logo.props("compact")).toBe(true);
    expect(logo.get("img").attributes("alt")).toBe("Dolby Atmos");

    showAt("bp3", "bp7");
    logo = mountRow(item).getComponent(DolbyAtmosLogo);
    expect(logo.props("compact")).toBe(false);
  });

  it("does not mark a stereo item", () => {
    showAt("bp3");
    const wrapper = mountRow(track(withFormat(null)));

    expect(wrapper.findComponent(DolbyAtmosLogo).exists()).toBe(false);
  });

  it("leaves the mark out where the row has no room for it", () => {
    const wrapper = mountRow(track(withFormat(SpatialFormat.DOLBY_ATMOS)));

    expect(wrapper.findComponent(DolbyAtmosLogo).exists()).toBe(false);
  });
});

describe("the provider icon on a phone", () => {
  beforeEach(() => {
    api.providers["spotify--1"] = providerInstance({ domain: "spotify" });
  });
  afterEach(() => {
    delete api.providers["spotify--1"];
  });

  it.each([
    {
      kind: "shown for a playlist folder",
      item: collection({ item_id: "playlist___spotify--1___Work" }),
      domains: ["spotify"],
    },
    { kind: "left out for a playlist", item: playlist(), domains: [] },
  ])("is $kind", async ({ item, domains }) => {
    const wrapper = mountRow(item);
    await wrapper.setProps({ showProvider: true });

    expect(
      wrapper.findAllComponents(ProviderIcon).map((x) => x.props("domain")),
    ).toEqual(domains);
  });
});

describe("the trailing slots of a collection", () => {
  beforeEach(() => {
    vi.mocked(getBreakpointValue).mockImplementation((x) => x === "bp3");
  });
  afterEach(() => {
    vi.mocked(getBreakpointValue).mockImplementation(() => false);
  });

  it.each([
    {
      kind: "a playlist folder with those of a playlist",
      row: collection({ item_id: "playlist___spotify--1___Work" }),
      neighbour: playlist(),
    },
    {
      kind: "a series with those of an audiobook",
      row: collection(),
      neighbour: audiobook(),
    },
  ])("line up $kind", async ({ row, neighbour }) => {
    const [collectionRow, itemRow] = [row, neighbour].map((x) => mountRow(x));
    await collectionRow.setProps({ showFavorite: true });
    await itemRow.setProps({ showFavorite: true });

    for (const slot of [".listitem-played-state", ".favorite-button-wrapper"]) {
      expect(collectionRow.find(slot).exists()).toBe(
        itemRow.find(slot).exists(),
      );
    }
    expect(itemRow.find(".favorite-button-wrapper button").exists()).toBe(true);
    expect(collectionRow.find(".favorite-button-wrapper button").exists()).toBe(
      false,
    );
  });
});
