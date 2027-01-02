import AlphabetIndexBar from "@/components/AlphabetIndexBar.vue";
import ItemsListing from "@/components/ItemsListing.vue";
import ListingSelectionBar from "@/components/ListingSelectionBar.vue";
import LibrarySortControls from "@/components/LibrarySortControls.vue";
import ListingSortMenu from "@/components/listing-toolbar/ListingSortMenu.vue";
import ListingToolbarControls from "@/components/listing-toolbar/ListingToolbarControls.vue";
import type {
  ListingChoiceFilter,
  ListingFilter,
  ListingMultiFilter,
  ListingToggleFilter,
} from "@/helpers/listing_filters";
import { useCommandCenter } from "@/composables/useCommandCenter";
import { useEscapeBack } from "@/composables/useEscapeBack";
import { scrollElement } from "@/helpers/utils";
import { SEARCH_DELAY_MS } from "@/composables/useListingSearch";
import { clearListingVisits } from "@/composables/useListingVisits";
import {
  defineComponent,
  h,
  nextTick,
  reactive,
  ref,
  type SetupContext,
} from "vue";
import { api, type MusicAssistantApi } from "@/plugins/api";
import {
  ArtistType,
  EventType,
  ListingType,
  MediaType,
  ProviderFeature,
  ProviderType,
  SortDirection,
  SortField,
  type Album,
  type Artist,
  type EventMessage,
  type MediaItemType,
  type PodcastEpisode,
  type ProviderInstance,
  type ProviderManifest,
  type SortOptionInfo,
  type Track,
} from "@/plugins/api/interfaces";
import {
  eventbus,
  type DeleteConfirmationDialogEvent,
} from "@/plugins/eventbus";
import { store as storeModule } from "@/plugins/store";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { album } from "../fixtures/album";
import { artist } from "../fixtures/artist";
import { genre } from "../fixtures/genre";
import { playlist } from "../fixtures/playlist";
import { podcastEpisode } from "../fixtures/podcastEpisode";
import { track } from "../fixtures/track";
import { user } from "../fixtures/user";

// Tracks live subscriptions the way the api does, so one that outlives the
// listing stays listed here.
const events = vi.hoisted(() => {
  const listeners: unknown[] = [];
  const listen = (handler: unknown) => {
    listeners.push(handler);
    return () => {
      const index = listeners.indexOf(handler);
      if (index !== -1) listeners.splice(index, 1);
    };
  };
  return {
    listeners,
    subscribe: (_type: unknown, handler: unknown) => listen(handler),
    subscribeMulti: (_types: unknown, handler: unknown) => listen(handler),
  };
});

const mockGetLibraryGenres = vi.hoisted(() =>
  vi.fn<MusicAssistantApi["getLibraryGenres"]>(),
);
const mockGetSortOptions = vi.hoisted(() => vi.fn());
const mockToastError = vi.hoisted(() => vi.fn());
const mockSubscribeMulti = vi.hoisted(() => vi.fn());
const mockSubscribe = vi.hoisted(() => vi.fn());
const mockMovePlaylistTrack = vi.hoisted(() => vi.fn());

vi.mock("@/plugins/api", () => {
  const api = {
    providers: {},
    providerManifests: {},
    getLibraryGenres: mockGetLibraryGenres,
    getSortOptions: mockGetSortOptions,
    subscribe_multi: mockSubscribeMulti,
    subscribe: mockSubscribe,
    movePlaylistTrack: mockMovePlaylistTrack,
    state: { value: "initialized" },
  };
  return {
    api,
    default: api,
    ConnectionState: { INITIALIZED: "initialized" },
  };
});

vi.mock("@/plugins/store", async () => {
  const { reactive } = await import("vue");
  return {
    store: reactive({
      dialogActive: false,
      showPlayersMenu: false,
      mobileLayout: false,
      activePlayer: undefined,
      activePlayerQueue: undefined,
      curQueueItem: undefined,
      currentUser: undefined,
    }),
  };
});

const mockSetItemsListingPreference = vi.hoisted(() => vi.fn());
const mockSetItemsListingPreferences = vi.hoisted(() => vi.fn());

// reads the saved listing settings off the signed-in user the way the real
// composable does, so a test can seed them and replace them to stand in for a
// save
vi.mock("@/composables/userPreferences", async () => {
  const { computed } = await import("vue");
  const { store } = await import("@/plugins/store");
  return {
    useUserPreferences: () => ({
      getItemsListingPreferences: (path: string, itemtype: string) =>
        computed(
          () =>
            store.currentUser?.preferences?.[
              `itemsListing.${path}.${itemtype}`
            ] ?? {},
        ),
      getPreference: (key: string, defaultValue?: unknown) =>
        computed(() => store.currentUser?.preferences?.[key] ?? defaultValue),
      setItemsListingPreference: mockSetItemsListingPreference,
      setItemsListingPreferences: mockSetItemsListingPreferences,
    }),
  };
});

// helpers/utils transitively imports router/auth, which need a real browser
// environment; the listing only needs these two from it
vi.mock("@/helpers/utils", () => ({
  panelViewItemResponsive: () => 2,
  scrollElement: vi.fn(),
}));

vi.mock("@/helpers/media_item_actions", () => ({
  handleMenuBtnClick: vi.fn(),
}));

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}));

// the search field reaches for the app-wide translator, which would otherwise
// build a real i18n instance off the mocked vue-i18n
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

// how the listing was reached: an entry ahead means it was gone back to
const routerHistoryState = vi.hoisted(() => ({
  forward: null as string | null,
  position: 0,
}));

vi.mock("vue-router", () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({
    push: vi.fn(),
    options: { history: { state: routerHistoryState } },
  }),
}));

vi.mock("vue-sonner", () => ({
  toast: { error: mockToastError, success: vi.fn() },
}));

const stubComponent = vi.hoisted(() => (name: string) => ({
  default: { name, template: "<div />" },
}));

vi.mock("@/components/Toolbar.vue", () => ({
  default: {
    name: "Toolbar",
    props: ["menuItems"],
    // the append slot is where the desktop search field goes, beside the
    // button that opens it
    template:
      '<div class="toolbar-stub"><slot name="title" /><slot name="append" /></div>',
  },
}));
vi.mock("@/components/icons/GenreIcon.vue", () => stubComponent("GenreIcon"));
vi.mock("@/components/skeletons/ListViewSkeleton.vue", () =>
  stubComponent("ListViewSkeleton"),
);
vi.mock("@/components/skeletons/PanelViewSkeleton.vue", () =>
  stubComponent("PanelViewSkeleton"),
);
vi.mock("@/components/ListviewItem.vue", () => stubComponent("ListviewItem"));
vi.mock("@/components/PanelviewItem.vue", () => stubComponent("PanelviewItem"));
vi.mock("@/components/track-table/TrackTableHeader.vue", () =>
  stubComponent("TrackTableHeader"),
);
// a row with its reorder handle, so a test can see which row holds the focus
vi.mock("@/components/track-table/TrackTableRow.vue", () => ({
  default: {
    name: "TrackTableRow",
    props: ["index", "reorderDisabled"],
    template:
      '<div><button :data-reorder-index="index" :aria-disabled="reorderDisabled || undefined" /></div>',
  },
}));
vi.mock("@/composables/useTrackTableColumns", async () => {
  const { ref } = await import("vue");
  return {
    useTrackTableColumns: () => ({
      enabledColumns: ref([]),
      offeredColumns: ref([]),
      visibleColumns: ref([]),
      setEnabledColumns: vi.fn(),
    }),
  };
});

// the real store computes these; on the mock they are plain writable state
const store = storeModule as typeof storeModule & { mobileLayout: boolean };

/** Signs in a user who saved these settings for the artist-albums listing. */
function signInWithSavedSettings(settings: Record<string, unknown>) {
  store.currentUser = user({
    preferences: { "itemsListing.artistalbums.artistalbums": settings },
  });
}

/**
 * Number of handlers the real eventbus currently holds for the listing's
 * selection event, so a handler registered after teardown is visible.
 */
function clearSelectionHandlers() {
  return eventbus.all.get("clearSelection")?.length ?? 0;
}

function mountListingRaw(
  props: Partial<InstanceType<typeof ItemsListing>["$props"]> = {},
  stubs: Record<string, unknown> = {},
  slots: Record<string, string> = {},
) {
  return mount(ItemsListing, {
    attachTo: document.body,
    slots,
    props: {
      itemtype: "tracks",
      path: "librarytracks",
      showGenreFilter: true,
      loadPagedData: vi.fn().mockResolvedValue([]),
      ...props,
    },
    global: {
      mocks: {
        $t: (key: string) => key,
      },
      stubs: {
        // the search field's clear control is a Button, so it has to be real
        Empty: true,
        EmptyContent: true,
        EmptyDescription: true,
        EmptyHeader: true,
        EmptyTitle: true,
        Tabs: true,
        TabsList: true,
        TabsTrigger: true,
        ...stubs,
      },
    },
  });
}

/** Types in the search field, letter by letter, without waiting afterwards. */
async function typeSearch(
  listing: ReturnType<typeof mountListingRaw>,
  text: string,
) {
  for (let length = 1; length <= text.length; length++) {
    await listing.get(".search-field input").setValue(text.slice(0, length));
    await flushPromises();
  }
}

/** Holds back the searches for what is typed until `waitForSearch`. */
function holdSearches() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
}

/** Waits until the listing searches for what was typed. */
async function waitForSearch() {
  vi.advanceTimersByTime(SEARCH_DELAY_MS);
  await flushPromises();
}

/** Stands in for the browser's observer, which reports what is near the visible area. */
class FakeIntersectionObserver {
  static active = new Set<FakeIntersectionObserver>();
  constructor(
    public callback: IntersectionObserverCallback,
    public options: IntersectionObserverInit = {},
  ) {}
  observe() {
    FakeIntersectionObserver.active.add(this);
  }
  unobserve() {}
  disconnect() {
    FakeIntersectionObserver.active.delete(this);
  }
}

/** Brings the end of the list near, which loads the next page if one can follow. */
async function scrollToEnd() {
  for (const observer of FakeIntersectionObserver.active) {
    if (!observer.options.rootMargin?.startsWith("0px 0px")) continue;
    observer.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      observer as unknown as IntersectionObserver,
    );
  }
  await flushPromises();
}

beforeEach(() => {
  FakeIntersectionObserver.active.clear();
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
});
enableAutoUnmount(afterEach);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("ItemsListing unmount cleanup", () => {
  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset();
    mockSubscribe.mockImplementation(events.subscribe);
    clearListingVisits();
  });

  it("undoes everything it set up when the listing is closed", async () => {
    const listing = mountListingRaw();
    await flushPromises();

    expect(clearSelectionHandlers()).toBe(1);
    // the media item events, the user's own favorite changes and the played
    // state of the listed collections
    expect(events.listeners).toHaveLength(3);

    listing.unmount();

    expect(clearSelectionHandlers()).toBe(0);
    expect(events.listeners).toHaveLength(0);
  });

  it("sets nothing up when the listing is closed while the genres are still loading", async () => {
    let resolveGenres: () => void = () => {};
    mockGetLibraryGenres.mockReturnValue(
      new Promise((resolve) => {
        resolveGenres = () => resolve([]);
      }),
    );
    const listing = mountListingRaw();
    // pin that the startup really is paused on the genres, so the assertions
    // below are about the resumed half and not about a startup that never ran
    expect(mockGetLibraryGenres).toHaveBeenCalled();

    listing.unmount();
    resolveGenres();
    await flushPromises();

    expect(clearSelectionHandlers()).toBe(0);
    expect(events.listeners).toHaveLength(0);
  });

  it("stops paging through the genres when the listing is closed mid-load", async () => {
    // a full page is what makes the loop ask for another one; taking the size
    // from the request keeps that true whatever page size the listing asks for
    let requestedPageSize = 0;
    let resolveFirstPage: () => void = () => {};
    mockGetLibraryGenres.mockImplementationOnce(({ limit } = {}) => {
      requestedPageSize = limit ?? 0;
      return new Promise((resolve) => {
        resolveFirstPage = () =>
          resolve(
            Array.from({ length: requestedPageSize }, (_, index) =>
              genre({ item_id: String(index), name: `Genre ${index}` }),
            ),
          );
      });
    });

    const listing = mountListingRaw();
    expect(mockGetLibraryGenres).toHaveBeenCalledTimes(1);
    // a page the listing never asked to fill would end the paging on its own,
    // leaving the assertion below true no matter what
    expect(requestedPageSize).toBeGreaterThan(0);

    listing.unmount();
    resolveFirstPage();
    await flushPromises();

    expect(mockGetLibraryGenres).toHaveBeenCalledTimes(1);
  });

  it("stops paging through the library when the listing is closed mid-selection", async () => {
    // a full page is what keeps the paging loop going; taking the size from the
    // request keeps that true whatever page size the listing asks for
    const fullPage = (limit: number) =>
      Array.from({ length: limit }, (_, index) =>
        track({ item_id: String(index), name: `Track ${index}` }),
      );
    let requestedPageSize = 0;
    let resolveHeldPage: () => void = () => {};
    const loadPagedData =
      vi.fn<(params: { limit: number }) => Promise<Track[]>>();
    loadPagedData
      // the load on mount, leaving more pages for the selection to page through
      .mockImplementationOnce(async ({ limit }) => fullPage(limit))
      // the first page the selection asks for, held open across the unmount
      .mockImplementationOnce(({ limit }) => {
        requestedPageSize = limit;
        return new Promise<Track[]>((resolve) => {
          resolveHeldPage = () => resolve(fullPage(limit));
        });
      })
      // a short page, so paging that carries on regardless still comes to an end
      .mockResolvedValue([]);

    const listing = mountListingRaw({
      allowKeyHooks: true,
      loadPagedData,
      total: 3,
    });
    await flushPromises();
    expect(loadPagedData).toHaveBeenCalledTimes(1);

    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "a", ctrlKey: true }),
    );
    await flushPromises();
    // pin that selecting everything really is paused on a page request, so the
    // closing assertion is about the resumed loop and not one that never started
    expect(loadPagedData).toHaveBeenCalledTimes(2);
    // a page the listing never asked to fill would end the paging on its own,
    // leaving the closing assertion true no matter what
    expect(requestedPageSize).toBeGreaterThan(0);

    listing.unmount();
    resolveHeldPage();
    await flushPromises();

    expect(loadPagedData).toHaveBeenCalledTimes(2);
  });

  it("leaves a second listing on the page still clearing its own selection", async () => {
    const first = mountListingRaw();
    const second = mountListingRaw();
    await flushPromises();
    expect(clearSelectionHandlers()).toBe(2);

    // put the listing that stays into selection mode, so its reaction to the
    // event below is something to see
    const survivor = second.vm as unknown as { showCheckboxes: boolean };
    survivor.showCheckboxes = true;
    // a write that never landed would leave the closing assertion true anyway
    expect(survivor.showCheckboxes).toBe(true);

    first.unmount();
    eventbus.emit("clearSelection");

    expect(clearSelectionHandlers()).toBe(1);
    expect(survivor.showCheckboxes).toBe(false);
  });
});

describe("ItemsListing per-page search", () => {
  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset();
    mockSubscribe.mockImplementation(events.subscribe);
    clearListingVisits();
    store.mobileLayout = false;
  });

  // the one button, which is a magnifier until the field is open and a close
  // cross after that
  const SEARCH_BUTTON_LABELS = [
    "tooltip.search",
    "tooltip.search_filter_active",
    "close",
  ];

  /** Clicks the magnifier in the toolbar, which is what opens the field. */
  async function toggleSearch(listing: ReturnType<typeof mountListingRaw>) {
    const items = listing
      .findComponent({ name: "Toolbar" })
      .props("menuItems") as { label?: string; action?: () => void }[];
    const search = items.find(
      (item) => item.label && SEARCH_BUTTON_LABELS.includes(item.label),
    );
    expect(search, "the toolbar offers a search toggle").toBeDefined();
    search!.action?.();
    await flushPromises();
  }

  it.each(
    [true, false].flatMap((backFirst) =>
      [true, false].flatMap((focused) =>
        [true, undefined].map((allowKeyHooks) => ({
          backFirst,
          focused,
          allowKeyHooks,
        })),
      ),
    ),
  )(
    "dismisses search before back (back first: $backFirst, focused: $focused, hooks: $allowKeyHooks)",
    async ({ backFirst, focused, allowKeyHooks }) => {
      const back = vi.fn();
      const mountBack = () =>
        mount(
          defineComponent({
            setup() {
              useEscapeBack(back);
              return () => h("div");
            },
          }),
        );
      if (backFirst) mountBack();
      const listing = mountListingRaw({
        allowKeyHooks,
        showSearchButton: true,
      });
      if (!backFirst) mountBack();
      await flushPromises();
      await toggleSearch(listing);
      const first = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      const input = listing.get(".search-field input")
        .element as HTMLInputElement;
      if (!focused) input.blur();
      (focused ? input : document.body).dispatchEvent(first);
      await flushPromises();
      expect(first.defaultPrevented).toBe(true);
      expect(searchField(listing).exists()).toBe(false);
      expect(back).not.toHaveBeenCalled();
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
      expect(back).toHaveBeenCalledOnce();
    },
  );

  it.each(["dialog", "players"])(
    "leaves search open when Escape belongs to %s",
    async (owner) => {
      const listing = mountListingRaw({ showSearchButton: true });
      await flushPromises();
      await toggleSearch(listing);
      const event = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      store.dialogActive = owner === "dialog";
      store.showPlayersMenu = owner === "players";
      try {
        document.body.dispatchEvent(event);
        await flushPromises();
        expect(searchField(listing).exists()).toBe(true);
        expect(event.defaultPrevented).toBe(false);
      } finally {
        store.dialogActive = false;
        store.showPlayersMenu = false;
      }
    },
  );

  function searchField(listing: ReturnType<typeof mountListingRaw>) {
    return listing.find(".search-field");
  }

  function searchButton(listing: ReturnType<typeof mountListingRaw>) {
    const items = listing
      .findComponent({ name: "Toolbar" })
      .props("menuItems") as { label?: string }[];
    return items.find(
      (item) => item.label && SEARCH_BUTTON_LABELS.includes(item.label),
    );
  }

  it("offers search on a server-paged listing unless it is known to be small", async () => {
    const fullPage = Array.from({ length: 50 }, (_, i) =>
      track({ item_id: `track-${i}` }),
    );
    let resolveFirstPage!: (items: Track[]) => void;
    const large = mountListingRaw({
      loadPagedData: vi.fn().mockResolvedValue(fullPage),
    });
    const small = mountListingRaw({
      loadPagedData: vi
        .fn()
        .mockReturnValueOnce(
          new Promise<Track[]>((resolve) => (resolveFirstPage = resolve)),
        )
        .mockReturnValue(new Promise(() => {})),
    });
    await flushPromises();
    // nothing is known while the first page loads, which keeps search hidden
    expect(searchButton(small)).toBeUndefined();

    resolveFirstPage(fullPage.slice(0, 3));
    await flushPromises();
    expect(searchButton(large)).toBeDefined();
    expect(searchButton(small)).toBeUndefined();

    // a reload keeps it hidden on the rows it already shows
    small.vm.reload();
    await flushPromises();
    expect(searchButton(small)).toBeUndefined();
  });

  it("opens the field from the toolbar and closes it again", async () => {
    const listing = mountListingRaw({ showSearchButton: true });
    await flushPromises();
    expect(searchField(listing).exists()).toBe(false);

    await toggleSearch(listing);
    expect(searchField(listing).exists()).toBe(true);

    await toggleSearch(listing);
    expect(searchField(listing).exists()).toBe(false);
  });

  // the field opens into the slot the magnifier holds, so that button has to
  // become the way back out rather than staying a toggle nothing points at
  it("turns the toolbar magnifier into the close control while open", async () => {
    const listing = mountListingRaw({ showSearchButton: true });
    await flushPromises();

    expect(searchButton(listing)?.label).toBe("tooltip.search");

    await toggleSearch(listing);
    expect(searchButton(listing)?.label).toBe("close");

    await toggleSearch(listing);
    expect(searchButton(listing)?.label).toBe("tooltip.search");

    listing.unmount();
  });

  // on mobile the field is a row of its own with its own close button, so the
  // toolbar one stays a plain toggle
  it("leaves the mobile toolbar button a magnifier", async () => {
    store.mobileLayout = true;
    const mobile = mountListingRaw({ showSearchButton: true });
    await flushPromises();
    await toggleSearch(mobile);

    expect(searchButton(mobile)?.label).toBe("tooltip.search");
    expect(mobile.find(".listing-search--row").exists()).toBe(true);

    mobile.unmount();
  });

  it("only offers the clear button once there is a term", async () => {
    const listing = mountListingRaw({ showSearchButton: true });
    await flushPromises();
    await toggleSearch(listing);

    expect(listing.find('.search-field button[type="button"]').exists()).toBe(
      false,
    );

    await listing.get(".search-field input").setValue("hello");
    expect(listing.find('.search-field button[type="button"]').exists()).toBe(
      true,
    );

    listing.unmount();
  });

  it("names the listing it searches in its placeholder", async () => {
    const listing = mountListingRaw({
      itemtype: "artists",
      showSearchButton: true,
    });
    await flushPromises();
    await toggleSearch(listing);

    expect(listing.get(".search-field input").attributes("placeholder")).toBe(
      "search_in",
    );
  });

  // a desktop toolbar has room for the field, a phone toolbar does not
  it("puts the field in the toolbar on desktop and on its own row on mobile", async () => {
    const listing = mountListingRaw({
      showSearchButton: true,
      title: "Tracks",
    });
    await flushPromises();
    await toggleSearch(listing);

    expect(listing.find(".toolbar-stub .search-field").exists()).toBe(true);
    expect(listing.find(".listing-search--row").exists()).toBe(false);
    // and it sits beside the title rather than in place of it
    expect(listing.find(".toolbar-stub").text()).toContain("Tracks");

    listing.unmount();
    store.mobileLayout = true;
    const mobile = mountListingRaw({ showSearchButton: true });
    await flushPromises();
    await toggleSearch(mobile);

    expect(mobile.find(".toolbar-stub .search-field").exists()).toBe(false);
    expect(mobile.find(".listing-search--row").exists()).toBe(true);
  });

  // the X used to close the field along with the term, which took the search
  // away from under someone who only wanted to retype
  it("clears the term from the X without closing the field", async () => {
    const listing = mountListingRaw({ showSearchButton: true });
    await flushPromises();
    await toggleSearch(listing);
    await listing.get(".search-field input").setValue("hello");

    await listing.get('.search-field button[type="button"]').trigger("click");
    await flushPromises();

    expect(searchField(listing).exists()).toBe(true);
    expect(
      (listing.get(".search-field input").element as HTMLInputElement).value,
    ).toBe("");
  });

  it("drops the term when the field is closed", async () => {
    const listing = mountListingRaw({ showSearchButton: true });
    await flushPromises();
    await toggleSearch(listing);

    await listing.get(".search-field input").setValue("hello");
    await toggleSearch(listing);
    await toggleSearch(listing);

    expect(
      (listing.get(".search-field input").element as HTMLInputElement).value,
    ).toBe("");
  });

  it.each([
    { layout: "desktop", mobileLayout: false },
    { layout: "phone", mobileLayout: true },
  ])(
    "loads once for a word that is typed on a $layout, with the word in full",
    async ({ mobileLayout }) => {
      holdSearches();
      store.mobileLayout = mobileLayout;
      const loadPagedData = vi.fn().mockResolvedValue([]);
      const listing = mountListingRaw({
        showSearchButton: true,
        restoreState: true,
        loadPagedData,
      });
      await flushPromises();
      await toggleSearch(listing);
      loadPagedData.mockClear();
      mockSetItemsListingPreference.mockClear();

      await typeSearch(listing, "hello");
      expect(loadPagedData).not.toHaveBeenCalled();
      await waitForSearch();

      expect(loadPagedData).toHaveBeenCalledOnce();
      expect(loadPagedData).toHaveBeenCalledWith(
        expect.objectContaining({ search: "hello" }),
      );
      expect(mockSetItemsListingPreference).toHaveBeenCalledOnce();
      expect(mockSetItemsListingPreference).toHaveBeenCalledWith(
        "librarytracks",
        "tracks",
        "search",
        "hello",
      );
    },
  );

  it.each(["emptied", "closed"])(
    "loads the whole listing right away once the field is %s",
    async (how) => {
      holdSearches();
      const loadPagedData = vi.fn().mockResolvedValue([]);
      const listing = mountListingRaw({
        showSearchButton: true,
        loadPagedData,
      });
      await flushPromises();
      await toggleSearch(listing);
      await typeSearch(listing, "hello");
      await waitForSearch();
      loadPagedData.mockClear();

      if (how === "closed") await toggleSearch(listing);
      else await listing.get(".search-field input").setValue("");
      await flushPromises();

      expect(loadPagedData).toHaveBeenCalledOnce();
      expect(loadPagedData).toHaveBeenCalledWith(
        expect.objectContaining({ search: "" }),
      );
    },
  );

  it("takes the term that is still being typed along to the global search", async () => {
    holdSearches();
    const listing = mountListingRaw(
      { showSearchButton: true },
      { Empty: false, EmptyContent: false },
    );
    await flushPromises();
    await toggleSearch(listing);
    await typeSearch(listing, "hello");
    await waitForSearch();

    await listing.get(".search-field input").setValue("hello world");
    const globalSearch = listing
      .findAll("button")
      .find((button) => button.text() === "try_global_search");
    await globalSearch!.trigger("click");

    const { initialQuery, close } = useCommandCenter();
    expect(initialQuery.value).toBe("hello world");
    close();
  });

  it("does not search for a term in the listing it moved on to", async () => {
    holdSearches();
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = mountListingRaw({
      path: "playlist.1",
      showSearchButton: true,
      loadPagedData,
    });
    await flushPromises();
    await toggleSearch(listing);
    await typeSearch(listing, "hello");

    await listing.setProps({ path: "playlist.2" });
    await waitForSearch();

    expect(loadPagedData).not.toHaveBeenCalledWith(
      expect.objectContaining({ search: "hello" }),
    );
  });

  it("comes back to the rows it was left on, before the typed search ran", async () => {
    holdSearches();
    const listing = mountListingRaw({
      showSearchButton: true,
      restoreState: true,
    });
    await flushPromises();
    await toggleSearch(listing);
    await typeSearch(listing, "hello");

    listing.unmount();
    await waitForSearch();

    const loadPagedData = vi.fn().mockResolvedValue([]);
    mountListingRaw({
      showSearchButton: true,
      restoreState: true,
      loadPagedData,
    });
    await flushPromises();
    expect(loadPagedData).toHaveBeenCalledOnce();
    expect(loadPagedData).toHaveBeenCalledWith(
      expect.objectContaining({ search: "" }),
    );
  });

  it("goes back to the rows of a search without saving it or starting over", async () => {
    holdSearches();
    mockSetItemsListingPreference.mockClear();
    onTestFinished(() => void (routerHistoryState.forward = null));
    const found = track({ item_id: "found" });
    const props = {
      itemtype: "browse",
      path: "filesystem://Rock",
      showSearchButton: true,
      restoreState: "back" as const,
    };
    const listing = mountListingRaw({
      ...props,
      loadPagedData: vi.fn().mockResolvedValue([found]),
    });
    await flushPromises();
    await toggleSearch(listing);
    await typeSearch(listing, "live");
    await waitForSearch();
    listing.unmount();

    routerHistoryState.forward = "/albums/library/1";
    // no answer yet: the rows on show are the ones the search was left with
    const loadPagedData = vi.fn().mockReturnValue(new Promise(() => {}));
    const back = mountListingRaw({ ...props, loadPagedData });
    await flushPromises();

    expect(
      (back.get(".search-field input").element as HTMLInputElement).value,
    ).toBe("live");
    expect((back.vm as unknown as { pagedItems: Track[] }).pagedItems).toEqual([
      found,
    ]);
    expect(loadPagedData).toHaveBeenCalledOnce();
    expect(loadPagedData).toHaveBeenCalledWith(
      expect.objectContaining({ search: "live" }),
    );
    expect(mockSetItemsListingPreference).not.toHaveBeenCalled();
  });
});

describe("ItemsListing select all", () => {
  const nativeConfirm = vi.fn();

  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset();
    mockSubscribe.mockImplementation(events.subscribe);
    clearListingVisits();
    store.mobileLayout = false;
    nativeConfirm.mockReset();
    // the test environment has no window.confirm, so a native popup would throw
    // here; the stub turns that into a readable assertion instead
    vi.stubGlobal("confirm", nativeConfirm);
    vi.spyOn(eventbus, "emit");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(eventbus.emit).mockRestore();
  });

  it("selects a small listing without asking", async () => {
    const listing = await selectAll(3);

    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(confirmationRequest()).toBeUndefined();
    expect(selection(listing)).toHaveLength(1);
  });

  it("asks first when the listing is large enough to be a misclick", async () => {
    const listing = await selectAll(500);
    const request = confirmationRequest();

    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(request?.message).toBe("select_all_confirmation");
    // selecting items destroys nothing, so the red button would be a lie
    expect(request?.destructive).toBe(false);
    expect(selection(listing)).toHaveLength(0);

    await request?.onConfirm();
    await flushPromises();

    expect(selection(listing)).toHaveLength(1);
  });

  it("shows the selection bar for a multi-selection and clears it from there", async () => {
    const listing = mountListingRaw({
      allowKeyHooks: true,
      loadPagedData: vi
        .fn()
        .mockResolvedValue([track({ item_id: "1" }), track({ item_id: "2" })]),
    });
    await flushPromises();
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "a", ctrlKey: true }),
    );
    await flushPromises();
    const bar = listing.getComponent(ListingSelectionBar);

    expect(bar.props()).toMatchObject({
      open: true,
      count: 2,
      allSelected: true,
    });

    bar.vm.$emit("clear");
    await flushPromises();

    expect(selection(listing)).toHaveLength(0);
    expect(bar.props("open")).toBe(false);
  });
});

describe("ItemsListing shift-click range", () => {
  const items = ["A", "B", "C", "D", "E"].map((name) =>
    track({ item_id: name, name, uri: `library://track/${name}` }),
  );

  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset();
    mockSubscribe.mockImplementation(events.subscribe);
    clearListingVisits();
    store.currentUser = undefined;
  });

  afterEach(() => {
    holdShift(false);
  });

  /** A tracks grid of A to E, so each item is a row that can be clicked. */
  async function mountGrid() {
    const listing = mountListingRaw({
      forcedViewMode: "panel",
      loadPagedData: vi.fn().mockResolvedValue(items),
    });
    await flushPromises();
    return listing;
  }

  function holdShift(held: boolean) {
    document.dispatchEvent(
      new KeyboardEvent(held ? "keydown" : "keyup", {
        key: "Shift",
        shiftKey: held,
      }),
    );
  }

  /** Ticks or unticks the item's checkbox, with Shift held or not. */
  async function click(
    listing: ReturnType<typeof mountListingRaw>,
    name: string,
    { selected = true, shift = false } = {},
  ) {
    holdShift(shift);
    const index = items.findIndex((item) => item.name === name);
    const row = listing.findAllComponents({ name: "PanelviewItem" })[index];
    row.vm.$emit("select", rows(listing)[index], selected);
    await flushPromises();
  }

  function selectedNames(listing: ReturnType<typeof mountListingRaw>) {
    return selection(listing).map((item) => item.name);
  }

  it("selects everything between the last click and a shift-click", async () => {
    const listing = await mountGrid();

    await click(listing, "B");
    await click(listing, "D", { shift: true });

    expect(selectedNames(listing)).toEqual(["B", "C", "D"]);
  });

  it("keeps a range picked upwards in listing order", async () => {
    const listing = await mountGrid();

    await click(listing, "E");
    await click(listing, "D");
    await click(listing, "A", { shift: true });

    // E was picked outside the range and keeps its place ahead of it
    expect(selectedNames(listing)).toEqual(["E", "A", "B", "C", "D"]);
  });

  it("clears a range with a shift-click that unticks", async () => {
    const listing = await mountGrid();
    await click(listing, "A");
    await click(listing, "E", { shift: true });

    await click(listing, "B", { selected: false });
    await click(listing, "D", { selected: false, shift: true });

    expect(selectedNames(listing)).toEqual(["A", "E"]);
  });

  it("changes only the clicked item without Shift", async () => {
    const listing = await mountGrid();

    await click(listing, "B");
    await click(listing, "D");

    expect(selectedNames(listing)).toEqual(["B", "D"]);
  });

  it("starts no range after the selection was cleared", async () => {
    const listing = await mountGrid();
    await click(listing, "A");

    eventbus.emit("clearSelection");
    await click(listing, "C", { shift: true });

    expect(selectedNames(listing)).toEqual(["C"]);
  });

  it("starts no range after moving to another folder", async () => {
    const listing = await mountGrid();
    await click(listing, "A");

    await listing.setProps({ path: "otherfolder" });
    await flushPromises();
    await click(listing, "C", { shift: true });

    expect(selectedNames(listing)).toEqual(["C"]);
  });
});

describe("ItemsListing failed load", () => {
  type LoadPagedData = NonNullable<
    InstanceType<typeof ItemsListing>["$props"]["loadPagedData"]
  >;
  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset();
    mockSubscribe.mockImplementation(events.subscribe);
    clearListingVisits();
    store.currentUser = undefined;
  });

  function mountFailingListing(loadPagedData: LoadPagedData) {
    return mountListingRaw(
      {
        itemtype: "playlisttracks",
        path: "playlist.1.apple_music",
        showGenreFilter: false,
        loadPagedData,
      },
      {
        // the first load's retry lives in the empty state
        Empty: false,
        EmptyContent: false,
        EmptyHeader: false,
        EmptyTitle: false,
      },
    );
  }

  function retryButton(listing: ReturnType<typeof mountListingRaw>) {
    return listing
      .findAll("button")
      .find((button) => button.text() === "settings.retry");
  }

  it("does not load again on its own after a load failed", async () => {
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockRejectedValue(new Error("rate limited"));
    const listing = mountFailingListing(loadPagedData);
    await flushPromises();

    await scrollToEnd();
    expect(retryButton(listing)).toBeDefined();
    expect(loadPagedData).toHaveBeenCalledTimes(1);
  });

  it("centres the failure like the empty state on full-page listings", async () => {
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockRejectedValue(new Error("rate limited"));
    const listing = mountListingRaw({
      itemtype: "playlisttracks",
      path: "playlist.1.apple_music",
      showGenreFilter: false,
      loadPagedData,
      fillHeight: true,
    });
    await flushPromises();

    expect(listing.classes()).toContain("min-h-full");
  });

  it("loads from the start again when the user retries", async () => {
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockRejectedValueOnce(new Error("rate limited"))
      .mockResolvedValue([track()]);
    const listing = mountFailingListing(loadPagedData);
    await flushPromises();

    await retryButton(listing)!.trigger("click");
    await flushPromises();

    expect(loadPagedData).toHaveBeenCalledTimes(2);
    expect(loadPagedData.mock.calls[1][0]).toMatchObject({ offset: 0 });
    expect(rows(listing)).toHaveLength(1);
    expect(retryButton(listing)).toBeUndefined();
  });

  it("pages on when a fully loaded playlist grew", async () => {
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockResolvedValueOnce([track({ item_id: "0" })])
      .mockResolvedValueOnce(
        Array.from({ length: 15 }, (_, index) =>
          track({ item_id: `${index}` }),
        ),
      )
      .mockResolvedValueOnce([track({ item_id: "15" })]);
    const listing = mountListingRaw({
      itemtype: "playlisttracks",
      path: "playlist.1.library",
      showGenreFilter: false,
      loadPagedData,
      limit: 20,
      parentItem: playlist({ item_id: "1" }),
      refreshOnParentUpdate: true,
    });
    await flushPromises();
    await scrollToEnd();
    expect(loadPagedData).toHaveBeenCalledOnce();

    // tracks were added elsewhere, so the playlist may hold more than a page
    await listing.setProps({ parentItem: playlist({ item_id: "1" }) });
    await flushPromises();
    await scrollToEnd();

    expect(rows(listing)).toHaveLength(16);
  });

  it("pages on once a playlist update read the rows again", async () => {
    const page = () => [track({ item_id: "1" }), track({ item_id: "2" })];
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockResolvedValueOnce(page())
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(page())
      .mockResolvedValueOnce([track({ item_id: "3" })]);
    const listing = mountListingRaw({
      itemtype: "playlisttracks",
      path: "playlist.1.library",
      showGenreFilter: false,
      loadPagedData,
      limit: 2,
      parentItem: playlist({ item_id: "1" }),
      refreshOnParentUpdate: true,
    });
    await flushPromises();
    await scrollToEnd();
    expect(retryButton(listing)).toBeDefined();

    await listing.setProps({ parentItem: playlist({ item_id: "1" }) });
    await flushPromises();
    expect(retryButton(listing)).toBeUndefined();
    await scrollToEnd();

    expect(rows(listing)).toHaveLength(3);
  });

  it("starts over when the user retries a failed filter change", async () => {
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockResolvedValueOnce([
        track({ item_id: "old-1" }),
        track({ item_id: "old-2" }),
      ])
      .mockRejectedValueOnce(new Error("filter failed"))
      .mockResolvedValueOnce([
        track({ item_id: "new-1" }),
        track({ item_id: "new-2" }),
      ])
      .mockResolvedValueOnce([track({ item_id: "new-3" })]);
    const listing = mountListingRaw({
      showGenreFilter: false,
      loadPagedData,
      limit: 2,
    });
    await flushPromises();
    const menuItems = listing
      .findComponent({ name: "Toolbar" })
      .props("menuItems") as {
      label?: string;
      action?: () => void;
    }[];
    menuItems.find((item) => item.label === "tooltip.filter_favorites")!
      .action!();
    await flushPromises();

    await retryButton(listing)!.trigger("click");
    await flushPromises();
    await scrollToEnd();

    expect(loadPagedData.mock.calls.map(([params]) => params.offset)).toEqual([
      0, 0, 0, 2,
    ]);
    expect(rows(listing).map((item) => item.item_id)).toEqual([
      "new-1",
      "new-2",
      "new-3",
    ]);
  });

  it("retries the page that failed, not the one after it", async () => {
    const page = () => [track(), track()];
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockResolvedValueOnce(page())
      .mockRejectedValueOnce(new Error("rate limited"))
      .mockResolvedValue(page());
    const listing = mountListingRaw({
      showGenreFilter: false,
      loadPagedData,
      limit: 2,
    });
    await flushPromises();
    await scrollToEnd();
    // only the user retries
    await scrollToEnd();

    await retryButton(listing)!.trigger("click");
    await flushPromises();

    expect(loadPagedData.mock.calls.map(([params]) => params.offset)).toEqual([
      0, 2, 2,
    ]);
  });

  it("keeps loading pages while the end of the list stays in view", async () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class extends FakeIntersectionObserver {
        observe() {
          super.observe();
          queueMicrotask(() => void scrollToEnd());
        }
      },
    );
    const page = () => [track(), track()];
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockResolvedValueOnce(page())
      .mockResolvedValueOnce(page())
      .mockResolvedValueOnce(page())
      .mockResolvedValue(Array.from({ length: 13 }, () => track()));
    const listing = mountListingRaw({
      showGenreFilter: false,
      loadPagedData,
      limit: 2,
    });

    await vi.waitFor(() => expect(rows(listing)).toHaveLength(19));

    expect(loadPagedData.mock.calls.map(([params]) => params.offset)).toEqual([
      0, 2, 4, 6,
    ]);
  });

  it("loads the next page only on request without infinite scroll", async () => {
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockResolvedValue([track(), track()]);
    const listing = mountListingRaw({
      showGenreFilter: false,
      loadPagedData,
      limit: 2,
      infiniteScroll: false,
    });
    await flushPromises();
    await scrollToEnd();
    expect(rows(listing)).toHaveLength(2);

    await listing
      .findAll("button")
      .find((button) => button.text() === "load_more_items")!
      .trigger("click");
    await flushPromises();

    expect(rows(listing)).toHaveLength(4);
  });
});

describe("ItemsListing load more indicator", () => {
  beforeEach(() => {
    eventbus.all.clear();
    clearListingVisits();
    store.currentUser = undefined;
  });

  function mountWithItems(count: number) {
    return mountListingRaw({
      loadPagedData: vi
        .fn()
        .mockResolvedValue(
          Array.from({ length: count }, (_, i) =>
            track({ item_id: `track-${i}` }),
          ),
        ),
    });
  }

  it("stops spinning once every item is loaded", async () => {
    const listing = mountWithItems(2);
    await flushPromises();

    expect(listing.find('[role="status"]').exists()).toBe(false);
  });

  it("spins while more items can follow", async () => {
    const listing = mountWithItems(50);
    await flushPromises();

    expect(listing.find('[role="status"]').exists()).toBe(true);
  });
});

describe("ItemsListing cover size", () => {
  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    clearListingVisits();
    store.currentUser = undefined;
    mockSetItemsListingPreference.mockClear();
  });

  afterEach(() => {
    store.currentUser = undefined;
  });

  /** Signs in a user who saved these settings for the albums grid. */
  function signInWithSavedGrid(settings: Record<string, unknown>) {
    store.currentUser = user({
      preferences: { "itemsListing.libraryalbums.albums": settings },
    });
  }

  /** An albums grid, whose window width alone would give it two columns. */
  async function mountGrid() {
    const listing = mountListingRaw(
      {
        itemtype: "albums",
        path: "libraryalbums",
        showGenreFilter: false,
        loadPagedData: vi.fn().mockResolvedValue([album()]),
      },
      {
        PanelviewItem: {
          name: "PanelviewItem",
          props: ["showActions"],
          template: '<div class="ed-card__art" />',
        },
      },
    );
    await flushPromises();
    return listing;
  }

  /** The column class the grid's first cover is laid out with. */
  function columns(listing: ReturnType<typeof mountListingRaw>) {
    return listing
      .get("[data-listing-index]")
      .classes()
      .find((name) => /^col-\d+$/.test(name));
  }

  interface SliderItem {
    label?: string;
    hide?: boolean;
    componentProps?: {
      size: number;
      showActions: boolean;
      actionsFit: boolean;
      supportsActions: boolean;
      onChange: (size: number) => void;
      onCommit: (size: number) => void;
      onToggleActions: (show: boolean) => void;
    };
  }

  function slider(listing: ReturnType<typeof mountListingRaw>) {
    const items = listing
      .findComponent({ name: "Toolbar" })
      .props("menuItems") as { subItems?: SliderItem[] }[];
    return items
      .flatMap((item) => item.subItems ?? [])
      .find((item) => item.label === "grid_size");
  }

  it("opens at the size the listing was left at", async () => {
    signInWithSavedGrid({ viewMode: "panel", gridSize: -2 });
    const listing = await mountGrid();

    expect(slider(listing)?.componentProps?.size).toBe(-2);
    expect(columns(listing)).toBe("col-4");
  });

  it("follows the slider while it moves, and saves only once let go", async () => {
    signInWithSavedGrid({ viewMode: "panel" });
    const listing = await mountGrid();
    expect(columns(listing)).toBe("col-2");

    slider(listing)?.componentProps?.onChange(-3);
    await flushPromises();

    expect(columns(listing)).toBe("col-5");
    expect(mockSetItemsListingPreference).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      "gridSize",
      expect.anything(),
    );

    slider(listing)?.componentProps?.onCommit(-3);
    await flushPromises();

    expect(mockSetItemsListingPreference).toHaveBeenCalledWith(
      "libraryalbums",
      "albums",
      "gridSize",
      -3,
    );
  });

  it("leaves the slider out of the list view", async () => {
    signInWithSavedGrid({ viewMode: "list" });
    const listing = await mountGrid();

    expect(slider(listing)?.hide).toBe(true);
  });

  it("shows the thumbs view without actions for a saved compact thumbs view", async () => {
    signInWithSavedGrid({ viewMode: "panel_compact" });
    const listing = await mountGrid();

    expect(columns(listing)).toBe("col-2");
    expect(slider(listing)?.componentProps?.showActions).toBe(false);
  });

  it("keeps captured menu props live across size and fit changes", async () => {
    signInWithSavedGrid({ viewMode: "panel" });
    const listing = await mountGrid();
    const captured = slider(listing)!.componentProps!;
    const cover = listing.get(".ed-card__art").element;
    const measure = vi.spyOn(cover, "getBoundingClientRect");
    try {
      for (const [size, width, fits] of [
        [-1, 149.75, false],
        [0, 150, true],
        [-1, 149, false],
      ] as const) {
        measure.mockReturnValue(new DOMRect(0, 0, width, width));
        captured.onChange(size);
        await flushPromises();
        expect(captured.size).toBe(size);
        expect(captured.actionsFit).toBe(fits);
        expect(slider(listing)?.componentProps).toBe(captured);
      }
    } finally {
      measure.mockRestore();
    }
  });

  it("updates the cards and captured menu props and saves the action toggle", async () => {
    signInWithSavedGrid({ viewMode: "panel" });
    const listing = await mountGrid();
    const captured = slider(listing)!.componentProps!;

    captured.onToggleActions(false);
    await flushPromises();

    expect(captured.showActions).toBe(false);
    expect(
      listing.findComponent({ name: "PanelviewItem" }).props("showActions"),
    ).toBe(false);
    expect(mockSetItemsListingPreference).toHaveBeenCalledWith(
      "libraryalbums",
      "albums",
      "showActions",
      false,
    );
  });
});

describe("ItemsListing source selector", () => {
  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset();
    mockSubscribe.mockImplementation(events.subscribe);
    clearListingVisits();
    store.currentUser = undefined;
    mockSetItemsListingPreference.mockClear();
    for (const key of Object.keys(api.providers)) delete api.providers[key];
    for (const key of Object.keys(api.providerManifests)) {
      delete api.providerManifests[key];
    }
    api.providers["spotify--1"] = {
      instance_id: "spotify--1",
      name: "Spotify",
      domain: "spotify",
    } as ProviderInstance;
    api.providers["tidal--1"] = {
      instance_id: "tidal--1",
      name: "Tidal",
      domain: "tidal",
    } as ProviderInstance;
  });

  /** Registers two accounts of one streaming service, each under its own name. */
  function addSpotifyAccounts() {
    api.providerManifests["spotify"] = { name: "Spotify" } as ProviderManifest;
    for (const [instanceId, name] of [
      ["spotify--1", "Spotify [marcelveldt2]"],
      ["spotify--2", "Spotify [marcelveldt3]"],
    ]) {
      api.providers[instanceId] = {
        instance_id: instanceId,
        name,
        domain: "spotify",
        is_streaming_provider: true,
      } as ProviderInstance;
    }
  }

  /** Mounts a listing whose items come from the library or from one provider. */
  function mountSourceListing(
    props: Partial<InstanceType<typeof ItemsListing>["$props"]> = {},
  ) {
    const loadItems = vi.fn().mockResolvedValue([]);
    const listing = mountListingRaw({
      itemtype: "artistalbums",
      path: "artistalbums",
      loadPagedData: loadItems,
      providerFilterOptions: ["spotify--1"],
      requireProviderSelection: true,
      libraryFilterOption: true,
      ...props,
    });
    return { listing, loadItems };
  }

  function sourceOptions(listing: ReturnType<typeof mountListingRaw>) {
    const items = listing
      .findComponent({ name: "Toolbar" })
      .props("menuItems") as {
      label?: string;
      subItems?: { label?: string; selected?: boolean; action?: () => void }[];
    }[];
    return items.find((item) => item.label === "tooltip.select_provider")
      ?.subItems;
  }

  function selectedSource(listing: ReturnType<typeof mountListingRaw>) {
    return sourceOptions(listing)?.find((option) => option.selected)?.label;
  }

  it("offers the library beside the providers, and starts there", async () => {
    const { listing, loadItems } = mountSourceListing();
    await flushPromises();

    expect(sourceOptions(listing)?.map((option) => option.label)).toEqual([
      "source_library",
      "Spotify",
    ]);
    expect(sourceOptions(listing)?.[0].selected).toBe(true);
    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ provider: ["library"] }),
    );
  });

  it("leaves audiobook providers out of the artist filter", async () => {
    const provider = (instanceId: string, artistTypes: ArtistType[]) =>
      ({
        instance_id: instanceId,
        name: instanceId,
        domain: instanceId,
        type: ProviderType.MUSIC,
        supported_features: [ProviderFeature.LIBRARY_ARTISTS],
        supported_artist_types: artistTypes,
        available: true,
      }) as ProviderInstance;
    for (const key of Object.keys(api.providers)) delete api.providers[key];
    api.providers.spotify = provider("spotify", [ArtistType.SINGER]);
    api.providers.deezer = provider("deezer", [
      ArtistType.SINGER,
      ArtistType.AUTHOR,
    ]);
    api.providers.audiobookshelf = provider("audiobookshelf", [
      ArtistType.AUTHOR,
      ArtistType.NARRATOR,
    ]);
    const listing = mountListingRaw({
      itemtype: "artists",
      path: "libraryartists",
      showProviderFilter: true,
    });
    await flushPromises();

    const filter = (
      listing.findComponent({ name: "Toolbar" }).props("menuItems") as {
        label?: string;
        subItems?: { label?: string }[];
      }[]
    ).find((item) => item.label === "tooltip.filter_provider");
    expect(filter?.subItems?.map((option) => option.label)).toEqual([
      "deezer",
      "spotify",
    ]);
  });

  it("starts on the source the page asked for", async () => {
    const { listing, loadItems } = mountSourceListing({
      defaultProvider: "spotify--1",
    });
    await flushPromises();

    expect(sourceOptions(listing)?.[1].selected).toBe(true);
    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ provider: ["spotify--1"] }),
    );
  });

  it("reloads from the source that is picked", async () => {
    const { listing, loadItems } = mountSourceListing();
    await flushPromises();
    loadItems.mockClear();

    sourceOptions(listing)?.[1].action?.();
    await flushPromises();

    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ provider: ["spotify--1"] }),
    );
    expect(sourceOptions(listing)?.[1].selected).toBe(true);
  });

  it("tells the page which source it is on", async () => {
    const { listing } = mountSourceListing();
    await flushPromises();

    expect(listing.emitted("provider-change")?.[0]).toEqual([["library"]]);

    sourceOptions(listing)?.[1].action?.();
    await flushPromises();

    expect(listing.emitted("provider-change")?.at(-1)).toEqual([
      ["spotify--1"],
    ]);
  });

  it("leaves the library out when the page does not offer it", async () => {
    const { listing } = mountSourceListing({
      libraryFilterOption: false,
      providerFilterOptions: ["spotify--1", "tidal--1"],
    });
    await flushPromises();

    expect(sourceOptions(listing)?.map((option) => option.label)).toEqual([
      "Spotify",
      "Tidal",
    ]);
  });

  it("names a streaming service offered once after the service", async () => {
    addSpotifyAccounts();
    const { listing } = mountSourceListing({
      providerFilterOptions: ["spotify--1"],
    });
    await flushPromises();

    expect(sourceOptions(listing)?.map((option) => option.label)).toEqual([
      "source_library",
      "Spotify",
    ]);
  });

  it("names the accounts of a streaming service offered side by side after themselves", async () => {
    addSpotifyAccounts();
    const { listing } = mountSourceListing({
      providerFilterOptions: ["spotify--1", "spotify--2"],
    });
    await flushPromises();

    expect(sourceOptions(listing)?.map((option) => option.label)).toEqual([
      "source_library",
      "Spotify [marcelveldt2]",
      "Spotify [marcelveldt3]",
    ]);
  });

  // a "view all" link can name the source its shelf was showing, and the
  // listing opens on it even when the user pinned another source here before
  it("opens on a source carried in by a link, over the saved filter", async () => {
    signInWithSavedSettings({ providerFilter: ["tidal--1"] });
    const { listing, loadItems } = mountSourceListing({
      providerFilterOptions: ["spotify--1", "tidal--1"],
      providerOverride: "spotify--1",
    });
    await flushPromises();

    expect(selectedSource(listing)).toBe("Spotify");
    // a single load, straight from the carried source
    expect(loadItems).toHaveBeenCalledTimes(1);
    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ provider: ["spotify--1"] }),
    );
    // the pinned filter is the user's own and stays as it was
    expect(mockSetItemsListingPreference).not.toHaveBeenCalled();
  });

  it("stays on the carried source when another setting is saved", async () => {
    signInWithSavedSettings({ providerFilter: ["tidal--1"] });
    const { listing, loadItems } = mountSourceListing({
      providerFilterOptions: ["spotify--1", "tidal--1"],
      providerOverride: "spotify--1",
    });
    await flushPromises();
    loadItems.mockClear();

    // every save hands the listing its saved settings again, pinned filter
    // included
    signInWithSavedSettings({
      providerFilter: ["tidal--1"],
      viewMode: "list",
    });
    await flushPromises();

    expect(selectedSource(listing)).toBe("Spotify");
    expect(loadItems).not.toHaveBeenCalled();
  });

  it("hands over to the source the user picks", async () => {
    signInWithSavedSettings({ providerFilter: ["tidal--1"] });
    const { listing, loadItems } = mountSourceListing({
      providerFilterOptions: ["spotify--1", "tidal--1"],
      providerOverride: "spotify--1",
    });
    await flushPromises();

    sourceOptions(listing)
      ?.find((option) => option.label === "source_library")
      ?.action?.();
    await flushPromises();

    expect(mockSetItemsListingPreference).toHaveBeenCalledWith(
      "artistalbums",
      "artistalbums",
      "providerFilter",
      ["library"],
    );
    expect(loadItems).toHaveBeenLastCalledWith(
      expect.objectContaining({ provider: ["library"] }),
    );

    // from here on the saved pick is what comes back, not the link's source
    signInWithSavedSettings({ providerFilter: ["library"] });
    await flushPromises();

    expect(selectedSource(listing)).toBe("source_library");
  });

  it("pins the carried source when the user picks it again", async () => {
    signInWithSavedSettings({ providerFilter: ["tidal--1"] });
    const { listing, loadItems } = mountSourceListing({
      providerFilterOptions: ["spotify--1", "tidal--1"],
      providerOverride: "spotify--1",
    });
    await flushPromises();
    loadItems.mockClear();

    sourceOptions(listing)
      ?.find((option) => option.label === "Spotify")
      ?.action?.();
    await flushPromises();

    expect(mockSetItemsListingPreference).toHaveBeenCalledWith(
      "artistalbums",
      "artistalbums",
      "providerFilter",
      ["spotify--1"],
    );
    // the albums on screen already come from it
    expect(loadItems).not.toHaveBeenCalled();
    expect(selectedSource(listing)).toBe("Spotify");
  });

  it("leaves a re-pick of the shown source alone when none was carried in", async () => {
    signInWithSavedSettings({ providerFilter: ["tidal--1"] });
    const { listing, loadItems } = mountSourceListing({
      providerFilterOptions: ["spotify--1", "tidal--1"],
    });
    await flushPromises();
    loadItems.mockClear();

    sourceOptions(listing)
      ?.find((option) => option.label === "Tidal")
      ?.action?.();
    await flushPromises();

    expect(mockSetItemsListingPreference).not.toHaveBeenCalled();
    expect(loadItems).not.toHaveBeenCalled();
  });

  it("keeps the saved filter when the carried source is not offered", async () => {
    signInWithSavedSettings({ providerFilter: ["tidal--1"] });
    const { listing } = mountSourceListing({
      providerFilterOptions: ["spotify--1", "tidal--1"],
      providerOverride: "deezer--1",
    });
    await flushPromises();

    expect(selectedSource(listing)).toBe("Tidal");

    // and re-picking the saved source stays a no-op
    sourceOptions(listing)
      ?.find((option) => option.label === "Tidal")
      ?.action?.();
    await flushPromises();

    expect(mockSetItemsListingPreference).not.toHaveBeenCalled();
  });

  it("moves the source into the Filters panel with the title bar controls", async () => {
    const { listing, loadItems } = mountSourceListing({
      providerFilterOptions: ["spotify--1", "tidal--1"],
      libraryToolbar: true,
    });
    await flushPromises();
    loadItems.mockClear();
    const controls = () => listing.findComponent(ListingToolbarControls);
    const sourceFilter = () =>
      (controls().props("filters") as ListingFilter[]).find(
        (filter) => filter.id === "required_source",
      ) as ListingChoiceFilter | undefined;

    expect(sourceOptions(listing)).toBeUndefined();
    expect(sourceFilter()?.options.map((option) => option.label)).toEqual([
      "source_library",
      "Spotify",
      "Tidal",
    ]);
    expect(sourceFilter()?.selected).toBe("library");

    sourceFilter()?.select("tidal--1");
    await flushPromises();

    expect(loadItems).toHaveBeenLastCalledWith(
      expect.objectContaining({ provider: ["tidal--1"] }),
    );
    expect(sourceFilter()?.selected).toBe("tidal--1");
    // a required pick is no filter: it is not counted, and Clear all keeps it
    expect(controls().props("activeFilterCount")).toBe(0);
    controls().vm.$emit("clear-filters");
    await flushPromises();
    expect(sourceFilter()?.selected).toBe("tidal--1");
  });
  describe("with a default sort per source", () => {
    const releaseSortOptions: SortOptionInfo[] = [
      {
        field: SortField.SORT_NAME,
        supports_direction: true,
        default_direction: SortDirection.ASC,
        label_key: "sort_name",
      },
      {
        field: SortField.RELEASE_DATE,
        supports_direction: true,
        default_direction: SortDirection.DESC,
        label_key: "release_date",
      },
    ];
    const newestFirst = (provider: string[] | undefined) =>
      provider?.[0] === "library" ? undefined : "release_date:desc";

    beforeEach(() => {
      mockGetSortOptions.mockReset().mockResolvedValue(releaseSortOptions);
    });

    function mountSortedSourceListing(
      props: Partial<InstanceType<typeof ItemsListing>["$props"]> = {},
    ) {
      return mountSourceListing({
        sortListing: ListingType.ARTIST_ALBUMS,
        defaultSortBy: newestFirst,
        ...props,
      });
    }

    it("starts on the default sort of the source it opens on", async () => {
      const { loadItems } = mountSortedSourceListing({
        defaultProvider: "spotify--1",
      });
      await flushPromises();

      expect(loadItems).toHaveBeenLastCalledWith(
        expect.objectContaining({
          provider: ["spotify--1"],
          sortBy: "release_date:desc",
        }),
      );
    });

    it("falls back to the first sort option where the page has no default", async () => {
      const { loadItems } = mountSortedSourceListing();
      await flushPromises();

      expect(loadItems).toHaveBeenLastCalledWith(
        expect.objectContaining({
          provider: ["library"],
          sortBy: "sort_name:asc",
        }),
      );
    });

    it("moves to the default sort of a newly picked source", async () => {
      const { listing, loadItems } = mountSortedSourceListing();
      await flushPromises();

      sourceOptions(listing)?.[1].action?.();
      await flushPromises();

      expect(loadItems).toHaveBeenLastCalledWith(
        expect.objectContaining({
          provider: ["spotify--1"],
          sortBy: "release_date:desc",
        }),
      );
    });

    it("keeps the sort the user picked on every source", async () => {
      store.currentUser = user({
        preferences: {
          "itemsListing.artistalbums.artistalbums": {
            sortBy: "sort_name:desc",
          },
        },
      });
      const { listing, loadItems } = mountSortedSourceListing({
        defaultProvider: "spotify--1",
      });
      await flushPromises();

      expect(loadItems).toHaveBeenLastCalledWith(
        expect.objectContaining({ sortBy: "sort_name:desc" }),
      );

      sourceOptions(listing)?.[0].action?.();
      await flushPromises();

      expect(loadItems).toHaveBeenLastCalledWith(
        expect.objectContaining({
          provider: ["library"],
          sortBy: "sort_name:desc",
        }),
      );
    });
  });
});

describe("ItemsListing carried album types", () => {
  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset();
    mockSubscribe.mockImplementation(events.subscribe);
    clearListingVisits();
    store.currentUser = undefined;
    mockSetItemsListingPreference.mockClear();
  });

  /** Mounts a listing whose album type filter offers albums, EPs and live. */
  function mountAlbumTypeListing(
    props: Partial<InstanceType<typeof ItemsListing>["$props"]> = {},
  ) {
    const loadItems = vi.fn().mockResolvedValue([]);
    const listing = mountListingRaw({
      itemtype: "artistalbums",
      path: "artistalbums",
      loadPagedData: loadItems,
      showAlbumTypeFilter: true,
      albumTypeFilterOptions: ["album", "ep", "live"],
      ...props,
    });
    return { listing, loadItems };
  }

  function albumTypeOptions(listing: ReturnType<typeof mountListingRaw>) {
    const items = listing
      .findComponent({ name: "Toolbar" })
      .props("menuItems") as {
      label?: string;
      subItems?: { label?: string; selected?: boolean; action?: () => void }[];
    }[];
    return items.find((item) => item.label === "tooltip.album_type")?.subItems;
  }

  function selectedAlbumTypes(listing: ReturnType<typeof mountListingRaw>) {
    return albumTypeOptions(listing)
      ?.filter((option) => option.selected)
      .map((option) => option.label);
  }

  // a "view all" link can name the types its shelf was showing, and the
  // listing opens on them even when the user saved other types here before
  it("opens on album types carried in by a link, over the saved filter", async () => {
    signInWithSavedSettings({ albumType: ["ep"] });
    const { listing, loadItems } = mountAlbumTypeListing({
      albumTypeOverride: ["album", "live"],
    });
    await flushPromises();

    expect(selectedAlbumTypes(listing)).toEqual([
      "album_type.album",
      "album_type.live",
    ]);
    // a single load, straight with the carried types
    expect(loadItems).toHaveBeenCalledTimes(1);
    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ albumType: ["album", "live"] }),
    );
    // the saved filter is the user's own and stays as it was
    expect(mockSetItemsListingPreference).not.toHaveBeenCalled();
  });

  it("stays on the carried album types when another setting is saved", async () => {
    signInWithSavedSettings({ albumType: ["ep"] });
    const { listing, loadItems } = mountAlbumTypeListing({
      albumTypeOverride: ["album"],
    });
    await flushPromises();
    loadItems.mockClear();

    // every save hands the listing its saved settings again, saved album
    // types included
    signInWithSavedSettings({ albumType: ["ep"], viewMode: "list" });
    await flushPromises();

    expect(selectedAlbumTypes(listing)).toEqual(["album_type.album"]);
    expect(loadItems).not.toHaveBeenCalled();
  });

  it("hands over to the album types the user picks", async () => {
    signInWithSavedSettings({ albumType: ["ep"] });
    const { listing, loadItems } = mountAlbumTypeListing({
      albumTypeOverride: ["album"],
    });
    await flushPromises();

    albumTypeOptions(listing)
      ?.find((option) => option.label === "album_type.live")
      ?.action?.();
    await flushPromises();

    expect(mockSetItemsListingPreference).toHaveBeenCalledWith(
      "artistalbums",
      "artistalbums",
      "albumType",
      ["album", "live"],
    );
    expect(loadItems).toHaveBeenLastCalledWith(
      expect.objectContaining({ albumType: ["album", "live"] }),
    );

    // from here on the saved pick is what comes back, not the link's types
    signInWithSavedSettings({ albumType: ["live"] });
    await flushPromises();

    expect(selectedAlbumTypes(listing)).toEqual(["album_type.live"]);
  });

  it("keeps the saved filter when no carried album type is offered", async () => {
    signInWithSavedSettings({ albumType: ["ep"] });
    const { listing } = mountAlbumTypeListing({
      albumTypeOverride: ["soundtrack"],
    });
    await flushPromises();

    expect(selectedAlbumTypes(listing)).toEqual(["album_type.ep"]);
  });
});

describe("ItemsListing favorite updates", () => {
  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset();
    mockSubscribe.mockImplementation(events.subscribe);
    clearListingVisits();
    // the event only reaches the screen when it belongs to the signed-in user
    store.currentUser = user();
  });

  afterEach(() => {
    store.currentUser = undefined;
  });

  /** The handler the listing registered for the user's own favorite changes. */
  function favoriteUpdateHandler() {
    const call = mockSubscribe.mock.calls.find(
      ([type]) => type === EventType.FAVORITE_UPDATED,
    );
    expect(call, "the listing listens for the favorite updates").toBeDefined();
    return call![1] as (evt: EventMessage) => void;
  }

  // a playlist can list the same track twice, and both rows show the state
  it("shows the state on every row that holds the item", async () => {
    const listing = mountListingRaw({
      loadPagedData: vi
        .fn()
        .mockResolvedValue([
          track({ item_id: "1", position: 0 }),
          track({ item_id: "1", position: 1 }),
          track({ item_id: "2" }),
        ]),
    });
    await flushPromises();

    favoriteUpdateHandler()({
      event: EventType.FAVORITE_UPDATED,
      object_id: "library://track/1",
      data: {
        uri: "library://track/1",
        media_type: MediaType.TRACK,
        item_id: "1",
        favorite: true,
        user_id: user().user_id,
      },
    } as EventMessage);

    expect(rows(listing).map((item) => item.favorite)).toEqual([
      true,
      true,
      null,
    ]);
  });
});

describe("ItemsListing played state updates", () => {
  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset().mockResolvedValue([]);
    mockSubscribeMulti.mockReset().mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset().mockImplementation(events.subscribe);
    store.prevState = undefined;
    store.currentUser = user();
  });

  afterEach(() => {
    store.currentUser = undefined;
  });

  it.each([
    { whose: "the user", userid: user().user_id, played: [true, false] },
    { whose: "every user", userid: null, played: [true, false] },
    { whose: "another user", userid: "other", played: [false, false] },
  ])("follows a change for $whose", async ({ userid, played }) => {
    const listing = mountListingRaw({
      loadPagedData: vi
        .fn()
        .mockResolvedValue([
          podcastEpisode({ item_id: "1" }),
          podcastEpisode({ item_id: "2" }),
        ]),
    });
    await flushPromises();

    const event = {
      event: EventType.PLAYLOG_UPDATED,
      object_id: "library://podcast_episode/1",
      data: {
        uri: "library://podcast_episode/1",
        media_type: MediaType.PODCAST_EPISODE,
        fully_played: true,
        seconds_played: 0,
        userid,
      },
    };
    for (const [types, handler] of mockSubscribeMulti.mock.calls) {
      if (types.includes(event.event)) handler(event);
    }

    expect(
      rows(listing).map(
        (item) => (item as MediaItemType as PodcastEpisode).fully_played,
      ),
    ).toEqual(played);
  });
});

describe("ItemsListing empty-state source shortcuts", () => {
  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    clearListingVisits();
    for (const key of Object.keys(api.providers)) delete api.providers[key];
    api.providers["spotify--1"] = {
      instance_id: "spotify--1",
      name: "Spotify",
      domain: "spotify",
    } as ProviderInstance;
  });

  /** Mounts an empty library-scoped listing with its empty state rendered. */
  function mountEmptyListing(
    props: Partial<InstanceType<typeof ItemsListing>["$props"]> = {},
  ) {
    const loadItems = vi.fn().mockResolvedValue([]);
    const listing = mount(ItemsListing, {
      props: {
        itemtype: "artistalbums",
        path: "artistalbums",
        loadPagedData: loadItems,
        providerFilterOptions: ["spotify--1"],
        requireProviderSelection: true,
        libraryFilterOption: true,
        ...props,
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: {
          Tabs: true,
          TabsList: true,
          TabsTrigger: true,
        },
      },
    });
    return { listing, loadItems };
  }

  function shortcut(listing: ReturnType<typeof mountEmptyListing>["listing"]) {
    return listing
      .findAll("button")
      .find((button) => button.text().includes("show_results_on"));
  }

  it("offers a provider shortcut when the empty listing is on the library", async () => {
    const { listing } = mountEmptyListing();
    await flushPromises();

    expect(shortcut(listing)).toBeDefined();
  });

  it("switches the filter to that provider when the shortcut is used", async () => {
    const { listing, loadItems } = mountEmptyListing();
    await flushPromises();
    loadItems.mockClear();

    await shortcut(listing)!.trigger("click");
    await flushPromises();

    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ provider: ["spotify--1"] }),
    );
  });

  it("offers no shortcut once a provider source is selected", async () => {
    const { listing } = mountEmptyListing({ defaultProvider: "spotify--1" });
    await flushPromises();

    expect(shortcut(listing)).toBeUndefined();
  });

  it("offers no shortcut for a listing that does not offer the library", async () => {
    const { listing } = mountEmptyListing({
      itemtype: "tracks",
      path: "librarytracks",
      libraryFilterOption: false,
      requireProviderSelection: false,
      providerFilterOptions: undefined,
    });
    await flushPromises();

    expect(shortcut(listing)).toBeUndefined();
  });
});

describe("ItemsListing restore state", () => {
  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    clearListingVisits();
    store.currentUser = undefined;
    routerHistoryState.forward = null;
    routerHistoryState.position = 0;
    for (const key of Object.keys(api.providers)) delete api.providers[key];
    api.providers["spotify--1"] = {
      instance_id: "spotify--1",
      name: "Spotify",
      domain: "spotify",
    } as ProviderInstance;
    api.providers["tidal--1"] = {
      instance_id: "tidal--1",
      name: "Tidal",
      domain: "tidal",
    } as ProviderInstance;
  });

  type Props = InstanceType<typeof ItemsListing>["$props"];
  type LoadPagedData = NonNullable<Props["loadPagedData"]>;
  type LoadItemsFn = LoadPagedData;

  // an artist's albums are listed from the library or from one provider
  const sourceSelection: Partial<Props> = {
    providerFilterOptions: ["spotify--1", "tidal--1"],
    requireProviderSelection: true,
    libraryFilterOption: true,
  };

  /** Mounts an artist-albums listing whose items come from the server page. */
  function mountArtistAlbums(
    parentItem: Props["parentItem"],
    loadPagedData: LoadPagedData,
    props: Partial<Props> = {},
  ) {
    return mountListingRaw({
      itemtype: "artistalbums",
      path: "artistalbums",
      restoreState: true,
      parentItem,
      loadPagedData,
      ...props,
    });
  }

  function shownItems(listing: ReturnType<typeof mountListingRaw>) {
    return (listing.vm as unknown as { pagedItems: { uri: string }[] })
      .pagedItems;
  }

  /** A server that has not answered yet, so only restored items can show. */
  const noAnswerYet = () =>
    vi.fn<LoadItemsFn>().mockReturnValue(new Promise(() => {}));

  /** Loads and closes a listing so its items land in the restore cache. */
  async function cacheArtistAlbums(
    parentItem: Props["parentItem"],
    cached: Album[],
    props: Partial<Props> = {},
  ) {
    const first = mountArtistAlbums(
      parentItem,
      vi.fn<LoadPagedData>().mockResolvedValue(cached),
      props,
    );
    await flushPromises();
    first.unmount();
  }

  it("restores the cached items when the same parent is reopened", async () => {
    const parent = artist({ item_id: "1" });
    const cached = album({ item_id: "a1" });
    await cacheArtistAlbums(parent, [cached]);

    const listing = mountArtistAlbums(parent, noAnswerYet());
    await flushPromises();

    expect(shownItems(listing).map((item) => item.uri)).toEqual([cached.uri]);
  });

  it("reloads instead of showing another artist's cached albums", async () => {
    await cacheArtistAlbums(artist({ item_id: "1" }), [
      album({ item_id: "a1" }),
    ]);

    const nextAlbum = album({ item_id: "a2" });
    const loadItems = vi.fn<LoadItemsFn>().mockResolvedValue([nextAlbum]);
    const listing = mountArtistAlbums(artist({ item_id: "2" }), loadItems);
    await flushPromises();

    // the shared "artistalbums" path must not carry the first artist's albums over
    expect(loadItems).toHaveBeenCalled();
    expect(shownItems(listing).map((item) => item.uri)).toEqual([
      nextAlbum.uri,
    ]);
  });

  it("restores a parentless listing (e.g. a library page)", async () => {
    const cached = album({ item_id: "a1" });
    await cacheArtistAlbums(undefined, [cached]);

    const listing = mountArtistAlbums(undefined, noAnswerYet());
    await flushPromises();

    // a listing with no parent still matches itself and restores its items
    expect(shownItems(listing).map((item) => item.uri)).toEqual([cached.uri]);
  });

  // a "view all" link that names a source outranks what the last visit to
  // this artist's albums left behind
  it("loads from a carried source instead of restoring another source's albums", async () => {
    const parent = artist({ item_id: "1" });
    await cacheArtistAlbums(parent, [album({ item_id: "a1" })], {
      ...sourceSelection,
      defaultProvider: "tidal--1",
    });

    const fromLink = album({ item_id: "a2" });
    const loadItems = vi.fn<LoadItemsFn>().mockResolvedValue([fromLink]);
    const listing = mountArtistAlbums(parent, loadItems, {
      ...sourceSelection,
      providerOverride: "spotify--1",
    });
    await flushPromises();

    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ provider: ["spotify--1"] }),
    );
    expect(shownItems(listing).map((item) => item.uri)).toEqual([fromLink.uri]);
  });

  // a visit on a carried-in source is one to go back to, not one to land on
  // again from elsewhere: reached anew, the listing starts over on the saved
  // filter
  it("starts over on the saved filter when a carried visit is reached anew", async () => {
    signInWithSavedSettings({ providerFilter: ["tidal--1"] });
    const parent = artist({ item_id: "1" });
    await cacheArtistAlbums(parent, [album({ item_id: "a1" })], {
      ...sourceSelection,
      providerOverride: "spotify--1",
    });

    const pinned = album({ item_id: "a2" });
    const loadItems = vi.fn<LoadItemsFn>().mockResolvedValue([pinned]);
    const listing = mountArtistAlbums(parent, loadItems, sourceSelection);
    await flushPromises();

    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ provider: ["tidal--1"] }),
    );
    expect(shownItems(listing).map((item) => item.uri)).toEqual([pinned.uri]);
  });

  it("goes back to a carried visit", async () => {
    signInWithSavedSettings({ providerFilter: ["tidal--1"] });
    const parent = artist({ item_id: "1" });
    const cached = album({ item_id: "a1" });
    await cacheArtistAlbums(parent, [cached], {
      ...sourceSelection,
      providerOverride: "spotify--1",
    });

    routerHistoryState.forward = "/albums/library/a1";
    const loadItems = noAnswerYet();
    const listing = mountArtistAlbums(parent, loadItems, sourceSelection);
    await flushPromises();

    expect(loadItems).toHaveBeenCalledOnce();
    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ provider: ["spotify--1"] }),
    );
    expect(shownItems(listing).map((item) => item.uri)).toEqual([cached.uri]);
  });

  // a restored visit shows before anything loads, so the page hears from the
  // listing which source it is on
  it("tells the page which source a restored visit is on", async () => {
    const parent = artist({ item_id: "1" });
    await cacheArtistAlbums(parent, [album({ item_id: "a1" })], {
      ...sourceSelection,
      defaultProvider: "spotify--1",
    });

    const listing = mountArtistAlbums(
      parent,
      vi.fn<LoadItemsFn>().mockResolvedValue([]),
      sourceSelection,
    );
    await flushPromises();

    expect(listing.emitted("provider-change")?.at(-1)).toEqual([
      ["spotify--1"],
    ]);
  });

  // a "view all" link that names album types outranks what the last visit to
  // this listing left behind
  it("loads the carried album types instead of restoring other types' albums", async () => {
    const parent = artist({ item_id: "1" });
    await cacheArtistAlbums(parent, [album({ item_id: "a1" })], {
      showAlbumTypeFilter: true,
    });

    const fromLink = album({ item_id: "a2" });
    const loadItems = vi.fn<LoadItemsFn>().mockResolvedValue([fromLink]);
    const listing = mountArtistAlbums(parent, loadItems, {
      showAlbumTypeFilter: true,
      albumTypeOverride: ["live"],
    });
    await flushPromises();

    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ albumType: ["live"] }),
    );
    expect(shownItems(listing).map((item) => item.uri)).toEqual([fromLink.uri]);
  });

  it("starts over on the saved filter when a visit on carried album types is reached anew", async () => {
    signInWithSavedSettings({ albumType: ["ep"] });
    const parent = artist({ item_id: "1" });
    await cacheArtistAlbums(parent, [album({ item_id: "a1" })], {
      showAlbumTypeFilter: true,
      albumTypeOverride: ["live"],
    });

    const saved = album({ item_id: "a2" });
    const loadItems = vi.fn<LoadItemsFn>().mockResolvedValue([saved]);
    const listing = mountArtistAlbums(parent, loadItems, {
      showAlbumTypeFilter: true,
    });
    await flushPromises();

    expect(loadItems).toHaveBeenCalledWith(
      expect.objectContaining({ albumType: ["ep"] }),
    );
    expect(shownItems(listing).map((item) => item.uri)).toEqual([saved.uri]);
  });

  it("restores the cached albums when they came from the carried source", async () => {
    const parent = artist({ item_id: "1" });
    const cached = album({ item_id: "a1" });
    await cacheArtistAlbums(parent, [cached], {
      ...sourceSelection,
      defaultProvider: "spotify--1",
    });

    const listing = mountArtistAlbums(parent, noAnswerYet(), {
      ...sourceSelection,
      providerOverride: "spotify--1",
    });
    await flushPromises();

    expect(shownItems(listing).map((item) => item.uri)).toEqual([cached.uri]);
  });

  it("shows what changed while the user was away", async () => {
    await cacheArtistAlbums(undefined, [
      album({ item_id: "a1", name: "Old name" }),
      album({ item_id: "a2" }),
    ]);

    // one album was renamed and the other one removed
    const renamed = album({ item_id: "a1", name: "New name" });
    const listing = mountArtistAlbums(
      undefined,
      vi.fn<LoadItemsFn>().mockResolvedValue([renamed]),
    );
    await flushPromises();

    expect(shownItems(listing)).toEqual([renamed]);
  });

  it("keeps the restored items when they can't be read again", async () => {
    const cached = album({ item_id: "a1" });
    await cacheArtistAlbums(undefined, [cached]);

    const loadItems = vi
      .fn<LoadItemsFn>()
      .mockRejectedValue(new Error("connection lost"));
    const listing = mountArtistAlbums(undefined, loadItems);
    await flushPromises();

    expect(loadItems).toHaveBeenCalledOnce();
    expect(shownItems(listing)).toEqual([cached]);
  });

  it("keeps what is selected while the restored items are read again", async () => {
    await cacheArtistAlbums(undefined, [album({ item_id: "a1" })]);

    let answer!: (items: Album[]) => void;
    const listing = mountArtistAlbums(
      undefined,
      vi
        .fn<LoadItemsFn>()
        .mockReturnValue(new Promise<Album[]>((resolve) => (answer = resolve))),
    );
    await flushPromises();
    const state = listing.vm as unknown as {
      pagedItems: Album[];
      selectedItems: Album[];
    };
    state.selectedItems = [state.pagedItems[0]];
    answer([album({ item_id: "a0" }), album({ item_id: "a1" })]);
    await flushPromises();

    expect(state.pagedItems).toHaveLength(2);
    expect(state.selectedItems).toHaveLength(1);
    expect(state.selectedItems[0]).toBe(state.pagedItems[1]);
  });

  it("scrolls back to where the listing was left", async () => {
    const page = document.createElement("div");
    page.className = "content-section";
    document.body.append(page);
    onTestFinished(() => page.remove());
    page.scrollTop = 1200;
    await cacheArtistAlbums(undefined, [album({ item_id: "a1" })]);
    page.scrollTop = 0;
    vi.mocked(scrollElement).mockClear();

    mountArtistAlbums(undefined, noAnswerYet());
    await flushPromises();

    expect(scrollElement).toHaveBeenCalledOnce();
    expect(vi.mocked(scrollElement).mock.calls[0].slice(0, 2)).toEqual([
      page,
      1200,
    ]);
  });

  it("offers a refresh when its parent changes, not when it first loads", async () => {
    const offersRefresh = (listing: ReturnType<typeof mountListingRaw>) =>
      listing
        .findComponent({ name: "Toolbar" })
        .props("menuItems")
        .some(
          (item: { label?: string }) =>
            item.label === "tooltip.refresh_new_content",
        );
    const listing = mountArtistAlbums(
      undefined,
      vi.fn<LoadPagedData>().mockResolvedValue([album()]),
    );
    await flushPromises();

    await listing.setProps({ parentItem: artist({ item_id: "1" }) });
    expect(offersRefresh(listing)).toBe(false);

    await listing.setProps({
      parentItem: artist({ item_id: "1", name: "Renamed" }),
    });
    expect(offersRefresh(listing)).toBe(true);
  });

  it("leaves the scroll position to the page with restoreState back", async () => {
    const page = document.createElement("div");
    page.className = "content-section";
    document.body.append(page);
    onTestFinished(() => page.remove());
    const back: Partial<Props> = { restoreState: "back" };
    const cached = album({ item_id: "a1" });
    await cacheArtistAlbums(undefined, [cached], back);
    routerHistoryState.forward = "/album";
    vi.mocked(scrollElement).mockClear();

    const listing = mountArtistAlbums(undefined, noAnswerYet(), back);
    await flushPromises();

    expect(shownItems(listing)).toEqual([cached]);
    expect(scrollElement).not.toHaveBeenCalled();
  });

  it("comes back to the rows that were in when it was left during a page load", async () => {
    const first = album({ item_id: "a1" });
    const second = album({ item_id: "a2" });
    let answer!: (items: Album[]) => void;
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockResolvedValueOnce([first])
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    // a full page, so there is a next one to scroll to
    const props = { limit: 1 };
    const left = mountArtistAlbums(undefined, loadPagedData, props);
    await flushPromises();
    await scrollToEnd();
    expect(loadPagedData).toHaveBeenCalledTimes(2);
    left.unmount();
    answer([second]);
    await flushPromises();

    const reread = noAnswerYet();
    const back = mountArtistAlbums(undefined, reread, props);
    await flushPromises();

    expect(shownItems(back)).toEqual([first]);
    // the next page still follows on from the rows that are shown
    expect(reread).toHaveBeenCalledWith(
      expect.objectContaining({ offset: 0, limit: 1 }),
    );
  });

  it("comes back to the rows of a saved search without loading it first", async () => {
    store.currentUser = user({
      preferences: { "itemsListing.librarytracks.tracks": { search: "live" } },
    });
    mockGetSortOptions.mockReset().mockResolvedValue([]);
    const found = track({ item_id: "found" });
    const props = {
      restoreState: true,
      sortListing: ListingType.LIBRARY_TRACKS,
    };
    const first = mountListingRaw({
      ...props,
      loadPagedData: vi.fn<LoadPagedData>().mockResolvedValue([found]),
    });
    await flushPromises();
    first.unmount();

    const loadPagedData = noAnswerYet();
    const back = mountListingRaw({ ...props, loadPagedData });
    await flushPromises();

    expect(shownItems(back)).toEqual([found]);
    // only to read the restored rows again
    expect(loadPagedData).toHaveBeenCalledOnce();
  });

  it("comes back to a tab's rows when the tabs are only known later", async () => {
    const author = artist({ item_id: "author" });
    const books = vi
      .fn<LoadPagedData>()
      .mockResolvedValue([album({ item_id: "book" })]);
    const authors = vi.fn<LoadPagedData>().mockResolvedValue([author]);
    const tabs = [
      { id: "book", label: "books", loadPagedData: books },
      { id: "author", label: "authors", loadPagedData: authors },
    ];
    const props = {
      itemtype: "audiobooks",
      path: "libraryaudiobooks",
      restoreState: true,
      loadPagedData: books,
    };
    const first = mountListingRaw({ ...props, toolBarTabs: tabs });
    await flushPromises();
    first
      .findComponent({ name: "Tabs" })
      .vm.$emit("update:modelValue", "author");
    await flushPromises();
    expect(shownItems(first)).toEqual([author]);
    first.unmount();
    books.mockClear();
    authors.mockClear();

    const back = mountListingRaw(props);
    await flushPromises();
    expect(shownItems(back)).toEqual([author]);
    await back.setProps({ toolBarTabs: tabs });
    await flushPromises();

    expect(shownItems(back)).toEqual([author]);
    // read again as authors, never as books
    expect(authors).toHaveBeenCalledOnce();
    expect(books).not.toHaveBeenCalled();
  });

  describe("on the way back through several listings", () => {
    /** Opens a browse folder holding one track, at this place in history. */
    async function openFolder(
      name: string,
      position: number,
      props: Partial<Props> = {},
    ) {
      routerHistoryState.position = position;
      const listing = mountListingRaw({
        itemtype: "browse",
        path: `filesystem://${name}`,
        restoreState: "back",
        showSearchButton: true,
        loadPagedData: vi
          .fn<LoadPagedData>()
          .mockResolvedValue([track({ item_id: name })]),
        ...props,
      });
      await flushPromises();
      return listing;
    }

    it("shows each folder the way it was left", async () => {
      (await openFolder("Rock", 1)).unmount();
      (await openFolder("Rock/Classic", 2)).unmount();
      (await openFolder("Rock/Classic/Live", 3)).unmount();

      routerHistoryState.forward = "/browse";
      const classic = await openFolder("Rock/Classic", 2, {
        loadPagedData: noAnswerYet(),
      });
      expect(shownItems(classic)).toEqual([track({ item_id: "Rock/Classic" })]);
      classic.unmount();
      const rock = await openFolder("Rock", 1, {
        loadPagedData: noAnswerYet(),
      });
      expect(shownItems(rock)).toEqual([track({ item_id: "Rock" })]);
    });

    it("starts a folder over when it is opened anew", async () => {
      (await openFolder("Rock", 1)).unmount();

      const again = await openFolder("Rock", 2, {
        loadPagedData: noAnswerYet(),
      });

      expect(shownItems(again)).toEqual([]);
    });
  });
});

describe("ItemsListing server ordering", () => {
  it("preserves the order returned by the paged loader", async () => {
    const listing = mountListingRaw({
      itemtype: "playlisttracks",
      path: "playlist.1.library",
      loadPagedData: vi
        .fn()
        .mockResolvedValue([
          track({ item_id: "2", name: "Book 2" }),
          track({ item_id: "1", name: "Book 1" }),
        ]),
    });
    await flushPromises();

    expect(rows(listing).map((item) => item.name)).toEqual([
      "Book 2",
      "Book 1",
    ]);
  });
});

/** Mounts a listing of `total` items and asks it to select them all. */
async function selectAll(total: number) {
  const listing = mountListingRaw({
    allowKeyHooks: true,
    total,
    loadPagedData: vi.fn().mockResolvedValue([track({ item_id: "1" })]),
  });
  await flushPromises();

  document.dispatchEvent(
    new KeyboardEvent("keydown", { key: "a", ctrlKey: true }),
  );
  await flushPromises();
  return listing;
}

function selection(listing: ReturnType<typeof mountListingRaw>) {
  return (listing.vm as unknown as { selectedItems: Track[] }).selectedItems;
}

function rows(listing: ReturnType<typeof mountListingRaw>) {
  return (listing.vm as unknown as { pagedItems: Track[] }).pagedItems;
}

function confirmationRequest() {
  // the emitter types its payload per event, which a call list cannot express
  const calls = vi.mocked(eventbus.emit).mock.calls as unknown as [
    string,
    DeleteConfirmationDialogEvent,
  ][];
  return calls.find(([event]) => event === "deleteConfirmationDialog")?.[1];
}

describe("ItemsListing server sort options", () => {
  const sortOptions: SortOptionInfo[] = [
    {
      field: SortField.SORT_NAME,
      supports_direction: true,
      default_direction: SortDirection.ASC,
      label_key: "sort_name",
    },
    {
      field: SortField.TIMESTAMP_ADDED,
      supports_direction: true,
      default_direction: SortDirection.DESC,
      label_key: "timestamp_added",
    },
    {
      field: SortField.NAME,
      supports_direction: true,
      default_direction: SortDirection.ASC,
      label_key: "name",
    },
    {
      field: SortField.PLAY_COUNT,
      supports_direction: true,
      default_direction: SortDirection.DESC,
      label_key: "play_count",
    },
    {
      field: SortField.DURATION,
      supports_direction: true,
      default_direction: SortDirection.ASC,
      label_key: "duration",
    },
    {
      field: SortField.RANDOM,
      supports_direction: false,
      default_direction: null,
      label_key: "random",
    },
    {
      field: SortField.RANDOM_PLAY_COUNT,
      supports_direction: false,
      default_direction: null,
      label_key: "random_play_count",
    },
  ];

  beforeEach(() => {
    mockGetLibraryGenres.mockReset().mockResolvedValue([]);
    mockGetSortOptions.mockReset().mockResolvedValue(sortOptions);
    mockToastError.mockReset();
    mockSubscribeMulti.mockReset().mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset().mockImplementation(events.subscribe);
    mockSetItemsListingPreference.mockReset();
    store.currentUser = undefined;
    clearListingVisits();
    store.mobileLayout = false;
  });

  it("shows server random options, migrates saved sorts, and toggles quick sorts", async () => {
    store.currentUser = user({
      preferences: {
        "itemsListing.librarytracks.tracks": { sortBy: "name_desc" },
      },
    });
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = mountListingRaw({
      itemtype: "tracks",
      path: "librarytracks",
      sortListing: ListingType.LIBRARY_TRACKS,
      loadPagedData,
      showGenreFilter: false,
    });
    await flushPromises();

    expect(mockGetSortOptions).toHaveBeenCalledWith(ListingType.LIBRARY_TRACKS);
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: "name:desc" }),
    );
    const sortControls = listing.findComponent(LibrarySortControls);
    const visibleFields = (
      sortControls.props("options") as SortOptionInfo[]
    ).map((option) => option.field);
    expect(visibleFields).toContain(SortField.RANDOM);
    expect(visibleFields).toContain(SortField.RANDOM_PLAY_COUNT);

    const sortMenu = listing.findComponent(LibrarySortControls);
    await sortMenu.find("button").trigger("click");
    await flushPromises();
    expect(
      document.body.querySelectorAll('[role="menuitemradio"]'),
    ).toHaveLength(sortOptions.length + 2);
    expect(
      document.body.querySelectorAll(
        '[role="menuitemradio"][aria-checked="true"]',
      ),
    ).toHaveLength(2);
    expect(
      document.body.querySelectorAll(
        '[role="menuitemradio"][aria-checked="true"] svg.lucide-check',
      ),
    ).toHaveLength(2);

    const playCountChip = listing
      .findAll("button")
      .find((button) => button.text().includes("sort.play_count"));
    expect(playCountChip).toBeDefined();
    await playCountChip?.trigger("click");
    await flushPromises();
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: "play_count:desc" }),
    );

    await playCountChip?.trigger("click");
    await flushPromises();
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: "play_count:asc" }),
    );
  });

  it("does not cache a visit while a sort change is queued during a reload", async () => {
    let resolveReload!: (items: Track[]) => void;
    const reloadedTrack = track({ item_id: "fresh-order" });
    const loadPagedData = vi
      .fn()
      .mockResolvedValueOnce([track({ item_id: "old-order" })])
      .mockImplementationOnce(
        () =>
          new Promise<Track[]>((resolve) => {
            resolveReload = resolve;
          }),
      )
      .mockResolvedValueOnce([reloadedTrack]);
    const props = {
      sortListing: ListingType.LIBRARY_TRACKS,
      loadPagedData,
      showGenreFilter: false,
      restoreState: true,
    };
    const listing = mountListingRaw(props);
    await flushPromises();
    const pendingReload = listing.vm.reload();
    const playCountChip = listing
      .findAll("button")
      .find((button) => button.text().includes("sort.play_count"));
    await playCountChip!.trigger("click");
    await flushPromises();
    listing.unmount();

    store.currentUser = user({
      preferences: {
        "itemsListing.librarytracks.tracks": { sortBy: "play_count:desc" },
      },
    });
    const restored = mountListingRaw(props);
    await flushPromises();
    expect(loadPagedData).toHaveBeenCalledTimes(3);
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        offset: 0,
        sortField: SortField.PLAY_COUNT,
      }),
    );
    expect(rows(restored)).toEqual([reloadedTrack]);

    resolveReload([track({ item_id: "late-old-order" })]);
    await pendingReload;
    expect(rows(restored)).toEqual([reloadedTrack]);
  });

  it("does not cache old rows after a favorites reload fails", async () => {
    const favoriteTrack = track({ item_id: "liked-track", favorite: true });
    const loadPagedData = vi
      .fn()
      .mockResolvedValueOnce([track({ favorite: false })])
      .mockRejectedValueOnce(new Error("favorites failed"))
      .mockResolvedValueOnce([favoriteTrack]);
    const props = {
      sortListing: ListingType.LIBRARY_TRACKS,
      loadPagedData,
      showGenreFilter: false,
      restoreState: true,
    };
    const listing = mountListingRaw(props);
    await flushPromises();
    const menuItems = listing
      .findComponent({ name: "Toolbar" })
      .props("menuItems") as {
      label?: string;
      action?: () => void;
    }[];
    menuItems.find((item) => item.label === "tooltip.filter_favorites")!
      .action!();
    await flushPromises();
    listing.unmount();

    store.currentUser = user({
      preferences: {
        "itemsListing.librarytracks.tracks": { favoriteFilter: true },
      },
    });
    const restored = mountListingRaw(props);
    await flushPromises();
    expect(loadPagedData).toHaveBeenCalledTimes(3);
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        offset: 0,
        favoritesOnly: true,
      }),
    );
    expect(rows(restored)).toEqual([favoriteTrack]);
  });

  it("reloads instead of restoring rows from a failed sort", async () => {
    const reloadedTrack = track({ item_id: "play-count-first" });
    const loadPagedData = vi
      .fn()
      .mockResolvedValueOnce([track({ item_id: "track-1" })])
      .mockRejectedValueOnce(new Error("sort failed"))
      .mockResolvedValueOnce([reloadedTrack]);
    store.currentUser = user({
      preferences: {
        "itemsListing.librarytracks.tracks": { viewMode: "panel" },
      },
    });
    const props = {
      itemtype: "tracks",
      path: "librarytracks",
      sortListing: ListingType.LIBRARY_TRACKS,
      loadPagedData,
      showGenreFilter: false,
      restoreState: true,
    };
    const listing = mountListingRaw(props);
    await flushPromises();
    const playCountChip = listing
      .findAll("button")
      .find((button) => button.text().includes("sort.play_count"));
    await playCountChip!.trigger("click");
    await flushPromises();

    const expectDisplayedSort = (
      wrapper: ReturnType<typeof mountListingRaw>,
      field = SortField.SORT_NAME,
      direction = SortDirection.ASC,
    ) => {
      const playback = wrapper.vm as unknown as {
        sortField: SortField;
        sortDirection: SortDirection;
      };
      expect(playback.sortField).toBe(field);
      expect(playback.sortDirection).toBe(direction);
      const row = wrapper.findComponent({ name: "PanelviewItem" });
      expect(row.attributes("sort-field")).toBe(field);
      expect(row.attributes("sort-direction")).toBe(direction);
    };
    expectDisplayedSort(listing);
    listing.unmount();

    store.currentUser = user({
      preferences: {
        "itemsListing.librarytracks.tracks": {
          viewMode: "panel",
          sortBy: "play_count:desc",
        },
      },
    });
    const restored = mountListingRaw(props);
    await flushPromises();
    expect(loadPagedData).toHaveBeenCalledTimes(3);
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        offset: 0,
        sortField: SortField.PLAY_COUNT,
        sortDirection: SortDirection.DESC,
      }),
    );
    expect(rows(restored)).toEqual([reloadedTrack]);
    expectDisplayedSort(restored, SortField.PLAY_COUNT, SortDirection.DESC);
  });

  it("reloads the selected chip sort after a pending first page finishes", async () => {
    let resolveFirstPage!: (items: Track[]) => void;
    const firstPage = new Promise<Track[]>((resolve) => {
      resolveFirstPage = resolve;
    });
    const loadPagedData = vi
      .fn()
      .mockReturnValueOnce(firstPage)
      .mockResolvedValue([]);
    const listing = mountListingRaw({
      sortListing: ListingType.LIBRARY_TRACKS,
      loadPagedData,
      showGenreFilter: false,
    });
    await flushPromises();

    const playCountChip = listing
      .findAll("button")
      .find((button) => button.text().includes("sort.play_count"));
    expect(playCountChip).toBeDefined();
    expect(playCountChip?.attributes("disabled")).toBeUndefined();
    await playCountChip!.trigger("click");
    await flushPromises();
    expect(loadPagedData).toHaveBeenCalledTimes(1);

    resolveFirstPage([]);
    await flushPromises();

    expect(loadPagedData).toHaveBeenCalledTimes(2);
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        offset: 0,
        sortField: SortField.PLAY_COUNT,
        sortDirection: SortDirection.DESC,
      }),
    );
  });

  it("defaults to the first server sort option when no preference is saved", async () => {
    const loadPagedData = vi.fn().mockResolvedValue([]);

    const listing = mountListingRaw({
      itemtype: "tracks",
      path: "librarytracks",
      sortListing: ListingType.LIBRARY_TRACKS,
      loadPagedData,
      showGenreFilter: false,
    });
    await flushPromises();

    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sortBy: "sort_name:asc",
        sortField: SortField.SORT_NAME,
        sortDirection: SortDirection.ASC,
      }),
    );
    expect(
      listing
        .find(".listing-sort-chips-row")
        .findAll('button[aria-pressed="true"]')
        .map((chip) => chip.text()),
    ).toEqual(["sort.sort_name"]);
  });

  it("keeps the desktop sort chip row stable while options load", async () => {
    let resolveSortOptions!: (options: SortOptionInfo[]) => void;
    mockGetSortOptions.mockReturnValue(
      new Promise<SortOptionInfo[]>((resolve) => {
        resolveSortOptions = resolve;
      }),
    );

    const listing = mountListingRaw({
      sortListing: ListingType.LIBRARY_TRACKS,
      showGenreFilter: false,
    });
    const chipsRow = listing.find(".listing-sort-chips-row");

    expect(chipsRow.exists()).toBe(true);
    expect(chipsRow.classes()).toContain("h-12");
    expect(chipsRow.findComponent(LibrarySortControls).exists()).toBe(false);

    resolveSortOptions(sortOptions);
    await flushPromises();

    expect(chipsRow.exists()).toBe(true);
    expect(chipsRow.findComponent(LibrarySortControls).props("mode")).toBe(
      "chips",
    );
  });

  it("leaves out the desktop sort chip row when no quick sort is offered", async () => {
    mockGetSortOptions.mockResolvedValue(
      sortOptions.filter((option) =>
        [SortField.NAME, SortField.DURATION].includes(option.field),
      ),
    );

    const listing = mountListingRaw({
      sortListing: ListingType.PODCAST_EPISODES,
      showGenreFilter: false,
    });
    expect(listing.find(".listing-sort-chips-row").exists()).toBe(true);
    await flushPromises();

    expect(listing.find(".listing-sort-chips-row").exists()).toBe(false);
    expect(listing.findComponent(LibrarySortControls).props("mode")).toBe(
      "menu",
    );
  });

  it("uses one toast ID when shared genre sort options fail in multiple listings", async () => {
    mockGetSortOptions.mockRejectedValue(new Error("request failed"));

    const listings = ["music", "podcasts", "audiobooks"].map((contentType) =>
      mountListingRaw({
        itemtype: "genres",
        path: `librarygenres.${contentType}`,
        sortListing: ListingType.LIBRARY_GENRES,
        showGenreFilter: false,
      }),
    );
    await flushPromises();

    expect(mockToastError).toHaveBeenCalledTimes(3);
    for (const call of mockToastError.mock.calls) {
      expect(call).toEqual([
        "settings.error_loading_sort_options",
        { id: "library-sort-options-error" },
      ]);
    }
    listings.forEach((listing) => listing.unmount());
  });

  it("preserves ascending semantics for unsuffixed legacy sort preferences", async () => {
    store.currentUser = user({
      preferences: {
        "itemsListing.librarytracks.tracks": { sortBy: "timestamp_added" },
      },
    });
    const loadPagedData = vi.fn().mockResolvedValue([]);

    mountListingRaw({
      itemtype: "tracks",
      path: "librarytracks",
      sortListing: ListingType.LIBRARY_TRACKS,
      loadPagedData,
      showGenreFilter: false,
    });
    await flushPromises();

    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: "timestamp_added:asc" }),
    );
    expect(mockSetItemsListingPreference).toHaveBeenCalledWith(
      "librarytracks",
      "tracks",
      "sortBy",
      "timestamp_added:asc",
    );
  });

  it("excludes sort fields not shared by audiobook author tabs", async () => {
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = mountListingRaw({
      itemtype: "audiobooks",
      path: "libraryaudiobooks",
      sortListing: ListingType.LIBRARY_AUDIOBOOKS,
      sortOptionExcludeFields: [SortField.DURATION],
      loadPagedData,
      showGenreFilter: false,
    });
    await flushPromises();

    const controls = listing.findComponent(LibrarySortControls);
    const options = controls.props("options") as SortOptionInfo[];
    expect(options.map((option) => option.field)).not.toContain(
      SortField.DURATION,
    );
  });

  it.each([
    { tabbed: false, firstLoad: "listing:0" },
    { tabbed: true, firstLoad: "books:0" },
  ])(
    "loads the first page while the sort options are still loading (tabbed: $tabbed)",
    async ({ tabbed, firstLoad }) => {
      let resolveSortOptions!: (options: SortOptionInfo[]) => void;
      mockGetSortOptions.mockReturnValue(
        new Promise<SortOptionInfo[]>((resolve) => {
          resolveSortOptions = resolve;
        }),
      );
      const loads: string[] = [];
      const pages: ((items: Track[]) => void)[] = [];
      const loader = (source: string) => (params: { offset: number }) => {
        loads.push(`${source}:${params.offset}`);
        return new Promise<Track[]>((resolve) => pages.push(resolve));
      };
      const listing = mountListingRaw({
        itemtype: "audiobooks",
        path: "libraryaudiobooks",
        sortListing: ListingType.LIBRARY_AUDIOBOOKS,
        loadPagedData: loader("listing"),
        toolBarTabs: tabbed
          ? [
              { id: "books", label: "books", loadPagedData: loader("books") },
              {
                id: "authors",
                label: "authors",
                loadPagedData: loader("authors"),
              },
            ]
          : undefined,
      });
      await flushPromises();
      await scrollToEnd();

      resolveSortOptions(sortOptions);
      await flushPromises();
      pages.forEach((resolve) => resolve([track()]));
      await flushPromises();

      expect(loads).toEqual([firstLoad]);
      expect(
        (listing.vm as unknown as { pagedItems: Track[] }).pagedItems,
      ).toHaveLength(1);
    },
  );

  it.each([undefined, null, "", "   ", "Act I", "<b>Act I</b>"])(
    "shows multi-disc headers with optional subtitle %s",
    async (subtitle) => {
      mockGetSortOptions.mockResolvedValueOnce([
        {
          field: SortField.TRACK_NUMBER,
          supports_direction: true,
          default_direction: SortDirection.ASC,
          label_key: "track_number",
        },
      ]);
      store.currentUser = user({
        preferences: {
          "itemsListing.albumtracks.albumtracks": { sortBy: "track_number" },
        },
      });
      const listing = mountListingRaw({
        itemtype: "albumtracks",
        path: "albumtracks",
        sortListing: ListingType.ALBUM_TRACKS,
        loadPagedData: vi.fn().mockResolvedValue([
          track({
            item_id: "disc-1",
            disc_number: 1,
            track_number: 1,
            disc_subtitle: subtitle,
          }),
          track({ item_id: "disc-2", disc_number: 2, track_number: 1 }),
        ]),
      });
      await flushPromises();

      expect(listing.findAll(".disc-header")).toHaveLength(2);
      expect(listing.findAll(".disc-header")[0].text()).toBe(
        subtitle?.trim() ? "disc_with_subtitle" : "disc",
      );
      expect(listing.findAll(".disc-header")[1].text()).toBe("disc");
      expect(listing.find(".disc-header b").exists()).toBe(false);
      // a long subtitle stays on one line, with the full text in the tooltip
      const label = listing.find(".disc-header span");
      expect(label.classes()).toContain("truncate");
      expect(label.attributes("title")).toBe(label.text());
    },
  );

  it("reloads with the normalized sort when options change during a request", async () => {
    store.currentUser = user({
      preferences: {
        "itemsListing.libraryaudiobooks.audiobooks": { sortBy: "duration:asc" },
      },
    });
    let resolveFirstPage!: (items: Track[]) => void;
    const firstPage = new Promise<Track[]>((resolve) => {
      resolveFirstPage = resolve;
    });
    const loadPagedData = vi
      .fn()
      .mockReturnValueOnce(firstPage)
      .mockResolvedValue([]);
    const listing = mountListingRaw({
      itemtype: "audiobooks",
      path: "libraryaudiobooks",
      sortListing: ListingType.LIBRARY_AUDIOBOOKS,
      loadPagedData,
      showGenreFilter: false,
    });

    await flushPromises();
    expect(loadPagedData).toHaveBeenCalledTimes(1);
    expect(
      listing
        .findComponent(LibrarySortControls)
        .find("button")
        .attributes("disabled"),
    ).toBeUndefined();
    expect(loadPagedData).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        sortField: SortField.DURATION,
        sortDirection: SortDirection.ASC,
      }),
    );

    await listing.setProps({
      sortOptionExcludeFields: [SortField.DURATION],
    });
    await flushPromises();
    expect(loadPagedData).toHaveBeenCalledTimes(1);

    resolveFirstPage([]);
    await flushPromises();

    expect(loadPagedData).toHaveBeenCalledTimes(2);
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sortField: SortField.SORT_NAME,
        sortDirection: SortDirection.ASC,
      }),
    );
  });
});

describe("ItemsListing provider icon", () => {
  const plainProviders = api.providers;

  beforeEach(() => {
    mockGetLibraryGenres.mockResolvedValue([]);
    api.providers = reactive({});
  });

  afterEach(() => {
    api.providers = plainProviders;
  });

  it("shows the provider icon once the providers load", async () => {
    const listing = mountListingRaw();
    await flushPromises();
    const showProviderIcon = () =>
      (listing.vm as unknown as { showProviderIcon: boolean }).showProviderIcon;
    expect(showProviderIcon()).toBe(false);

    api.providers["spotify--1"] = {
      instance_id: "spotify--1",
    } as ProviderInstance;
    api.providers["tidal--1"] = {
      instance_id: "tidal--1",
    } as ProviderInstance;

    expect(showProviderIcon()).toBe(true);
  });
});

describe("ItemsListing playlist reorder", () => {
  type LoadPagedData = NonNullable<
    InstanceType<typeof ItemsListing>["$props"]["loadPagedData"]
  >;
  const playlistRows = () =>
    ["A", "B", "C"].map((name, index) =>
      track({
        item_id: name,
        name,
        uri: `library://track/${name}`,
        position: index + 1,
      }),
    );

  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset();
    mockGetLibraryGenres.mockResolvedValue([]);
    mockSubscribeMulti.mockReset();
    mockSubscribeMulti.mockImplementation(events.subscribeMulti);
    mockSubscribe.mockReset();
    mockSubscribe.mockImplementation(events.subscribe);
    mockMovePlaylistTrack.mockReset();
    // the rows show the playlist's own order, so they can be moved
    mockGetSortOptions.mockReset().mockResolvedValue([
      {
        field: SortField.POSITION,
        supports_direction: true,
        default_direction: SortDirection.ASC,
        label_key: "position",
      },
    ]);
    clearListingVisits();
    store.currentUser = user({
      preferences: {
        "itemsListing.playlist.1.library.playlisttracks": {
          sortBy: "position",
        },
      },
    });
  });

  function mountPlaylist(
    loadPagedData: LoadPagedData,
    props: Partial<InstanceType<typeof ItemsListing>["$props"]> = {},
  ) {
    return mountListingRaw({
      itemtype: "playlisttracks",
      path: "playlist.1.library",
      showGenreFilter: false,
      forcedViewMode: "list",
      trackTable: true,
      reorderable: true,
      sortListing: ListingType.PLAYLIST_TRACKS,
      parentItem: playlist({ item_id: "1" }),
      loadPagedData,
      ...props,
    });
  }

  function handle(listing: ReturnType<typeof mountListingRaw>, index: number) {
    return listing.find(`[data-reorder-index="${index}"]`)
      .element as HTMLElement;
  }

  it("keeps the focus on a track whose keyboard move failed", async () => {
    mockMovePlaylistTrack.mockRejectedValue(new Error("refused"));
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockImplementation(async () => playlistRows());
    const listing = mountPlaylist(loadPagedData);
    await flushPromises();
    handle(listing, 0).focus();

    listing
      .findAllComponents({ name: "TrackTableRow" })[0]
      .vm.$emit("moveBy", 1);
    await nextTick();
    // the focus follows the track to the row it moved to
    expect(document.activeElement).toBe(handle(listing, 1));
    await flushPromises();

    // the provider kept the old order, so the track is back in the first row
    expect(rows(listing).map((item) => item.name)).toEqual(["A", "B", "C"]);
    expect(document.activeElement).toBe(handle(listing, 0));
  });

  it("marks the handles disabled, keeping their focus, while a move saves", async () => {
    let finishMove = () => {};
    mockMovePlaylistTrack.mockImplementation(
      () => new Promise<void>((resolve) => (finishMove = resolve)),
    );
    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockImplementation(async () => playlistRows());
    const listing = mountPlaylist(loadPagedData);
    await flushPromises();
    expect(handle(listing, 0).getAttribute("aria-disabled")).toBeNull();
    handle(listing, 0).focus();

    listing
      .findAllComponents({ name: "TrackTableRow" })[0]
      .vm.$emit("moveBy", 1);
    await nextTick();

    expect(handle(listing, 0).getAttribute("aria-disabled")).toBe("true");
    expect(handle(listing, 1).getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(handle(listing, 1));
    finishMove();
    await flushPromises();
    expect(handle(listing, 0).getAttribute("aria-disabled")).toBeNull();
  });

  it("scrolls a moved track into view and focuses it", async () => {
    const scrollIntoView = vi
      .spyOn(HTMLElement.prototype, "scrollIntoView")
      .mockImplementation(() => {});
    let finishSave = () => {};
    mockMovePlaylistTrack.mockReturnValue(
      new Promise<void>((resolve) => (finishSave = resolve)),
    );
    const listing = mountListingRaw({
      itemtype: "playlisttracks",
      path: "playlist.1.library",
      showGenreFilter: false,
      forcedViewMode: "list",
      trackTable: true,
      reorderable: true,
      sortListing: ListingType.PLAYLIST_TRACKS,
      parentItem: playlist({ item_id: "1" }),
      loadPagedData: vi
        .fn<LoadPagedData>()
        .mockImplementation(async () => playlistRows()),
    });
    await flushPromises();
    handle(listing, 1).focus();

    listing
      .findAllComponents({ name: "TrackTableRow" })[1]
      .vm.$emit("moveBy", 1);

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(handle(listing, 2)),
    );
    expect(scrollIntoView.mock.contexts).toContain(handle(listing, 2));
    finishSave();
    await flushPromises();
    scrollIntoView.mockRestore();
    listing.unmount();
  });

  it("does not keep the rows of a move that is saving when the page closes", async () => {
    let finishSave = () => {};
    mockMovePlaylistTrack.mockReturnValue(
      new Promise<void>((resolve) => (finishSave = resolve)),
    );
    const first = mountPlaylist(
      vi.fn<LoadPagedData>().mockImplementation(async () => playlistRows()),
      { restoreState: true },
    );
    await flushPromises();
    first.findAllComponents({ name: "TrackTableRow" })[0].vm.$emit("moveBy", 1);
    await flushPromises();
    first.unmount();

    const loadPagedData = vi
      .fn<LoadPagedData>()
      .mockImplementation(async () => playlistRows());
    mountPlaylist(loadPagedData, { restoreState: true });
    await flushPromises();

    // the unsaved order is read from the provider instead of restored
    expect(loadPagedData).toHaveBeenCalled();
    finishSave();
    await flushPromises();
  });
});

describe("ItemsListing library toolbar", () => {
  const sortOptions: SortOptionInfo[] = [
    {
      field: SortField.SORT_NAME,
      supports_direction: true,
      default_direction: SortDirection.ASC,
      label_key: "sort_name",
    },
    {
      field: SortField.TIMESTAMP_ADDED,
      supports_direction: true,
      default_direction: SortDirection.DESC,
      label_key: "timestamp_added",
    },
  ];

  beforeEach(() => {
    eventbus.all.clear();
    events.listeners.length = 0;
    mockGetLibraryGenres.mockReset().mockResolvedValue([]);
    mockGetSortOptions.mockReset().mockResolvedValue(sortOptions);
    mockSubscribeMulti.mockReset().mockImplementation(events.subscribeMulti);
    mockSetItemsListingPreference.mockClear();
    clearListingVisits();
    store.currentUser = undefined;
    store.mobileLayout = false;
  });

  afterEach(() => {
    store.currentUser = undefined;
    store.mobileLayout = false;
  });

  const PAGE_EMPTY_STATE = '<div class="page-empty-state" />';

  /** Signs in a user who saved these settings for the artists page. */
  function signInWithSavedFilters(settings: Record<string, unknown>) {
    store.currentUser = user({
      preferences: { "itemsListing.libraryartists.artists": settings },
    });
  }

  async function mountLibraryPage(
    props: Partial<InstanceType<typeof ItemsListing>["$props"]> = {},
    stubs: Record<string, unknown> = {},
    slots: Record<string, string> = {},
  ) {
    const listing = mountListingRaw(
      {
        itemtype: "artists",
        path: "libraryartists",
        sortListing: ListingType.LIBRARY_ARTISTS,
        libraryToolbar: true,
        showGenreFilter: false,
        showFavoritesOnlyFilter: true,
        showAlbumArtistsOnlyFilter: true,
        showSearchButton: true,
        ...props,
      },
      // its tooltip needs the provider the app's sidebar gives
      { GridSizeSlider: true, ...stubs },
      slots,
    );
    await flushPromises();
    return listing;
  }

  function menuLabels(listing: ReturnType<typeof mountListingRaw>) {
    return (
      listing.findComponent({ name: "Toolbar" }).props("menuItems") as {
        label?: string;
      }[]
    ).map((item) => item.label);
  }

  it("sorts from the title bar instead of a row of chips", async () => {
    const listing = await mountLibraryPage();

    expect(listing.find(".listing-sort-chips-row").exists()).toBe(false);
    expect(listing.findComponent(LibrarySortControls).exists()).toBe(false);
    expect(listing.findComponent(ListingSortMenu).props("compact")).toBe(false);
  });

  it("flips the sort it is on when picked again, with the menu left open", async () => {
    mockGetSortOptions.mockResolvedValueOnce([
      { field: SortField.SORT_NAME, supports_direction: true },
      { field: SortField.TIMESTAMP_ADDED, supports_direction: true },
    ] as SortOptionInfo[]);
    signInWithSavedFilters({ sortBy: "sort_name:asc" });
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = await mountLibraryPage({ loadPagedData });

    await listing
      .findComponent(ListingSortMenu)
      .find("button")
      .trigger("click");
    await flushPromises();
    const checked = () =>
      document.body.querySelector<HTMLElement>(
        '[role="menuitemradio"][aria-checked="true"]',
      );
    // the sort it is on is shown in blue with its arrow, without a check mark
    expect(checked()?.querySelector("svg.lucide-check")).toBeNull();
    expect(checked()?.querySelector("svg.lucide-arrow-up")).not.toBeNull();

    checked()?.click();
    await flushPromises();

    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: "sort_name:desc" }),
    );
    expect(
      document.body.querySelectorAll('[role="menuitemradio"]').length,
    ).toBeGreaterThan(0);
    listing.unmount();
  });

  it("sorts from an icon on a phone", async () => {
    store.mobileLayout = true;
    const listing = await mountLibraryPage();

    expect(listing.findComponent(ListingSortMenu).props("compact")).toBe(true);
  });

  it("keeps search and the filters out of the overflow menu", async () => {
    const listing = await mountLibraryPage();

    expect(menuLabels(listing)).not.toContain("tooltip.search");
    expect(menuLabels(listing)).not.toContain("tooltip.filter_favorites");
    expect(menuLabels(listing)).not.toContain("tooltip.album_artist_filter");
    expect(menuLabels(listing)).not.toContain("tooltip.view_mode_current");
  });

  it("picks the view and cover size in the sort menu", async () => {
    signInWithSavedFilters({ viewMode: "panel", gridSize: -1 });
    const listing = await mountLibraryPage();
    const sortMenu = listing.findComponent(ListingSortMenu);

    expect(sortMenu.props("viewMode")).toBe("panel");
    expect(sortMenu.props("gridControls")?.size).toBe(-1);
    expect(menuLabels(listing)).not.toContain("grid_size");

    sortMenu.vm.$emit("view-mode", "list");
    await flushPromises();

    expect(mockSetItemsListingPreference).toHaveBeenCalledWith(
      "libraryartists",
      "artists",
      "viewMode",
      "list",
    );
  });

  it("picks the view in the sort menu on a phone too", async () => {
    store.mobileLayout = true;
    signInWithSavedFilters({ viewMode: "panel" });
    const listing = await mountLibraryPage();

    expect(listing.findComponent(ListingSortMenu).props("viewMode")).toBe(
      "panel",
    );
    expect(menuLabels(listing)).not.toContain("tooltip.view_mode_current");
    expect(menuLabels(listing)).not.toContain("grid_size");
  });

  it.each(["panel", "list"] as const)(
    "keeps the view out of the sort menu when the page sets it to %s",
    async (forcedViewMode) => {
      const listing = await mountLibraryPage({ forcedViewMode });
      const sortMenu = listing.findComponent(ListingSortMenu);

      expect(sortMenu.props("viewMode")).toBe(forcedViewMode);
      expect(sortMenu.props("fixedView")).toBe(true);
      expect(sortMenu.props("gridControls")).toBeDefined();
      expect(menuLabels(listing)).not.toContain("tooltip.view_mode");
    },
  );

  it("opens the search field from its icon and closes it from inside", async () => {
    const listing = await mountLibraryPage();
    const searchIcon = () => listing.find('button[aria-label="search"]');

    await searchIcon().trigger("click");
    await flushPromises();

    expect(searchIcon().exists()).toBe(false);
    expect(listing.find("input").exists()).toBe(true);

    await listing.find('button[aria-label="close"]').trigger("click");
    await flushPromises();

    expect(searchIcon().exists()).toBe(true);
  });

  it("counts every active filter on the Filters button", async () => {
    signInWithSavedFilters({ favoriteFilter: true, albumArtistsFilter: true });
    const listing = await mountLibraryPage();

    expect(
      listing.findComponent(ListingToolbarControls).props("activeFilterCount"),
    ).toBe(2);
  });

  it("clears every filter at once, in a single save", async () => {
    signInWithSavedFilters({ favoriteFilter: true, albumArtistsFilter: true });
    const listing = await mountLibraryPage();
    mockSetItemsListingPreferences.mockClear();

    listing.findComponent(ListingToolbarControls).vm.$emit("clear-filters");
    await flushPromises();

    expect(mockSetItemsListingPreferences).toHaveBeenCalledOnce();
    expect(mockSetItemsListingPreferences).toHaveBeenCalledWith(
      "libraryartists",
      "artists",
      { favoriteFilter: false, albumArtistsFilter: false },
    );
    expect(
      listing.findComponent(ListingToolbarControls).props("activeFilterCount"),
    ).toBe(0);
  });

  it("keeps a cached visit's count while scrolling to its next page", async () => {
    signInWithSavedFilters({ favoriteFilter: true });
    // a full page, so there is a next one to scroll to
    const props = {
      total: 12,
      limit: 1,
      restoreState: true,
      loadPagedData: vi.fn().mockResolvedValue([artist()]),
    };
    const listing = await mountLibraryPage(props);
    listing.unmount();

    // the page starts over from the whole library's count
    const restored = await mountLibraryPage({ ...props, total: 128 });
    await scrollToEnd();

    expect(props.loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 1 }),
    );
    expect(restored.find(".toolbar-stub").text()).toContain("12");
    expect(restored.find(".toolbar-stub").text()).not.toContain("128");
  });

  it("drops a cached visit's count once the page has counted again", async () => {
    signInWithSavedFilters({ favoriteFilter: true });
    const props = {
      total: 12,
      limit: 1,
      restoreState: true,
      loadPagedData: vi.fn().mockResolvedValue([artist()]),
    };
    const listing = await mountLibraryPage(props);
    listing.unmount();
    const restored = await mountLibraryPage({ ...props, total: undefined });
    expect(restored.find(".toolbar-stub").text()).toContain("12");

    await restored.setProps({ total: 11 });

    expect(restored.find(".toolbar-stub").text()).toContain("11");
  });

  it("drops a cached visit's count when a filter changes while a page loads", async () => {
    signInWithSavedFilters({ favoriteFilter: true });
    const loadPagedData = vi.fn().mockResolvedValue([artist()]);
    const props = { total: 12, limit: 1, restoreState: true, loadPagedData };
    const listing = await mountLibraryPage(props);
    listing.unmount();
    const restored = await mountLibraryPage({ ...props, total: 128 });

    // the next page is still on its way when Favorites is turned off
    let finishPage!: (items: unknown[]) => void;
    loadPagedData.mockImplementationOnce(
      () => new Promise((resolve) => (finishPage = resolve)),
    );
    await scrollToEnd();
    (
      (
        restored
          .findComponent(ListingToolbarControls)
          .props("filters") as ListingFilter[]
      ).find((filter) => filter.id === "favorites") as ListingToggleFilter
    ).toggle();
    await flushPromises();
    finishPage([artist()]);
    await flushPromises();

    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 0, favoritesOnly: false }),
    );
    expect(restored.find(".toolbar-stub").text()).toContain("128");
  });

  it("hides the search icon while the section is collapsed", async () => {
    signInWithSavedFilters({ expand: false });
    const listing = await mountLibraryPage({ allowCollapse: true });

    expect(listing.find('button[aria-label="search"]').exists()).toBe(false);
  });

  it("shows only the expand button while collapsed, with the menu's place kept", async () => {
    signInWithSavedFilters({ expand: false });
    const listing = await mountLibraryPage({ allowCollapse: true });

    expect(listing.findComponent(ListingToolbarControls).exists()).toBe(false);
    expect(menuLabels(listing)).toEqual([]);
    expect(
      listing
        .find('button[aria-label="tooltip.collapse_expand"]')
        .element.nextElementSibling?.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  describe("keyboard focus on the expand button", () => {
    // a title bar that draws its direct items as buttons after the append
    // slot, keyed by label like the real one
    const toolbarWithButtons = {
      Toolbar: {
        name: "Toolbar",
        props: ["menuItems"],
        template: `<div><slot name="append" /><button
          v-for="item of menuItems" :key="item.label"
          :aria-label="item.label" @click="item.action()" /></div>`,
      },
    };
    const expandButton = (listing: ReturnType<typeof mountListingRaw>) =>
      listing.find('button[aria-label="tooltip.collapse_expand"]');

    it.each([
      ["collapsed", false],
      ["open", true],
    ])(
      "moves to the replacing button when a %s list is toggled",
      async (_, expand) => {
        signInWithSavedFilters({ expand });
        const listing = await mountLibraryPage(
          { allowCollapse: true },
          toolbarWithButtons,
        );
        const pressed = expandButton(listing);
        (pressed.element as HTMLElement).focus();

        await pressed.trigger("click");
        await flushPromises();

        const replacement = expandButton(listing).element;
        expect(replacement).not.toBe(pressed.element);
        expect(document.activeElement).toBe(replacement);
      },
    );
  });

  it("keeps an edit that is still being saved when an earlier save lands", async () => {
    let finishSave!: () => void;
    mockSetItemsListingPreference.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishSave = resolve)),
    );
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = await mountLibraryPage({ loadPagedData });
    const favorites = (
      listing
        .findComponent(ListingToolbarControls)
        .props("filters") as ListingFilter[]
    ).find((filter) => filter.id === "favorites") as ListingToggleFilter;

    favorites.toggle();
    await flushPromises();
    // an earlier sort save lands, from before Favorites was turned on
    store.currentUser = user({
      preferences: {
        "itemsListing.libraryartists.artists": { sortBy: "name_desc" },
      },
    });
    await flushPromises();
    // then the Favorites save itself, merged onto it
    store.currentUser = user({
      preferences: {
        "itemsListing.libraryartists.artists": {
          sortBy: "name_desc",
          favoriteFilter: true,
        },
      },
    });
    await flushPromises();
    finishSave();
    await flushPromises();

    expect(
      listing.findComponent(ListingToolbarControls).props("activeFilterCount"),
    ).toBe(1);
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({ favoritesOnly: true }),
    );
  });

  it("goes back to the saved settings after a save fails", async () => {
    let finishSave!: () => void;
    mockSetItemsListingPreference.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishSave = resolve)),
    );
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = await mountLibraryPage({ loadPagedData });
    const favorites = (
      listing
        .findComponent(ListingToolbarControls)
        .props("filters") as ListingFilter[]
    ).find((filter) => filter.id === "favorites") as ListingToggleFilter;

    favorites.toggle();
    await flushPromises();
    // the server would not take it, so the account's settings are put back
    store.currentUser = user({
      preferences: { "itemsListing.libraryartists.artists": {} },
    });
    await flushPromises();
    finishSave();
    await flushPromises();

    expect(
      listing.findComponent(ListingToolbarControls).props("activeFilterCount"),
    ).toBe(0);
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({ favoritesOnly: false }),
    );
  });

  it("leaves a listing that was left alone when its failed save settles", async () => {
    let finishSave!: () => void;
    mockSetItemsListingPreference.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishSave = resolve)),
    );
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = await mountLibraryPage({ loadPagedData });
    const favorites = (
      listing
        .findComponent(ListingToolbarControls)
        .props("filters") as ListingFilter[]
    ).find((filter) => filter.id === "favorites") as ListingToggleFilter;

    favorites.toggle();
    await flushPromises();
    store.currentUser = user({
      preferences: { "itemsListing.libraryartists.artists": {} },
    });
    await flushPromises();
    listing.unmount();
    loadPagedData.mockClear();
    finishSave();
    await flushPromises();

    expect(loadPagedData).not.toHaveBeenCalled();
  });

  it("turns album artists back off when its first save fails", async () => {
    let finishSave!: () => void;
    mockSetItemsListingPreference.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishSave = resolve)),
    );
    const listing = await mountLibraryPage();
    const albumArtists = (
      listing
        .findComponent(ListingToolbarControls)
        .props("filters") as ListingFilter[]
    ).find((filter) => filter.id === "album_artists") as ListingToggleFilter;

    albumArtists.toggle();
    await flushPromises();
    // never saved before, so the account goes back to holding nothing for it
    store.currentUser = user({
      preferences: { "itemsListing.libraryartists.artists": {} },
    });
    await flushPromises();
    finishSave();
    await flushPromises();

    expect(
      listing.findComponent(ListingToolbarControls).props("activeFilterCount"),
    ).toBe(0);
  });

  it("keeps a picked source on offer once it is the only one left", async () => {
    for (const [instanceId, name] of [
      ["spotify--1", "Spotify"],
      ["tidal--1", "Tidal"],
    ]) {
      api.providers[instanceId] = {
        instance_id: instanceId,
        name,
        domain: name.toLowerCase(),
      } as ProviderInstance;
    }
    try {
      const listing = await mountLibraryPage({
        providerFilterOptions: ["spotify--1", "tidal--1"],
      });
      const controls = () => listing.findComponent(ListingToolbarControls);
      const source = () =>
        (controls().props("filters") as ListingFilter[]).find(
          (filter) => filter.id === "provider",
        ) as ListingMultiFilter | undefined;

      source()?.toggle("spotify--1");
      await flushPromises();
      // the other source goes away while Spotify is picked
      await listing.setProps({ providerFilterOptions: ["spotify--1"] });
      await flushPromises();

      expect(source()?.selected).toEqual(["spotify--1"]);
      expect(controls().props("activeFilterCount")).toBe(1);
    } finally {
      delete api.providers["spotify--1"];
      delete api.providers["tidal--1"];
    }
  });

  it("reloads once when a failed save brings back another search", async () => {
    holdSearches();
    signInWithSavedFilters({ search: "adele" });
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = await mountLibraryPage({
      loadPagedData,
      restoreState: true,
    });
    let finishSave!: () => void;
    mockSetItemsListingPreference.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishSave = resolve)),
    );
    await listing.find("input").setValue("beatles");
    await waitForSearch();
    // the server would not take it, so the saved search is put back
    store.currentUser = user({
      preferences: {
        "itemsListing.libraryartists.artists": { search: "adele" },
      },
    });
    await flushPromises();
    loadPagedData.mockClear();
    finishSave();
    await flushPromises();

    expect(loadPagedData).toHaveBeenCalledOnce();
    expect(loadPagedData).toHaveBeenCalledWith(
      expect.objectContaining({ search: "adele" }),
    );
  });

  it("clears a search that failed to save when none was saved before", async () => {
    holdSearches();
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = await mountLibraryPage({
      loadPagedData,
      restoreState: true,
    });
    let finishSave!: () => void;
    mockSetItemsListingPreference.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishSave = resolve)),
    );
    await listing.find('button[aria-label="search"]').trigger("click");
    await listing.find("input").setValue("beatles");
    await waitForSearch();
    // the server would not take it, so the account holds no search again
    store.currentUser = user({
      preferences: { "itemsListing.libraryartists.artists": {} },
    });
    await flushPromises();
    finishSave();
    await flushPromises();

    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: "" }),
    );
  });

  it("reloads the saved tab's rows after a tab save fails", async () => {
    store.currentUser = user({
      preferences: {
        "itemsListing.libraryaudiobooks.audiobooks": { activeTab: "books" },
      },
    });
    const books = vi.fn().mockResolvedValue([]);
    const authors = vi.fn().mockResolvedValue([]);
    const listing = mountListingRaw({
      itemtype: "audiobooks",
      path: "libraryaudiobooks",
      libraryToolbar: true,
      showGenreFilter: false,
      toolBarTabs: [
        { id: "books", label: "books", loadPagedData: books },
        { id: "authors", label: "authors", loadPagedData: authors },
      ],
    });
    await flushPromises();
    let finishSave!: () => void;
    mockSetItemsListingPreference.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishSave = resolve)),
    );

    listing
      .findComponent({ name: "Tabs" })
      .vm.$emit("update:modelValue", "authors");
    await flushPromises();
    expect(authors).toHaveBeenCalled();
    // the server would not take it, so the account is back on Books
    store.currentUser = user({
      preferences: {
        "itemsListing.libraryaudiobooks.audiobooks": { activeTab: "books" },
      },
    });
    await flushPromises();
    books.mockClear();
    finishSave();
    await flushPromises();

    expect(books).toHaveBeenCalledOnce();
  });

  it("turns a filter off when the saved settings later leave it off", async () => {
    signInWithSavedFilters({ favoriteFilter: true });
    const listing = await mountLibraryPage();
    const filterCount = () =>
      listing.findComponent(ListingToolbarControls).props("activeFilterCount");
    expect(filterCount()).toBe(1);

    // a save queued behind an earlier one lands, and clears what that restored
    store.currentUser!.preferences = {
      "itemsListing.libraryartists.artists": { favoriteFilter: false },
    };
    await flushPromises();

    expect(filterCount()).toBe(0);
  });

  it("comes back to a cached visit with the count it showed", async () => {
    signInWithSavedFilters({ favoriteFilter: true });
    // a full page, so the listing does not know it holds everything
    const props = {
      total: 12,
      limit: 1,
      restoreState: true,
      loadPagedData: vi.fn().mockResolvedValue([artist()]),
    };
    const listing = await mountLibraryPage(props);
    expect(listing.find(".toolbar-stub").text()).toContain("12");
    listing.unmount();

    // the page starts over from the whole library's count
    const restored = await mountLibraryPage({ ...props, total: 128 });

    expect(restored.find(".toolbar-stub").text()).toContain("12");
    expect(restored.find(".toolbar-stub").text()).not.toContain("128");
  });

  it("leaves the count out when the page shows it elsewhere", async () => {
    // a full page, so the listing keeps the total rather than counting its rows
    const props = {
      total: 12,
      limit: 1,
      loadPagedData: vi.fn().mockResolvedValue([artist()]),
    };
    const shown = await mountLibraryPage(props);
    expect(shown.find(".toolbar-stub").text()).toContain("12");
    shown.unmount();

    const hidden = await mountLibraryPage({ ...props, showCount: false });

    expect(hidden.find(".toolbar-stub").text()).not.toContain("12");
  });

  it("gives a detail page's listing its filters in the Filters panel", async () => {
    const listing = await mountLibraryPage({
      itemtype: "albumtracks",
      path: undefined,
      parentItem: album(),
      sortListing: ListingType.ALBUM_TRACKS,
      showAlbumArtistsOnlyFilter: false,
      showLibraryOnlyFilter: true,
    });

    expect(listing.find(".listing-sort-chips-row").exists()).toBe(false);
    expect(
      (
        listing
          .findComponent(ListingToolbarControls)
          .props("filters") as ListingFilter[]
      ).map((filter) => filter.id),
    ).toEqual(["favorites", "library_only"]);
    expect(menuLabels(listing)).not.toContain("tooltip.filter_favorites");
  });

  // the field's own open and close transition, which the hooks hang off
  const realTransitions = { transition: false };
  const nextFrames = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await flushPromises();
    }
  };

  it("gives focus back to the search icon when the field closes", async () => {
    const listing = await mountLibraryPage({}, realTransitions);
    await listing.find('button[aria-label="search"]').trigger("click");
    await nextFrames();
    const close = listing.find('button[aria-label="close"]');
    (close.element as HTMLElement).focus();

    await close.trigger("click");
    await nextFrames();

    expect(document.activeElement).toBe(
      listing.find('button[aria-label="search"]').element,
    );
  });

  it("brings the search icon back after the search moved to a phone", async () => {
    const listing = await mountLibraryPage({}, realTransitions);
    await listing.find('button[aria-label="search"]').trigger("click");
    await nextFrames();

    store.mobileLayout = true;
    await nextFrames();
    await listing.find('button[aria-label="close"]').trigger("click");
    await nextFrames();

    expect(listing.find('button[aria-label="search"]').exists()).toBe(true);
  });

  it("takes a new album type selection with one save and one reload", async () => {
    signInWithSavedFilters({ albumType: ["album", "single"] });
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = await mountLibraryPage({
      showAlbumTypeFilter: true,
      loadPagedData,
    });
    mockSetItemsListingPreference.mockClear();
    loadPagedData.mockClear();

    const albumTypes = (
      listing
        .findComponent(ListingToolbarControls)
        .props("filters") as ListingFilter[]
    ).find((filter) => filter.id === "album_type") as ListingMultiFilter;
    albumTypes.set?.([]);
    await flushPromises();

    expect(mockSetItemsListingPreference).toHaveBeenCalledOnce();
    expect(mockSetItemsListingPreference).toHaveBeenCalledWith(
      "libraryartists",
      "artists",
      "albumType",
      [],
    );
    expect(loadPagedData).toHaveBeenCalledOnce();
  });

  it("counts the items only while the page's total covers the filters", async () => {
    holdSearches();
    // a full page, so the listing does not know it holds everything
    const listing = await mountLibraryPage({
      total: 128,
      limit: 1,
      loadPagedData: vi.fn().mockResolvedValue([artist()]),
    });

    expect(listing.find(".toolbar-stub").text()).toContain("128");

    // the page's count request is not told about a search
    await listing.find('button[aria-label="search"]').trigger("click");
    await listing.find("input").setValue("be");
    await waitForSearch();

    expect(listing.find(".toolbar-stub").text()).not.toContain("128");
  });

  it("asks for the letter index only for a user who turned it on", async () => {
    const loadLetterIndex = vi.fn().mockResolvedValue([]);
    await mountLibraryPage({ loadLetterIndex });
    expect(loadLetterIndex).not.toHaveBeenCalled();

    store.currentUser = user({ preferences: { show_letter_index: true } });
    await mountLibraryPage({ loadLetterIndex });
    expect(loadLetterIndex).toHaveBeenCalled();
  });

  it("keeps the element of a row when rows load above a letter jump", async () => {
    store.currentUser = user({ preferences: { show_letter_index: true } });
    const scroller = document.createElement("div");
    scroller.className = "content-section";
    document.body.append(scroller);
    onTestFinished(() => scroller.remove());
    const artists = [..."ABCDEFGH"].map((name) =>
      artist({ item_id: name, name, uri: `library://artist/${name}` }),
    );
    let loadAbove = () => {};
    const above = new Promise<void>((resolve) => (loadAbove = resolve));
    let jumped = false;
    const listing = await mountLibraryPage({
      forcedViewMode: "list",
      limit: 2,
      loadLetterIndex: vi.fn().mockResolvedValue([
        { letter: "A", offset: 0 },
        { letter: "H", offset: 7 },
      ]),
      loadPagedData: vi.fn(
        async ({ offset, limit }: { offset: number; limit: number }) => {
          if (jumped && offset < 5) await above;
          return artists.slice(offset, offset + limit);
        },
      ),
    });
    const rows = () =>
      listing.findAllComponents({ name: "ListviewItem" }).map((row) => ({
        name: (row.vm.$attrs.item as Artist).name,
        element: row.element,
      }));
    const names = () =>
      rows()
        .map((row) => row.name)
        .join("");
    const row = () => rows().find((found) => found.name === "H")?.element;

    jumped = true;
    await listing.findComponent(AlphabetIndexBar).props("jump")("H");
    await flushPromises();
    expect(names()).toBe("FGH");
    const before = row();

    loadAbove();
    await flushPromises();

    expect(names()).toBe("ABCDEFGH");
    expect(before).toBeDefined();
    expect(row()).toBe(before);
  });

  it("shows what the page gives for an empty listing without filters", async () => {
    const listing = await mountLibraryPage({}, {}, { empty: PAGE_EMPTY_STATE });

    expect(listing.find(".page-empty-state").exists()).toBe(true);
    expect(listing.find("empty-stub").exists()).toBe(false);
  });

  it("loads again by itself when an empty listing has an update", async () => {
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = await mountLibraryPage({ loadPagedData });
    loadPagedData.mockClear();

    await listing.setProps({ updateAvailable: true });
    await flushPromises();

    expect(loadPagedData).toHaveBeenCalledOnce();
  });

  it("loads once more for an update that arrives while an empty listing reloads", async () => {
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = await mountLibraryPage({ loadPagedData });
    loadPagedData.mockClear();
    let finishReload!: (items: never[]) => void;
    loadPagedData.mockReturnValueOnce(
      new Promise((resolve) => {
        finishReload = resolve;
      }),
    );

    await listing.setProps({ updateAvailable: true });
    await listing.setProps({ updateAvailable: false });
    await listing.setProps({ updateAvailable: true });
    finishReload([]);
    await flushPromises();

    expect(loadPagedData).toHaveBeenCalledTimes(2);
  });

  it("leaves a listing with rows for the user to refresh", async () => {
    const loadPagedData = vi.fn().mockResolvedValue([artist()]);
    const listing = await mountLibraryPage({ loadPagedData });
    loadPagedData.mockClear();

    await listing.setProps({ updateAvailable: true });
    await flushPromises();

    expect(loadPagedData).not.toHaveBeenCalled();
    expect(menuLabels(listing)).toContain("tooltip.refresh_new_content");
  });

  it("keeps its own message for a listing its filters leave empty", async () => {
    signInWithSavedFilters({ favoriteFilter: true });

    const listing = await mountLibraryPage({}, {}, { empty: PAGE_EMPTY_STATE });

    expect(listing.find(".page-empty-state").exists()).toBe(false);
    expect(listing.find("empty-stub").exists()).toBe(true);
  });
});
