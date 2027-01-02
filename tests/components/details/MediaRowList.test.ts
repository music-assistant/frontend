import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import MediaRowList, {
  type Props,
} from "@/components/details/MediaRowList.vue";
import { useStartingItems } from "@/composables/useStartingItems";
import { MediaType, PlaybackState } from "@/plugins/api/interfaces";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { album } from "../../fixtures/album";
import { artist } from "../../fixtures/artist";
import { withoutFavorite } from "../../fixtures/mediaItem";
import { track } from "../../fixtures/track";

const {
  apiMock,
  mockHandleMediaItemClick,
  mockHandleMenuBtnClick,
  mockHandlePlayBtnClick,
  mockItemIsAvailable,
  mockHasScope,
  storeMock,
} = vi.hoisted(() => ({
  apiMock: {
    providers: {},
    queues: {} as Record<string, unknown>,
    subscribe: () => () => {},
  },
  mockHasScope: vi.fn(() => true),
  mockHandleMediaItemClick: vi.fn(),
  mockHandleMenuBtnClick: vi.fn(),
  mockHandlePlayBtnClick: vi.fn(),
  mockItemIsAvailable: vi.fn<(item: { item_id: string }) => boolean>(
    () => true,
  ),
  storeMock: {
    activePlayer: undefined as
      { playback_state?: PlaybackState; player_id?: string } | undefined,
    curQueueItem: undefined as { media_item: unknown } | undefined,
    currentUser: undefined as
      { preferences: Record<string, unknown> } | undefined,
  },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));

vi.mock("@/plugins/api/helpers", () => ({
  itemIsAvailable: mockItemIsAvailable,
  // what the real helper does, which this module-wide mock would otherwise hide
  isExternalItem: (item: { provider: string }) => item.provider === "external",
}));

vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: mockHandleMediaItemClick,
  handleMenuBtnClick: mockHandleMenuBtnClick,
  handlePlayBtnClick: mockHandlePlayBtnClick,
}));

vi.mock("@/plugins/store", () => ({ store: storeMock }));

vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: mockHasScope },
}));

// the subtitle and labels are translated in the component, so the keys are
// what the assertions read and they stay independent of en.json
vi.mock("@/plugins/i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/plugins/i18n")>()),
  $t: (key: string) => key,
}));

vi.mock("@/components/MediaItemThumb.vue", () => ({
  default: {
    name: "MediaItemThumb",
    props: ["item"],
    template: '<img class="thumb" :alt="item.name" />',
  },
}));

const RouterLinkStub = {
  props: ["to"],
  template: '<a class="router-link"><slot /></a>',
};

const PARENT = track({ item_id: "parent", name: "Parent" });

const TRACKS = [
  track({
    item_id: "1",
    name: "One",
    artists: [artist({ name: "Vera Lund" })],
    duration: 125,
    favorite: null,
  }),
  track({
    item_id: "2",
    name: "Two",
    version: "Live",
    duration: 61,
    favorite: false,
  }),
  track({ item_id: "3", name: "Three", favorite: true }),
];

// the row's own "more options" button is a plain button too, so the dropdown
// trigger is the one that tells apart
const FAVORITE_BUTTONS = "button[aria-haspopup='menu']";

// keeps each row's hold handler, so a test can long-press the row
const holdStub = {
  mounted(el: HTMLElement, binding: { value: (evt: Event) => void }) {
    (el as HTMLElement & { hold?: (evt: Event) => void }).hold = binding.value;
  },
};

function mountList(props: Partial<Props> = {}, slots = {}) {
  return mount(MediaRowList, {
    props: { title: "Appears on", ...props },
    slots,
    global: {
      directives: { hold: holdStub },
      mocks: { $t: (key: string) => key },
      stubs: { RouterLink: RouterLinkStub },
    },
  });
}

describe("MediaRowList", () => {
  beforeEach(() => {
    mockHandleMediaItemClick.mockClear();
    mockHandleMenuBtnClick.mockClear();
    mockHandlePlayBtnClick.mockClear();
    apiMock.queues = {};
    mockItemIsAvailable.mockReset().mockReturnValue(true);
    storeMock.activePlayer = undefined;
    storeMock.curQueueItem = undefined;
    storeMock.currentUser = undefined;
  });

  it("renders a row per item with its name, artists and duration", () => {
    const wrapper = mountList({ items: TRACKS, meta: "3" });

    expect(wrapper.get("h2").text()).toBe("Appears on");
    expect(wrapper.get(".detail-section-title__meta").text()).toBe("3");
    const rows = wrapper.findAll(".media-rows__row[role=button]");
    expect(rows).toHaveLength(3);
    expect(rows[0].get(".media-rows__name").text()).toBe("One");
    expect(rows[0].get(".media-rows__subtitle").text()).toBe("Vera Lund");
    expect(rows[0].get(".media-rows__duration").text()).toBe("02:05");
    // the version follows the name, like the other track lists
    expect(rows[1].get(".media-rows__version").text()).toBe("(Live)");
  });

  it("describes a release by its type and year when it has no artists", () => {
    const wrapper = mountList({
      items: [album({ year: 2025 })],
    });
    expect(wrapper.get(".media-rows__subtitle").text()).toBe(
      "album_type.album · 2025",
    );
  });

  it("shows the explicit badge only on explicit items", () => {
    const wrapper = mountList({
      items: [
        track({ item_id: "clean", name: "Clean" }),
        track({
          item_id: "naughty",
          name: "Naughty",
          metadata: { explicit: true },
        }),
      ],
    });
    const rows = wrapper.findAll(".media-rows__row[role=button]");
    expect(rows[0].find(".explicit-badge").exists()).toBe(false);
    expect(rows[1].find(".explicit-badge").exists()).toBe(true);
  });

  it("shows only the first `limit` rows", () => {
    const wrapper = mountList({ items: TRACKS, limit: 2 });
    expect(wrapper.findAll(".media-rows__row[role=button]")).toHaveLength(2);
  });

  it("shows skeleton rows while the items are still loading", () => {
    const wrapper = mountList({ items: undefined, skeletonCount: 4 });
    expect(wrapper.findAll(".media-rows__row[aria-hidden]")).toHaveLength(4);
    expect(wrapper.findAll(".thumb")).toHaveLength(0);
  });

  it("opens the favorite menu without opening the row", async () => {
    const wrapper = mountList({ items: TRACKS, showFavorite: true });
    const hearts = wrapper.findAll(FAVORITE_BUTTONS);
    expect(hearts).toHaveLength(3);

    await hearts[0].trigger("click", { button: 0, ctrlKey: false });
    await flushPromises();

    expect(hearts[0].attributes("data-state")).toBe("open");
    expect(mockHandleMediaItemClick).not.toHaveBeenCalled();
  });

  // one slot, three looks: a dislike takes the heart's place in the same button
  it.each([
    { row: 0, icon: "lucide-heart", fill: "none", active: undefined },
    { row: 1, icon: "lucide-thumbs-down", fill: "none", active: undefined },
    { row: 2, icon: "lucide-heart", fill: "currentColor", active: "true" },
  ])("shows $icon on row $row", ({ row, icon, fill, active }) => {
    const heart = mountList({ items: TRACKS, showFavorite: true }).findAll(
      FAVORITE_BUTTONS,
    )[row];

    expect(heart.findAll("svg")).toHaveLength(1);
    expect(heart.get("svg").classes()).toContain(icon);
    expect(heart.get("svg").attributes("fill")).toBe(fill);
    expect(heart.attributes("data-active")).toBe(active);
  });

  // a listing leaves the key out of a row the user has no state on
  it("shows the outline heart on a row without the favorite key", () => {
    const heart = mountList({
      items: [withoutFavorite(track({ item_id: "4", name: "Four" }))],
      showFavorite: true,
    }).get(FAVORITE_BUTTONS);

    expect(heart.get("svg").classes()).toContain("lucide-heart");
    expect(heart.get("svg").attributes("fill")).toBe("none");
    expect(heart.attributes("data-active")).toBeUndefined();
  });

  it("has no heart buttons unless asked for", () => {
    const wrapper = mountList({ items: TRACKS });
    expect(wrapper.findAll(FAVORITE_BUTTONS)).toEqual([]);
  });

  it("hides the hearts from a role that cannot change the library", () => {
    mockHasScope.mockReturnValue(false);
    const wrapper = mountList({ items: TRACKS, showFavorite: true });
    expect(wrapper.findAll(FAVORITE_BUTTONS)).toEqual([]);
    mockHasScope.mockReturnValue(true);
  });

  it("opens the menu with the parent item from the menu button", async () => {
    const wrapper = mountList({ items: TRACKS, parentItem: PARENT });
    await wrapper
      .get("button[aria-label='more_options: Two']")
      .trigger("click");
    expect(mockHandleMenuBtnClick).toHaveBeenCalledWith(
      TRACKS[1],
      0,
      0,
      PARENT,
      true,
    );
    expect(mockHandleMediaItemClick).not.toHaveBeenCalled();
  });

  it("opens the item with the parent item when a row is clicked", async () => {
    const wrapper = mountList({ items: TRACKS, parentItem: PARENT });
    await wrapper.findAll(".media-rows__row[role=button]")[0].trigger("click");
    expect(mockHandleMediaItemClick).toHaveBeenCalledWith(
      TRACKS[0],
      0,
      0,
      PARENT,
    );
  });

  it("opens the item from the keyboard with Enter or Space", async () => {
    const wrapper = mountList({ items: TRACKS, parentItem: PARENT });
    const row = wrapper.findAll(".media-rows__row[role=button]")[0];
    await row.trigger("keydown", { key: "Enter" });
    await row.trigger("keydown", { key: " " });
    expect(mockHandleMediaItemClick).toHaveBeenCalledTimes(2);
    expect(mockHandleMediaItemClick).toHaveBeenLastCalledWith(
      TRACKS[0],
      0,
      0,
      PARENT,
    );
  });

  it("opens the menu with the parent item from a right click", async () => {
    const wrapper = mountList({ items: TRACKS, parentItem: PARENT });
    await wrapper
      .findAll(".media-rows__row[role=button]")[1]
      .trigger("contextmenu");
    expect(mockHandleMenuBtnClick).toHaveBeenCalledWith(
      TRACKS[1],
      0,
      0,
      PARENT,
      true,
    );
    expect(mockHandleMediaItemClick).not.toHaveBeenCalled();
  });

  it("links to the full listing only when given one", () => {
    const withLink = mountList({
      items: TRACKS,
      viewAllTo: { name: "tracklisting" },
    });
    expect(withLink.get(".router-link").text()).toBe("view_all");

    const withoutLink = mountList({ items: TRACKS });
    expect(withoutLink.find(".router-link").exists()).toBe(false);
  });

  it("dims the art of an unavailable item", () => {
    mockItemIsAvailable.mockImplementation((item) => item.item_id !== "2");
    const wrapper = mountList({ items: TRACKS });
    const arts = wrapper.findAll(".media-rows__art");
    expect(arts[1].classes()).toContain("media-rows__art--unavailable");
    expect(arts[0].classes()).not.toContain("media-rows__art--unavailable");
  });

  it("marks the track that is playing", () => {
    storeMock.activePlayer = { playback_state: PlaybackState.PLAYING };
    storeMock.curQueueItem = {
      media_item: { item_id: "3", media_type: MediaType.TRACK },
    };
    const wrapper = mountList({ items: TRACKS });
    const rows = wrapper.findAll(".media-rows__row[role=button]");
    expect(rows[2].classes()).toContain("media-rows__row--playing");
    expect(rows[0].classes()).not.toContain("media-rows__row--playing");
  });

  it("plays an item from its play button, without opening it", async () => {
    const wrapper = mountList({ items: TRACKS, parentItem: PARENT });

    // over the art, on a screen that hovers
    await wrapper.get('button[aria-label="play One"]').trigger("click");

    expect(mockHandlePlayBtnClick).toHaveBeenCalledWith(
      TRACKS[0],
      expect.any(Number),
      expect.any(Number),
      PARENT,
    );
    expect(mockHandleMediaItemClick).not.toHaveBeenCalled();
  });

  it("offers no play button for an item it cannot play", () => {
    mockItemIsAvailable.mockImplementation((item) => item.item_id !== "2");
    const wrapper = mountList({
      items: [
        ...TRACKS.slice(0, 2),
        track({ item_id: "4", name: "Four", is_playable: false }),
      ],
    });

    expect(wrapper.find('button[aria-label="play One"]').exists()).toBe(true);
    expect(wrapper.find('button[aria-label="play Two"]').exists()).toBe(false);
    expect(wrapper.find('button[aria-label="play Four"]').exists()).toBe(false);
  });

  it("shows progress on the item that is starting and leaves the others free", async () => {
    const wrapper = mountList({ items: TRACKS.slice(0, 2) });
    const done = useStartingItems().markStarting([TRACKS[0].uri]);
    await nextTick();

    const [one, two] = wrapper.findAll(".media-rows__row");
    expect(one.attributes("aria-busy")).toBe("true");
    expect(one.findComponent(ArtworkSpinner).exists()).toBe(true);
    expect(
      one.get('button[aria-label="play One"]').attributes("aria-disabled"),
    ).toBe("true");
    expect(two.findComponent(ArtworkSpinner).exists()).toBe(false);
    expect(
      two.get('button[aria-label="play Two"]').attributes("aria-disabled"),
    ).toBeUndefined();

    done();
    await nextTick();
    expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(false);
  });

  // nothing hovers there, so the row has a play button of its own
  it("puts the play button in the row on a touch screen", async () => {
    // a tap opens the track here, so it takes the button to play it
    storeMock.currentUser = { preferences: { click_action_track: "browse" } };
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(hover: none)",
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
    try {
      const wrapper = mountList({ items: TRACKS.slice(0, 1) });
      await flushPromises();

      const button = wrapper.get('button[aria-label="play One"]');
      expect(button.element.closest(".media-rows__art")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // the finger lifting after a long press must not also play the item
  it("plays nothing when a long press opened the menu", async () => {
    const wrapper = mountList({ items: TRACKS.slice(0, 1) });
    const row = wrapper.get(".media-rows__row[role=button]");
    await row.trigger("touchstart");
    (row.element as HTMLElement & { hold: (evt: Event) => void }).hold(
      new Event("touchstart"),
    );

    await wrapper.get('button[aria-label="play One"]').trigger("click");

    expect(mockHandleMenuBtnClick).toHaveBeenCalledTimes(1);
    expect(mockHandlePlayBtnClick).not.toHaveBeenCalled();
  });

  it("lets the consumer replace the subtitle and add a tag", () => {
    const wrapper = mountList(
      { items: TRACKS.slice(0, 1) },
      {
        subtitle: ({ item }: { item: { name: string } }) => `from ${item.name}`,
        tag: () => "FLAC 24/96",
      },
    );
    expect(wrapper.get(".media-rows__subtitle").text()).toBe("from One");
    expect(wrapper.get(".media-rows__tag").text()).toBe("FLAC 24/96");
  });
});
