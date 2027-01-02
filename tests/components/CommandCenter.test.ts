import CommandCenter from "@/components/CommandCenter.vue";
import { Command } from "@/components/ui/command";
import { useCommandCenter } from "@/composables/useCommandCenter";
import type { SearchTarget } from "@/composables/useProgressiveSearch";
import { ApiCommandError } from "@/plugins/api/errors";
import {
  ArtistType,
  MediaType,
  type AISearchInfo,
  type AISearchSuggestion,
  type Player,
  type PlayerSource,
} from "@/plugins/api/interfaces";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MaybeRefOrGetter, Ref } from "vue";
import { playerSource } from "../fixtures/playerSource";

const state = vi.hoisted(() => ({
  resultsByType: {} as Record<string, unknown[]>,
  // real search results arrive through reactive state; tests emulate that by
  // bumping this after mutating resultsByType outside a query change
  bumpResults: () => {},
  // the source selection the palette hands to the search composable
  providersRef: undefined as Ref<string[]> | undefined,
  providerTargets: { value: [] as SearchTarget[] },
  players: [] as unknown[],
  liveSources: [] as PlayerSource[],
  startLiveSourceSpy: vi.fn(),
  liveSourceMenuSpy: vi.fn(),
  providers: {} as Record<string, { supported_artist_types: string[] }>,
  prefs: {} as Record<string, unknown>,
  searchSpy: vi.fn(),
  // called with the media types whenever those would rerun the search
  rerunSpy: vi.fn(),
  setPreferenceSpy: vi.fn(),
  routerPush: vi.fn(),
  route: { fullPath: "/" },
  playBtnSpy: vi.fn(),
  menuBtnSpy: vi.fn(),
  loading: { value: false },
  aiInfoSpy: vi.fn(),
  aiSuggestionsSpy: vi.fn(),
  isPartyGuest: false,
  storeMock: {
    isTouchscreen: false,
    dialogActive: false,
    activePlayerId: undefined as string | undefined,
    mobileLayout: false,
  },
}));

vi.mock("@/plugins/store", () => ({
  store: state.storeMock,
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values?: unknown[]) =>
    values ? `${key}(${values.join(", ")})` : key,
}));

vi.mock("@/plugins/auth", () => ({
  authManager: { isPartyGuest: () => state.isPartyGuest },
}));

vi.mock("@/plugins/router", () => ({ default: { push: vi.fn() } }));
vi.mock("vue-router", async () => {
  const { reactive } = await import("vue");
  state.route = reactive(state.route);
  return {
    useRouter: () => ({ push: state.routerPush }),
    useRoute: () => state.route,
  };
});

vi.mock("@/plugins/api", () => {
  const apiMock = {
    players: {},
    providers: state.providers,
    getAISearchInfo: state.aiInfoSpy,
    getAISearchSuggestions: state.aiSuggestionsSpy,
  };
  return { api: apiMock, default: apiMock };
});

vi.mock("@/helpers/media_item_actions", () => ({
  handlePlayBtnClick: state.playBtnSpy,
  handleMenuBtnClick: state.menuBtnSpy,
}));

vi.mock("@/composables/useProgressiveSearch", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/composables/useProgressiveSearch")>();
  const { computed, ref, watch } = await import("vue");
  const resultsVersion = ref(0);
  state.bumpResults = () => {
    resultsVersion.value += 1;
  };
  const providerTargets = ref<SearchTarget[]>([]);
  state.providerTargets = providerTargets;
  // a reactive stand-in so a test can flip the loading state mid-search
  state.loading = ref(false);
  return {
    ...actual,
    useProgressiveSearch: (options: {
      mediaTypes: Ref<MediaType[]>;
      providers?: Ref<string[]>;
    }) => {
      state.providersRef = options.providers;
      // the real composable reruns the search when the media types change
      watch(
        () => options.mediaTypes.value.join(","),
        (mediaTypes) => state.rerunSpy(mediaTypes),
      );
      // the real composable records the submitted term here; the palette shows
      // the fetched results only while the box still holds that same term
      const activeSearchTerm = ref("");
      return {
        loading: computed(() => state.loading.value),
        activeSearchTerm,
        search: (term?: string) => {
          activeSearchTerm.value = term?.trim() ?? "";
          return state.searchSpy(term);
        },
        providerTargets,
        // the real composable drops the ids of providers that are no target
        selectedProviders: computed(() =>
          (options.providers?.value ?? []).filter(
            (id) =>
              id === actual.LIBRARY_SEARCH_TARGET ||
              providerTargets.value.some((target) => target.id === id),
          ),
        ),
        filteredItems: (mediaType: string) => {
          void resultsVersion.value;
          return state.resultsByType[mediaType] ?? [];
        },
      };
    },
  };
});

vi.mock("@/composables/useLiveSources", async () => {
  const { computed, shallowRef, toValue } = await import("vue");
  // reactive, so a test can let the list arrive after the palette opened
  const loaded = shallowRef<PlayerSource[]>([]);
  Object.defineProperty(state, "liveSources", {
    get: () => loaded.value,
    set: (sources: PlayerSource[]) => {
      loaded.value = sources;
    },
  });
  return {
    // like the real one, a player to start them on lists its live sources
    useLiveSources: (playerId: MaybeRefOrGetter<string | undefined>) => ({
      sources: computed(() => (toValue(playerId) ? state.liveSources : [])),
    }),
    liveSourceSubtitle: () => "Sendspin",
    startLiveSource: state.startLiveSourceSpy,
    openLiveSourceMenu: state.liveSourceMenuSpy,
  };
});

vi.mock("@/helpers/players", () => ({
  getGroupedWithLabel: (player: Player) =>
    player.synced_to ? `Grouped with ${player.synced_to}` : undefined,
  getPlayerDisplayName: (player: Player) => player.name,
  getSyncedPlayerCount: () => 0,
}));

vi.mock("@/composables/useOrderedPlayers", async () => {
  const { computed } = await import("vue");
  return {
    useOrderedPlayers: () => computed(() => state.players),
  };
});

vi.mock("@/composables/userPreferences", async () => {
  const { computed, ref } = await import("vue");
  // the real composable applies a write on the client right away, so every
  // getPreference computed sees it; the version bump stands in for that
  const prefsVersion = ref(0);
  state.setPreferenceSpy.mockImplementation((key: string, value: unknown) => {
    state.prefs[key] = value;
    prefsVersion.value += 1;
  });
  return {
    useUserPreferences: () => ({
      getPreference: (key: string, defaultValue: unknown) =>
        computed(() => {
          void prefsVersion.value;
          // like the real one, only a missing key falls back: a stored null
          // reaches the palette as is
          return state.prefs[key] !== undefined
            ? state.prefs[key]
            : defaultValue;
        }),
      setPreference: state.setPreferenceSpy,
    }),
    updateUserPreferences: async (
      change: (current: Record<string, unknown>) => Record<string, unknown>,
    ) => {
      for (const [key, value] of Object.entries(change(state.prefs))) {
        if (value !== state.prefs[key]) state.setPreferenceSpy(key, value);
      }
      return true;
    },
  };
});

const IconStub = { template: "<i />" };

vi.mock("@/components/navigation/utils/getMenuItems", () => ({
  getMenuItems: () => [
    {
      id: "discover",
      label: "discover",
      icon: { template: "<i />" },
      path: "/discover",
      isLibraryNode: false,
      group: "explore",
      hidden: false,
    },
    {
      id: "settings",
      label: "settings.settings",
      icon: { template: "<i />" },
      path: "/settings",
      isLibraryNode: true,
      group: "system",
      hidden: false,
    },
    {
      id: "hidden-page",
      label: "hidden_page",
      icon: { template: "<i />" },
      path: "/hidden",
      isLibraryNode: false,
      group: "explore",
      hidden: true,
    },
  ],
}));

const SPOTIFY_TARGET: SearchTarget = {
  id: "spotify",
  name: "Spotify",
  iconDomain: "spotify",
};
const FILES_TARGET: SearchTarget = {
  id: "filesystem_local--1",
  name: "Music files",
  iconDomain: "filesystem_local",
};

// the filter chips as they always show
const FILTERS = [
  "tracks",
  "artists",
  "albums",
  "playlists",
  "radios",
  "podcasts",
  "audiobooks",
  "searchtype_all",
];

function makePlayer(id: string, name: string): Player {
  return {
    player_id: id,
    name,
    group_members: [],
    icon: "mdi-speaker",
  } as unknown as Player;
}

function makeTrack(id: string, name: string) {
  return {
    item_id: id,
    provider: "library",
    name,
    media_type: MediaType.TRACK,
    uri: `library://track/${id}`,
    artists: [],
  };
}

function makeUnplayableTrack(id: string, name: string) {
  return { ...makeTrack(id, name), is_playable: false };
}

// the shell picks a sheet or a dialog by layout; the palette under test only
// hands it the open flag and a slot, so one stub covers both
const CommandCenterShellStub = {
  props: ["open"],
  emits: ["update:open"],
  template: '<div v-if="open" data-testid="command-center"><slot /></div>',
};
const ListboxFilterStub = {
  props: ["modelValue"],
  emits: ["update:modelValue"],
  template: `<input data-testid="palette-input" :value="modelValue"
    @input="$emit('update:modelValue', $event.target.value)" />`,
};
const CommandItemStub = {
  props: ["value"],
  emits: ["select"],
  template:
    '<button role="option" data-testid="palette-item" @click="$emit(\'select\')"><slot /></button>',
};

// reka renders the sources menu into a portal; these stubs keep it inline and
// open it from its trigger, so its items read and click like any other button
const DropdownMenuStub = {
  data: () => ({ open: false }),
  provide() {
    const menu = this as unknown as { open: boolean };
    return {
      toggleSourcesMenu: () => {
        menu.open = !menu.open;
      },
      sourcesMenuOpen: () => menu.open,
    };
  },
  template: "<div><slot /></div>",
};
const DropdownMenuTriggerStub = {
  inject: ["toggleSourcesMenu"],
  template: '<div @click="toggleSourcesMenu"><slot /></div>',
};
const DropdownMenuContentStub = {
  inject: ["sourcesMenuOpen"],
  emits: ["closeAutoFocus"],
  template:
    '<div v-if="sourcesMenuOpen()" data-testid="sources-menu"><slot /></div>',
};
const DropdownMenuCheckboxItemStub = {
  props: ["modelValue"],
  emits: ["update:modelValue", "select"],
  template: `<button role="menuitemcheckbox" :aria-checked="modelValue"
    @click="$emit('select', $event); $emit('update:modelValue', !modelValue)"><slot /></button>`,
};

function mountPalette(attachTo?: Element) {
  return mount(CommandCenter, {
    attachTo,
    global: {
      // the touch events plugin is not installed here; an empty definition
      // keeps the long press binding from warning
      directives: { hold: {} },
      stubs: {
        CommandCenterShell: CommandCenterShellStub,
        CommandList: {
          template: '<div data-testid="command-list"><slot /></div>',
        },
        CommandGroup: {
          props: ["heading"],
          template: "<section><h3>{{ heading }}</h3><slot /></section>",
        },
        CommandItem: CommandItemStub,
        DropdownMenu: DropdownMenuStub,
        DropdownMenuTrigger: DropdownMenuTriggerStub,
        DropdownMenuContent: DropdownMenuContentStub,
        DropdownMenuLabel: { template: "<div><slot /></div>" },
        DropdownMenuSeparator: { template: "<hr />" },
        DropdownMenuCheckboxItem: DropdownMenuCheckboxItemStub,
        ListboxFilter: ListboxFilterStub,
        MediaItemThumb: IconStub,
        PlayerIcon: IconStub,
        ProviderIcon: {
          props: ["domain"],
          template: '<i data-testid="provider-icon" :data-domain="domain" />',
        },
        Spinner: { template: '<i data-testid="palette-spinner" />' },
      },
    },
  });
}

/** The palette on the page with the real listbox, for focus and the enter key. */
function mountWithRealList() {
  return mount(CommandCenter, {
    attachTo: document.body,
    global: {
      directives: { hold: {} },
      stubs: {
        CommandCenterShell: {
          components: { Command },
          props: ["open"],
          template: '<Command v-if="open"><slot /></Command>',
        },
        MediaItemThumb: IconStub,
        PlayerIcon: IconStub,
        ProviderIcon: IconStub,
        Spinner: IconStub,
      },
    },
  });
}

/** Submit the current query the way the search button does. */
async function submitSearch(wrapper: ReturnType<typeof mountPalette>) {
  await wrapper.get('button[aria-label="search"]').trigger("click");
  await flushPromises();
}

async function typeQuery(
  wrapper: ReturnType<typeof mountPalette>,
  text: string,
) {
  await wrapper.get('[data-testid="palette-input"]').setValue(text);
  await submitSearch(wrapper);
}

function filterChips(wrapper: ReturnType<typeof mountPalette>) {
  return wrapper.findAll("button.command-center-chip");
}

function chipTexts(wrapper: ReturnType<typeof mountPalette>) {
  return filterChips(wrapper).map((chip) => chip.text());
}

function activeChips(wrapper: ReturnType<typeof mountPalette>) {
  return filterChips(wrapper)
    .filter((chip) => chip.attributes("aria-pressed") === "true")
    .map((chip) => chip.text());
}

async function chooseFilter(
  wrapper: ReturnType<typeof mountPalette>,
  text: string,
) {
  const chip = filterChips(wrapper).find((item) => item.text() === text);
  expect(chip, `filter chip "${text}"`).toBeDefined();
  await chip!.trigger("click");
  await flushPromises();
}

/** The button at the end of the filter row that opens the sources menu. */
function sourcesTrigger(wrapper: ReturnType<typeof mountPalette>) {
  return wrapper.find('button[aria-label^="search_sources"]');
}

/** The items of the sources menu, "All sources" first, once it is open. */
function sourceItems(wrapper: ReturnType<typeof mountPalette>) {
  return wrapper.findAll('[role="menuitemcheckbox"]');
}

async function openSources(wrapper: ReturnType<typeof mountPalette>) {
  await sourcesTrigger(wrapper).trigger("click");
  return sourceItems(wrapper);
}

function sourceItem(wrapper: ReturnType<typeof mountPalette>, text: string) {
  const item = sourceItems(wrapper).find(
    (candidate) => candidate.text() === text,
  );
  expect(item, `source item "${text}"`).toBeDefined();
  return item!;
}

function checkedSources(wrapper: ReturnType<typeof mountPalette>) {
  return sourceItems(wrapper)
    .filter((item) => item.attributes("aria-checked") === "true")
    .map((item) => item.text());
}

/** Headings of the result groups currently rendered. */
function groupHeadings(wrapper: ReturnType<typeof mountPalette>) {
  return wrapper.findAll("section h3").map((heading) => heading.text());
}

/** Rows rendered for the track results, ignoring the "show more" row. */
function trackRowCount(wrapper: ReturnType<typeof mountPalette>) {
  return wrapper
    .findAll('[data-testid="palette-item"]')
    .filter((item) => item.text().startsWith("Track ")).length;
}

function itemByText(wrapper: ReturnType<typeof mountPalette>, text: string) {
  const item = wrapper
    .findAll('[data-testid="palette-item"]')
    .find((candidate) => candidate.text().includes(text));
  expect(item, `palette item containing "${text}"`).toBeDefined();
  return item!;
}

beforeEach(() => {
  vi.useFakeTimers();
  state.route.fullPath = "/";
  state.resultsByType = {};
  state.providersRef = undefined;
  state.providerTargets.value = [SPOTIFY_TARGET, FILES_TARGET];
  state.players = [];
  state.liveSources = [];
  for (const id of Object.keys(state.providers)) delete state.providers[id];
  state.prefs = {};
  state.loading.value = false;
  state.storeMock.dialogActive = false;
  state.storeMock.activePlayerId = undefined;
  state.storeMock.mobileLayout = false;
  state.storeMock.isTouchscreen = false;
  state.isPartyGuest = false;
  vi.clearAllMocks();
  state.aiInfoSpy.mockResolvedValue(null);
  state.aiSuggestionsSpy.mockResolvedValue([]);
});

afterEach(() => {
  useCommandCenter().close();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("CommandCenter", () => {
  it("toggles with the command hotkey and stays closed over other dialogs", async () => {
    const wrapper = mountPalette();

    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true }),
    );
    await flushPromises();
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(true);

    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", ctrlKey: true }),
    );
    await flushPromises();
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(false);

    // another dialog already open: the palette must not stack on top of it
    state.storeMock.dialogActive = true;
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true }),
    );
    await flushPromises();
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it("shows recent searches while the query is empty", async () => {
    state.prefs["search.recent"] = ["queen", "abba"];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    expect(wrapper.text()).toContain("recent_searches");
    expect(wrapper.text()).toContain("queen");
    expect(wrapper.text()).toContain("abba");

    wrapper.unmount();
  });

  it("groups media results, navigates on select and records the search", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "bohemian");
    expect(state.searchSpy).toHaveBeenCalledWith("bohemian");
    expect(wrapper.text()).toContain("tracks");

    await itemByText(wrapper, "Bohemian Rhapsody").trigger("click");
    expect(state.routerPush).toHaveBeenCalledWith({
      name: MediaType.TRACK,
      params: { itemId: "t1", provider: "library" },
    });
    expect(state.setPreferenceSpy).toHaveBeenCalledWith("search.recent", [
      "bohemian",
    ]);
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it("caps a section at five rows and reveals five more per click", async () => {
    state.resultsByType[MediaType.TRACK] = Array.from({ length: 12 }, (_, i) =>
      makeTrack(`t${i}`, `Track ${i}`),
    );
    const wrapper = mountPalette();
    useCommandCenter().open({ mediaTypes: [] });
    await flushPromises();

    await typeQuery(wrapper, "track");
    expect(trackRowCount(wrapper)).toBe(5);

    await wrapper.get("button.command-center-more").trigger("click");
    await flushPromises();
    expect(trackRowCount(wrapper)).toBe(10);

    // the last two rows leave nothing held back, so the row goes away
    await wrapper.get("button.command-center-more").trigger("click");
    await flushPromises();
    expect(trackRowCount(wrapper)).toBe(12);
    expect(wrapper.text()).not.toContain("show_more");

    wrapper.unmount();
  });

  it("drops the reveal back to five rows on the next query", async () => {
    state.resultsByType[MediaType.TRACK] = Array.from({ length: 12 }, (_, i) =>
      makeTrack(`t${i}`, `Track ${i}`),
    );
    const wrapper = mountPalette();
    useCommandCenter().open({ mediaTypes: [] });
    await flushPromises();

    await typeQuery(wrapper, "track");
    await wrapper.get("button.command-center-more").trigger("click");
    await flushPromises();
    expect(trackRowCount(wrapper)).toBe(10);

    await typeQuery(wrapper, "tracks");
    expect(trackRowCount(wrapper)).toBe(5);

    wrapper.unmount();
  });

  it("gives a single media type one long list instead of a show more row", async () => {
    state.resultsByType[MediaType.TRACK] = Array.from({ length: 30 }, (_, i) =>
      makeTrack(`t${i}`, `Track ${i}`),
    );
    const wrapper = mountPalette();
    useCommandCenter().open({ mediaTypes: [MediaType.TRACK] });
    await flushPromises();

    await typeQuery(wrapper, "track");
    // a page of rows, and scrolling to the end reveals the rest
    expect(trackRowCount(wrapper)).toBe(20);
    expect(wrapper.text()).not.toContain("show_more");

    wrapper.unmount();
  });

  it("plays a media result from its thumbnail and shows the provider", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "bohemian");
    expect(wrapper.find('[data-testid="provider-icon"]').exists()).toBe(true);
    // the hover dimming/play overlay only shows on playable rows
    expect(wrapper.get(".command-center-thumb").classes()).toContain(
      "is-playable",
    );

    // clicking the artwork plays the item, like the regular list rows
    await wrapper.get(".command-center-thumb").trigger("click");
    // plays directly instead of navigating to the details page
    expect(state.playBtnSpy).toHaveBeenCalledWith(
      state.resultsByType[MediaType.TRACK][0],
      expect.any(Number),
      expect.any(Number),
    );
    expect(state.routerPush).not.toHaveBeenCalled();
    expect(state.setPreferenceSpy).toHaveBeenCalledWith("search.recent", [
      "bohemian",
    ]);
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it("plays from a right-side button on touch instead of the artwork", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("hover: none"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    try {
      state.resultsByType[MediaType.TRACK] = [
        makeTrack("t1", "Bohemian Rhapsody"),
      ];
      const wrapper = mountPalette();
      useCommandCenter().open();
      await flushPromises();
      await typeQuery(wrapper, "bohemian");

      // touch: no hover overlay on the art, an explicit play disc on the right
      expect(wrapper.find("span.command-center-play").exists()).toBe(false);
      await wrapper.get("button.command-center-play-mobile").trigger("click");
      expect(state.playBtnSpy).toHaveBeenCalledWith(
        state.resultsByType[MediaType.TRACK][0],
        expect.any(Number),
        expect.any(Number),
      );
      expect(state.routerPush).not.toHaveBeenCalled();

      wrapper.unmount();
    } finally {
      window.matchMedia = original;
    }
  });

  it("navigates instead of playing a non-playable result from its thumbnail", async () => {
    state.resultsByType[MediaType.TRACK] = [makeUnplayableTrack("t1", "Rock")];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    await typeQuery(wrapper, "rock");

    // no play-over-artwork affordance for a non-playable item, and the
    // thumbnail keeps no hover dimming/play overlay
    expect(wrapper.find("span.command-center-play").exists()).toBe(false);
    expect(wrapper.get(".command-center-thumb").classes()).not.toContain(
      "is-playable",
    );

    // clicking its artwork falls through to the row, navigating to the item
    await wrapper.get(".command-center-thumb").trigger("click");
    expect(state.playBtnSpy).not.toHaveBeenCalled();
    expect(state.routerPush).toHaveBeenCalledWith({
      name: MediaType.TRACK,
      params: { itemId: "t1", provider: "library" },
    });

    wrapper.unmount();
  });

  it("hides the touch play button for a non-playable result", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("hover: none"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    try {
      state.resultsByType[MediaType.TRACK] = [
        makeUnplayableTrack("t1", "Rock"),
      ];
      const wrapper = mountPalette();
      useCommandCenter().open();
      await flushPromises();
      await typeQuery(wrapper, "rock");

      expect(wrapper.find("button.command-center-play-mobile").exists()).toBe(
        false,
      );

      wrapper.unmount();
    } finally {
      window.matchMedia = original;
    }
  });

  it("opens the item menu on right click and keeps the palette up", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    await typeQuery(wrapper, "bohemian");

    await itemByText(wrapper, "Bohemian Rhapsody").trigger("contextmenu");

    expect(state.menuBtnSpy).toHaveBeenCalledWith(
      state.resultsByType[MediaType.TRACK][0],
      expect.any(Number),
      expect.any(Number),
    );
    // the menu opens on top of the palette, which stays where it is
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(true);
    expect(state.setPreferenceSpy).toHaveBeenCalledWith("search.recent", [
      "bohemian",
    ]);

    wrapper.unmount();
  });

  it("opens the item menu from the visible menu button", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    await typeQuery(wrapper, "bohemian");

    await wrapper.get('button[aria-label^="more_options"]').trigger("click");

    expect(state.menuBtnSpy).toHaveBeenCalledWith(
      state.resultsByType[MediaType.TRACK][0],
      expect.any(Number),
      expect.any(Number),
    );
    // the row itself is not selected, so the palette stays up
    expect(state.routerPush).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(true);

    wrapper.unmount();
  });

  it("keeps the buttons of a result out of its option", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("hover: none"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    try {
      state.resultsByType[MediaType.TRACK] = [makeTrack("t1", "Record")];
      state.storeMock.activePlayerId = "p1";
      state.liveSources = [
        playerSource({ id: "phono", name: "Record player" }),
      ];
      const wrapper = mountPalette();
      useCommandCenter().open({ mediaTypes: [] });
      await flushPromises();
      await typeQuery(wrapper, "record");

      // Safari hides what is inside an option from screen readers
      expect(wrapper.find("[role=option] button").exists()).toBe(false);
      for (const label of [
        "play: Record",
        "more_options: Record",
        "more_options: Record player",
      ]) {
        expect(wrapper.find(`button[aria-label="${label}"]`).exists()).toBe(
          true,
        );
      }

      wrapper.unmount();
    } finally {
      window.matchMedia = original;
    }
  });

  it("moves the highlight along with the mouse onto a menu button", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Waterloo"),
      makeTrack("t2", "Fernando"),
    ];
    const wrapper = mountWithRealList();
    useCommandCenter().open();
    await flushPromises();
    // vue ignores an event in the same instant its handler was attached
    vi.advanceTimersByTime(1);
    await wrapper.get('[data-slot="command-input"]').setValue("abba");
    await submitSearch(wrapper);
    const highlighted = () => wrapper.get("[data-highlighted]").text();
    expect(highlighted()).toContain("Waterloo");

    vi.advanceTimersByTime(1);
    await wrapper
      .get('button[aria-label="more_options: Fernando"]')
      .trigger("pointermove");
    await flushPromises();
    expect(highlighted()).toContain("Fernando");

    wrapper.unmount();
  });

  it("closes when a menu action navigates away", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(true);

    state.route.fullPath = "/artist/123";
    await flushPromises();

    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it("shows at most five recent searches", async () => {
    state.prefs["search.recent"] = [
      "one",
      "two",
      "three",
      "four",
      "five",
      "six",
      "seven",
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    expect(wrapper.text()).toContain("five");
    expect(wrapper.text()).not.toContain("six");
    expect(wrapper.text()).not.toContain("seven");

    wrapper.unmount();
  });

  it("removes a recent search without running it or closing", async () => {
    state.prefs["search.recent"] = ["queen", "abba"];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await wrapper
      .get('button[aria-label="recent_search_remove_shortcut(queen)"]')
      .trigger("click");
    await flushPromises();

    expect(wrapper.text()).not.toContain("queen");
    expect(wrapper.text()).toContain("abba");
    expect(state.searchSpy).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(true);

    wrapper.unmount();
  });

  it("removes the highlighted recent search with shift and delete", async () => {
    state.prefs["search.recent"] = ["queen", "abba", "muse"];
    const wrapper = mountWithRealList();
    useCommandCenter().open();
    await flushPromises();
    const searchBox = wrapper.get('[data-slot="command-input"]');
    const highlighted = () => wrapper.get("[data-highlighted]").text();
    const pressWithShift = async (key: string, repeat = false) => {
      await searchBox.trigger("keydown", { key, shiftKey: true, repeat });
      await flushPromises();
    };
    await searchBox.trigger("keydown", { key: "ArrowDown" });
    expect(highlighted()).toBe("abba");

    await pressWithShift("Delete");
    // the key is still held down
    await pressWithShift("Delete", true);
    expect(state.prefs["search.recent"]).toEqual(["queen", "muse"]);
    expect(highlighted()).toBe("muse");

    // the delete key of a Mac
    await pressWithShift("Backspace");
    expect(state.prefs["search.recent"]).toEqual(["queen"]);
    expect(highlighted()).toBe("queen");

    // now it is for the text in the box
    await searchBox.setValue("q");
    await pressWithShift("Backspace");
    expect(state.prefs["search.recent"]).toEqual(["queen"]);

    wrapper.unmount();
  });

  it("scopes results to the selected media type chip", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    state.resultsByType[MediaType.ARTIST] = [
      {
        item_id: "a1",
        provider: "library",
        name: "Queen",
        media_type: MediaType.ARTIST,
        uri: "library://artist/a1",
      },
    ];
    const wrapper = mountPalette();
    useCommandCenter().open({ mediaTypes: [] });
    await flushPromises();

    await typeQuery(wrapper, "queen");
    expect(wrapper.text()).toContain("Bohemian Rhapsody");
    expect(wrapper.text()).toContain("Queen");

    await chooseFilter(wrapper, "artists");

    // only the chosen type remains
    expect(groupHeadings(wrapper)).toEqual(["artists"]);
    expect(wrapper.text()).toContain("Queen");
    expect(wrapper.text()).not.toContain("Bohemian Rhapsody");

    await chooseFilter(wrapper, "searchtype_all");
    expect(wrapper.text()).toContain("Bohemian Rhapsody");

    wrapper.unmount();
  });

  it("starts on tracks and offers all types last", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    expect(chipTexts(wrapper)).toEqual(FILTERS);
    expect(activeChips(wrapper)).toEqual(["tracks"]);

    wrapper.unmount();
  });

  it.each([
    [{}, "searchtype_all"],
    [{ query: "queen" }, "searchtype_all"],
    [{ mediaTypes: [] }, "searchtype_all"],
    [{ mediaTypes: [MediaType.RADIO] }, "radios"],
  ])("opens with %j on %s and reopens there", async (options, filter) => {
    const wrapper = mountPalette();
    useCommandCenter().open(options);
    await flushPromises();
    expect(activeChips(wrapper)).toEqual([filter]);

    useCommandCenter().close();
    await flushPromises();
    useCommandCenter().open();
    await flushPromises();
    expect(activeChips(wrapper)).toEqual([filter]);

    wrapper.unmount();
  });

  it("marks the chosen filter and changes nothing when it is pressed again", async () => {
    state.providers.audiobookshelf = {
      supported_artist_types: [ArtistType.AUTHOR, ArtistType.NARRATOR],
    };
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    await typeQuery(wrapper, "queen");

    for (const filter of [...FILTERS, "audiobooks", "authors", "narrators"]) {
      await chooseFilter(wrapper, filter);
      expect(activeChips(wrapper)).toEqual([filter]);

      state.rerunSpy.mockClear();
      await chooseFilter(wrapper, filter);
      expect(activeChips(wrapper)).toEqual([filter]);
      expect(state.rerunSpy).not.toHaveBeenCalled();
    }

    wrapper.unmount();
  });

  it("brings the chosen filter into view, also on open", async () => {
    // jsdom has no layout: a row of 300px with chips of 100px next to each other
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(
      function (this: HTMLElement) {
        return [...this.parentElement!.children].indexOf(this) * 100;
      },
    );
    const wrapper = mountPalette();
    const scrollLeft = () =>
      filterChips(wrapper)[0].element.parentElement!.scrollLeft;

    // opened with a term only, so on the last filter
    useCommandCenter().open({ query: "abba" });
    await flushPromises();
    expect(activeChips(wrapper)).toEqual(["searchtype_all"]);
    expect(scrollLeft()).toBe(FILTERS.indexOf("searchtype_all") * 100 - 100);

    await chooseFilter(wrapper, "playlists");
    const playlistsInView = FILTERS.indexOf("playlists") * 100 - 100;
    expect(scrollLeft()).toBe(playlistsInView);

    // a reopened window starts with a new row
    useCommandCenter().close();
    await flushPromises();
    useCommandCenter().open();
    await flushPromises();
    expect(activeChips(wrapper)).toEqual(["playlists"]);
    expect(scrollLeft()).toBe(playlistsInView);

    wrapper.unmount();
  });

  it("changes the filter with the keyboard", async () => {
    state.resultsByType[MediaType.ARTIST] = [
      { ...makeTrack("a1", "ABBA"), media_type: MediaType.ARTIST },
    ];
    const wrapper = mountWithRealList();
    useCommandCenter().open();
    await flushPromises();
    // vue ignores an event in the same instant its handler was attached
    vi.advanceTimersByTime(1);
    await wrapper.get('[data-slot="command-input"]').setValue("abba");
    await submitSearch(wrapper);
    const row = wrapper.get<HTMLElement>('[role="group"][aria-label]');
    const focused = () => document.activeElement?.textContent?.trim();
    const pressKey = async (key: string) => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
      await flushPromises();
    };

    // the tab key stops at the row, which hands the focus to the chosen filter
    expect(row.element.tabIndex).toBe(0);
    row.element.focus();
    expect(focused()).toBe("tracks");

    // the arrow keys only move, so passing a filter does not search
    await pressKey("ArrowRight");
    await pressKey("ArrowRight");
    await pressKey("ArrowLeft");
    expect(focused()).toBe("artists");
    expect(activeChips(wrapper)).toEqual(["tracks"]);

    // the browser turns enter and space on a button into a click
    (document.activeElement as HTMLElement).click();
    await flushPromises();
    expect(activeChips(wrapper)).toEqual(["artists"]);
    expect(focused()).toBe("artists");
    expect(wrapper.text()).toContain("ABBA");

    // back in the row it starts from the chosen filter again
    wrapper.get<HTMLElement>('[data-slot="command-input"]').element.focus();
    row.element.focus();
    expect(focused()).toBe("artists");

    // from the first filter on to the last one
    await pressKey("Home");
    await pressKey("ArrowLeft");
    expect(focused()).toBe("searchtype_all");

    wrapper.unmount();
  });

  describe("return and space on a filter", () => {
    /** The palette with a typed term and the focus on the artists filter. */
    async function openOnArtistsFilter(term: string) {
      const wrapper = mountWithRealList();
      useCommandCenter().open();
      await flushPromises();
      // vue ignores an event in the same instant its handler was attached
      vi.advanceTimersByTime(1);
      await searchBox(wrapper).setValue(term);
      const chip = filterChips(wrapper).find(
        (candidate) => candidate.text() === "artists",
      );
      (chip!.element as HTMLElement).focus();
      return wrapper;
    }

    function searchBox(wrapper: ReturnType<typeof mountPalette>) {
      return wrapper.get<HTMLInputElement>('[data-slot="command-input"]');
    }

    /** Press a key on the focused filter, with the click the browser makes of it. */
    async function pressOnFilter(key: "Enter" | " ") {
      const chip = document.activeElement as HTMLElement;
      const unhandled = chip.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
      if (unhandled) chip.click();
      await flushPromises();
    }

    it("chooses the filter and searches once with return", async () => {
      const wrapper = await openOnArtistsFilter("abba");

      await pressOnFilter("Enter");

      expect(activeChips(wrapper)).toEqual(["artists"]);
      expect(state.searchSpy).toHaveBeenCalledExactlyOnceWith("abba");
      // a term submitted before the rerun for the new filter is searched twice
      expect(state.rerunSpy).toHaveBeenCalledExactlyOnceWith(MediaType.ARTIST);
      expect(state.rerunSpy).toHaveBeenCalledBefore(state.searchSpy);
      expect(document.activeElement).toBe(searchBox(wrapper).element);

      wrapper.unmount();
    });

    it("only chooses the filter with space, after which return searches", async () => {
      const wrapper = await openOnArtistsFilter("abba");
      const chip = document.activeElement;

      await pressOnFilter(" ");
      expect(activeChips(wrapper)).toEqual(["artists"]);
      expect(state.searchSpy).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(chip);

      await pressOnFilter("Enter");
      expect(activeChips(wrapper)).toEqual(["artists"]);
      expect(state.searchSpy).toHaveBeenCalledExactlyOnceWith("abba");

      wrapper.unmount();
    });

    it("leaves results that are up to the rerun for the new filter", async () => {
      const wrapper = await openOnArtistsFilter("abba");
      await submitSearch(wrapper);
      state.searchSpy.mockClear();

      await pressOnFilter("Enter");

      expect(state.rerunSpy).toHaveBeenCalledExactlyOnceWith(MediaType.ARTIST);
      expect(state.searchSpy).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(searchBox(wrapper).element);

      wrapper.unmount();
    });

    it("does not search for a term that is too short", async () => {
      const wrapper = await openOnArtistsFilter("a");

      await pressOnFilter("Enter");

      expect(activeChips(wrapper)).toEqual(["artists"]);
      expect(state.searchSpy).not.toHaveBeenCalled();

      wrapper.unmount();
    });
  });

  it("offers authors and narrators after audiobooks, only from there", async () => {
    state.providers.audiobookshelf = {
      supported_artist_types: [ArtistType.AUTHOR, ArtistType.NARRATOR],
    };
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    const withRoles = [
      ...FILTERS.slice(0, -1),
      "authors",
      "narrators",
      "searchtype_all",
    ];

    for (const filter of ["audiobooks", "authors", "narrators"]) {
      await chooseFilter(wrapper, filter);
      expect(chipTexts(wrapper), filter).toEqual(withRoles);
    }
    for (const filter of FILTERS.filter((item) => item !== "audiobooks")) {
      await chooseFilter(wrapper, "audiobooks");
      await chooseFilter(wrapper, filter);
      expect(chipTexts(wrapper), filter).toEqual(FILTERS);
    }

    wrapper.unmount();
  });

  it("shows a genres chip only while a caller's genre search is chosen", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open({ mediaTypes: [MediaType.GENRE] });
    await flushPromises();
    expect(chipTexts(wrapper)).toEqual([
      ...FILTERS.slice(0, -1),
      "genres",
      "searchtype_all",
    ]);
    expect(activeChips(wrapper)).toEqual(["genres"]);

    await chooseFilter(wrapper, "searchtype_all");
    expect(chipTexts(wrapper)).toEqual(FILTERS);

    wrapper.unmount();
  });

  it.each([...FILTERS, "genres"])(
    "shows matching pages, players and live sources on %s",
    async (filter) => {
      state.storeMock.activePlayerId = "p1";
      state.players = [makePlayer("p1", "Disco room")];
      state.liveSources = [playerSource({ id: "phono", name: "Disco deck" })];
      const wrapper = mountPalette();
      useCommandCenter().open({
        mediaTypes: filter === "genres" ? [MediaType.GENRE] : [],
      });
      await flushPromises();
      await chooseFilter(wrapper, filter);

      // while typing and after the search
      await wrapper.get('[data-testid="palette-input"]').setValue("disco");
      const local = ["live_sources", "pages", "players"];
      expect(groupHeadings(wrapper)).toEqual(local);
      await submitSearch(wrapper);
      expect(groupHeadings(wrapper)).toEqual(local);

      wrapper.unmount();
    },
  );

  it("lists all pages with an empty box on the all filter only", async () => {
    state.prefs["search.recent"] = ["queen"];
    state.storeMock.activePlayerId = "p1";
    state.players = [makePlayer("p1", "Kitchen")];
    state.liveSources = [playerSource({ id: "phono", name: "Record player" })];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    for (const filter of FILTERS) {
      await chooseFilter(wrapper, filter);
      expect(groupHeadings(wrapper), filter).toEqual(
        filter === "searchtype_all"
          ? ["recent_searches", "pages"]
          : ["recent_searches"],
      );
    }

    wrapper.unmount();
  });

  it.each([
    [[], []],
    [[ArtistType.AUTHOR], ["authors"]],
    [
      [ArtistType.AUTHOR, ArtistType.NARRATOR],
      ["authors", "narrators"],
    ],
  ])(
    "offers chips for the supported artist types %j",
    async (supported, chips) => {
      state.providers.audiobookshelf = { supported_artist_types: supported };
      const wrapper = mountPalette();
      useCommandCenter().open({ mediaTypes: [MediaType.AUDIOBOOK] });
      await flushPromises();

      expect(
        chipTexts(wrapper).filter((text) =>
          ["authors", "narrators"].includes(text),
        ),
      ).toEqual(chips);

      wrapper.unmount();
    },
  );

  it("lists authors and narrators under their own heading and chip", async () => {
    state.providers.audiobookshelf = {
      supported_artist_types: [ArtistType.AUTHOR, ArtistType.NARRATOR],
    };
    const artist = (itemId: string, name: string, artistType: ArtistType) => ({
      item_id: itemId,
      provider: "library",
      name,
      media_type: MediaType.ARTIST,
      uri: `library://artist/${itemId}`,
      artist_type: artistType,
    });
    state.resultsByType[MediaType.ARTIST] = [
      artist("a1", "Conni", ArtistType.SINGER),
      ...Array.from({ length: 7 }, (_, i) =>
        artist(`w${i}`, `Conni Writer ${i}`, ArtistType.AUTHOR),
      ),
      artist("r1", "Conni Reader", ArtistType.NARRATOR),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open({ mediaTypes: [] });
    await flushPromises();

    const section = (heading: string) =>
      wrapper
        .findAll("section")
        .find((candidate) => candidate.find("h3").text() === heading)!;
    const rows = (heading: string) =>
      section(heading).findAll('[data-testid="palette-item"]');

    await typeQuery(wrapper, "conni");
    expect(groupHeadings(wrapper)).toEqual(["artists", "authors", "narrators"]);
    expect(rows("authors")[0]!.text()).toContain("author");

    // each section reveals its own rows
    expect(rows("authors")).toHaveLength(5);
    await section("authors").get("button.command-center-more").trigger("click");
    expect(rows("authors")).toHaveLength(7);
    expect(rows("artists")).toHaveLength(1);

    await chooseFilter(wrapper, "audiobooks");
    await chooseFilter(wrapper, "authors");
    expect(groupHeadings(wrapper)).toEqual(["authors"]);
    expect(wrapper.text()).not.toContain("Conni Reader");

    await chooseFilter(wrapper, "narrators");
    expect(groupHeadings(wrapper)).toEqual(["narrators"]);
    expect(wrapper.text()).not.toContain("Conni Writer");

    await chooseFilter(wrapper, "searchtype_all");
    expect(groupHeadings(wrapper)).toEqual(["artists", "authors", "narrators"]);

    await chooseFilter(wrapper, "artists");
    expect(groupHeadings(wrapper)).toEqual(["artists"]);

    wrapper.unmount();
  });

  it("collapses duplicate provider results by name and artist", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
      { ...makeTrack("t2", "Bohemian Rhapsody"), provider: "spotify" },
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "bohemian");
    const items = wrapper
      .findAll('[data-testid="palette-item"]')
      .filter((item) => item.text().includes("Bohemian Rhapsody"));
    expect(items).toHaveLength(1);

    wrapper.unmount();
  });

  it("keeps equally named results from different providers", async () => {
    state.resultsByType[MediaType.TRACK] = [
      { ...makeTrack("t1", "Bohemian Rhapsody"), provider: "apple_music" },
      { ...makeTrack("t2", "Bohemian Rhapsody"), provider: "apple_music" },
      { ...makeTrack("t3", "Bohemian Rhapsody"), provider: "ytmusic" },
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "bohemian");
    const items = wrapper
      .findAll('[data-testid="palette-item"]')
      .filter((item) => item.text().includes("Bohemian Rhapsody"));
    expect(items).toHaveLength(2);

    wrapper.unmount();
  });

  it("keeps equally named artists apart", async () => {
    const genesis = (itemId: string, provider: string) => ({
      item_id: itemId,
      provider,
      name: "Genesis",
      media_type: MediaType.ARTIST,
      uri: `${provider}://artist/${itemId}`,
    });
    state.resultsByType[MediaType.ARTIST] = [
      genesis("a1", "library"),
      genesis("a2", "spotify"),
      genesis("a3", "spotify"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open({ mediaTypes: [] });
    await flushPromises();

    await typeQuery(wrapper, "genesis");
    const items = wrapper
      .findAll('[data-testid="palette-item"]')
      .filter((item) => item.text().includes("Genesis"));
    expect(items).toHaveLength(3);

    wrapper.unmount();
  });

  it("keeps and labels versions of the same title apart", async () => {
    state.resultsByType[MediaType.TRACK] = [
      { ...makeTrack("t1", "Waterloo"), provider: "spotify" },
      {
        ...makeTrack("t2", "Waterloo"),
        provider: "spotify",
        version: "Deluxe Edition",
      },
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "waterloo");
    const items = wrapper
      .findAll('[data-testid="palette-item"]')
      .filter((item) => item.text().includes("Waterloo"));
    expect(items).toHaveLength(2);
    expect(items[1].text()).toContain("Waterloo (Deluxe Edition)");

    wrapper.unmount();
  });

  it("shows a spinner while a submitted search is loading", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    // a search is out and no results are in yet: spinner only
    state.loading.value = true;
    await typeQuery(wrapper, "bohemian");
    expect(wrapper.find('[data-testid="palette-spinner"]').exists()).toBe(true);

    // results land and the search settles: the spinner gives way to the rows
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    state.loading.value = false;
    state.bumpResults();
    await flushPromises();
    expect(wrapper.find('[data-testid="palette-spinner"]').exists()).toBe(
      false,
    );
    expect(wrapper.text()).toContain("Bohemian Rhapsody");

    wrapper.unmount();
  });

  it("shows one spinner at a time while results stream in", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    const spinners = () => wrapper.findAll('[data-testid="palette-spinner"]');

    // nothing in yet: only the results area spins
    state.loading.value = true;
    await typeQuery(wrapper, "bohemian");
    expect(spinners()).toHaveLength(1);

    // the first results land while other sources still search
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    state.bumpResults();
    await flushPromises();
    expect(spinners()).toHaveLength(1);
    expect(wrapper.text()).toContain("Bohemian Rhapsody");

    wrapper.unmount();
  });

  it("shows the submit prompt, not a stale spinner, over a pending search", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    // submit one term and leave its search pending
    state.loading.value = true;
    await typeQuery(wrapper, "aaa");
    expect(wrapper.find('[data-testid="palette-spinner"]').exists()).toBe(true);

    // typing a new term over it drops the old spinner and asks to submit again
    await wrapper.get('[data-testid="palette-input"]').setValue("bbb");
    expect(wrapper.find('[data-testid="palette-spinner"]').exists()).toBe(
      false,
    );
    expect(wrapper.text()).toContain("command_center_press_enter");

    wrapper.unmount();
  });

  it("searches only when submitted, not while typing", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    // typing alone leaves the results hidden behind a prompt to submit
    await wrapper.get('[data-testid="palette-input"]').setValue("bohemian");
    expect(state.searchSpy).not.toHaveBeenCalledWith("bohemian");
    expect(wrapper.text()).not.toContain("Bohemian Rhapsody");
    expect(wrapper.text()).toContain("command_center_press_enter");

    await wrapper.get('button[aria-label="search"]').trigger("click");
    await flushPromises();
    expect(state.searchSpy).toHaveBeenCalledWith("bohemian");
    expect(wrapper.text()).toContain("Bohemian Rhapsody");

    wrapper.unmount();
  });

  it("drops the submitted search once the query no longer matches it", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    await typeQuery(wrapper, "bohemian");
    const input = wrapper.get('[data-testid="palette-input"]');

    // case and surrounding whitespace do not make it another term
    await input.setValue(" Bohemian ");
    expect(state.searchSpy).not.toHaveBeenCalledWith("");
    expect(wrapper.text()).toContain("Bohemian Rhapsody");

    await input.setValue("bohemian r");
    expect(state.searchSpy).toHaveBeenLastCalledWith("");
    expect(wrapper.text()).not.toContain("Bohemian Rhapsody");

    // typing the term again asks to submit it again
    await input.setValue("bohemian");
    expect(wrapper.text()).not.toContain("Bohemian Rhapsody");
    expect(wrapper.text()).toContain("command_center_press_enter");
    await submitSearch(wrapper);
    expect(wrapper.text()).toContain("Bohemian Rhapsody");

    wrapper.unmount();
  });

  it("drops the submitted search when the query is cleared", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "bohemian");
    await wrapper.get("button.command-center-clear").trigger("click");
    expect(state.searchSpy).toHaveBeenLastCalledWith("");

    wrapper.unmount();
  });

  it("runs the search on the return key while the results are stale", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await wrapper.get('[data-testid="palette-input"]').setValue("bohemian");
    const input = wrapper.get('[data-testid="palette-input"]')
      .element as HTMLInputElement;
    const reachedInput: string[] = [];
    input.addEventListener("keydown", (event) => reachedInput.push(event.key));

    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await flushPromises();

    expect(state.searchSpy).toHaveBeenCalledWith("bohemian");
    // the enter runs the search instead of opening a stale highlighted row
    expect(reachedInput).not.toContain("Enter");
    expect(wrapper.text()).toContain("Bohemian Rhapsody");

    wrapper.unmount();
  });

  it("labels the return key as search or open by state", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    // empty box: the return key opens the highlighted entry
    expect(wrapper.text()).toContain("command_center_open");
    expect(wrapper.text()).not.toContain("command_center_search");

    // typed but not submitted: the return key runs the search
    await wrapper.get('[data-testid="palette-input"]').setValue("bohemian");
    expect(wrapper.text()).toContain("command_center_search");

    // submitted: back to opening the top hit
    await submitSearch(wrapper);
    expect(wrapper.text()).not.toContain("command_center_search");
    expect(wrapper.text()).toContain("command_center_open");

    wrapper.unmount();
  });

  it("does not hijack enter from the search button", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    await wrapper.get('[data-testid="palette-input"]').setValue("bohemian");

    // enter on the search button itself must reach it, not be swallowed by the
    // input's own submit handler on the surrounding row
    const button = wrapper.get('button[aria-label="search"]').element;
    const event = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    button.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(state.searchSpy).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  it("searches on enter even when reka auto-highlights a matching page", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    // a query that matches a nav page shows it, and reka
    // auto-highlights the first row on every keystroke — which must NOT be
    // treated as a deliberate pick that hijacks enter away from searching
    await wrapper.get('[data-testid="palette-input"]').setValue("discover");
    wrapper
      .get('[data-testid="palette-item"]')
      .element.setAttribute("data-highlighted", "");

    const input = wrapper.get('[data-testid="palette-input"]')
      .element as HTMLInputElement;
    const reachedInput: string[] = [];
    input.addEventListener("keydown", (event) => reachedInput.push(event.key));

    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await flushPromises();

    // it runs the search instead of navigating to the auto-highlighted page
    expect(state.searchSpy).toHaveBeenCalledWith("discover");
    expect(reachedInput).not.toContain("Enter");
    expect(state.routerPush).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  it("leaves enter to reka when the query is too short to search", async () => {
    state.prefs["search.recent"] = ["queen"];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    // empty query: recent searches show and reka highlights the first row; enter
    // must open it, not be swallowed into a no-op search
    wrapper
      .get('[data-testid="palette-item"]')
      .element.setAttribute("data-highlighted", "");

    const input = wrapper.get('[data-testid="palette-input"]')
      .element as HTMLInputElement;
    const reachedInput: string[] = [];
    input.addEventListener("keydown", (event) => reachedInput.push(event.key));

    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await flushPromises();

    expect(reachedInput).toContain("Enter");
    expect(state.searchSpy).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  it("hints to keep typing when a single letter matches nothing", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await wrapper.get('[data-testid="palette-input"]').setValue("z");
    expect(wrapper.text()).toContain("command_center_keep_typing");

    wrapper.unmount();
  });

  it("filters recent searches by a sub-minimum query", async () => {
    state.prefs["search.recent"] = ["queen", "abba"];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await wrapper.get('[data-testid="palette-input"]').setValue("q");
    expect(wrapper.text()).toContain("queen");
    expect(wrapper.text()).not.toContain("abba");

    wrapper.unmount();
  });

  it("starts on the term and media type it was opened with", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open({
      query: "bohemian",
      mediaTypes: [MediaType.TRACK],
    });
    await flushPromises();

    expect(
      wrapper.get('[data-testid="palette-input"]').attributes("value"),
    ).toBe("bohemian");

    await flushPromises();
    expect(state.searchSpy).toHaveBeenLastCalledWith("bohemian");
    expect(wrapper.text()).toContain("Bohemian Rhapsody");

    wrapper.unmount();
  });

  it("restores the previous search when it is reopened bare", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open({ query: "bohemian" });
    await flushPromises();
    expect(wrapper.text()).toContain("Bohemian Rhapsody");

    useCommandCenter().close();
    await flushPromises();

    // a bare reopen keeps the last term and its results instead of clearing
    useCommandCenter().open();
    await flushPromises();
    expect(
      wrapper.get('[data-testid="palette-input"]').attributes("value"),
    ).toBe("bohemian");
    expect(wrapper.text()).toContain("Bohemian Rhapsody");

    wrapper.unmount();
  });

  it("restores the results scroll offset on reopen and resets it on a new search", async () => {
    state.resultsByType[MediaType.TRACK] = Array.from({ length: 20 }, (_, i) =>
      makeTrack(`t${i}`, `Track ${i}`),
    );
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    await typeQuery(wrapper, "track");

    const list = () =>
      wrapper.get('[data-testid="command-list"]').element as HTMLElement;
    // scroll the results, then close and reopen
    list().scrollTop = 120;
    await wrapper.get('[data-testid="command-list"]').trigger("scroll");
    useCommandCenter().close();
    await flushPromises();
    useCommandCenter().open();
    await flushPromises();
    expect(list().scrollTop).toBe(120);

    // a new search lands back at the top
    await typeQuery(wrapper, "queen");
    expect(list().scrollTop).toBe(0);

    wrapper.unmount();
  });

  it("clears the query from the field's own button", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    // nothing to clear until there is something in the field
    expect(wrapper.find("button.command-center-clear").exists()).toBe(false);

    await typeQuery(wrapper, "bohemian");
    await wrapper.get("button.command-center-clear").trigger("click");

    expect(
      wrapper.get('[data-testid="palette-input"]').attributes("value"),
    ).toBe("");
    expect(wrapper.find("button.command-center-clear").exists()).toBe(false);

    wrapper.unmount();
  });

  it("filters pages by the query and never lists hidden ones", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open({ mediaTypes: [] });
    await flushPromises();

    // empty query: all visible pages are offered
    expect(wrapper.text()).toContain("discover");
    expect(wrapper.text()).not.toContain("hidden_page");

    await typeQuery(wrapper, "settings");
    expect(wrapper.text()).toContain("settings.settings");
    expect(wrapper.text()).not.toContain("discover");

    await itemByText(wrapper, "settings.settings").trigger("click");
    expect(state.routerPush).toHaveBeenCalledWith("/settings");

    wrapper.unmount();
  });

  it.each([false, true])(
    "shows the sources button as an icon with a label (mobile layout: %s)",
    async (mobileLayout) => {
      state.storeMock.mobileLayout = mobileLayout;
      const wrapper = mountPalette();
      useCommandCenter().open();
      await flushPromises();

      const button = sourcesTrigger(wrapper);
      expect(button.text()).toBe("");
      expect(button.find("svg").exists()).toBe(true);
      expect(button.attributes("aria-label")).toBe("search_sources");
      expect(button.attributes("title")).toBe("search_sources");

      wrapper.unmount();
    },
  );

  it("lists the library and each service in the sources menu", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    // closed until asked for, and nothing picked yet: everything is searched
    expect(wrapper.find('[data-testid="sources-menu"]').exists()).toBe(false);
    expect(sourcesTrigger(wrapper).attributes("title")).toBe("search_sources");

    const items = await openSources(wrapper);
    expect(items.map((item) => item.text())).toEqual([
      "all_sources",
      "library",
      "Spotify",
      "Music files",
    ]);
    expect(
      items
        .slice(1)
        .map((item) =>
          item.get('[data-testid="provider-icon"]').attributes("data-domain"),
        ),
    ).toEqual(["library", "spotify", "filesystem_local"]);
    expect(checkedSources(wrapper)).toEqual(["all_sources"]);

    wrapper.unmount();
  });

  it("leaves the sources menu out when there is nothing to pick from", async () => {
    state.providerTargets.value = [];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    expect(sourcesTrigger(wrapper).exists()).toBe(false);

    wrapper.unmount();
  });

  it("hides the sources menu for genres, which only the library has", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open({ mediaTypes: [MediaType.GENRE] });
    await flushPromises();
    expect(sourcesTrigger(wrapper).exists()).toBe(false);

    await chooseFilter(wrapper, "tracks");
    expect(sourcesTrigger(wrapper).exists()).toBe(true);

    wrapper.unmount();
  });

  it("narrows the search to the ticked sources and remembers them", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await openSources(wrapper);
    await sourceItem(wrapper, "Spotify").trigger("click");

    expect(state.setPreferenceSpy).toHaveBeenCalledWith("search.sources", [
      "spotify",
    ]);
    expect(state.providersRef?.value).toEqual(["spotify"]);
    // the menu stays open for the next tick
    expect(checkedSources(wrapper)).toEqual(["Spotify"]);
    expect(sourcesTrigger(wrapper).attributes("title")).toBe(
      "search_sources: Spotify",
    );
    expect(sourcesTrigger(wrapper).get("svg").classes()).toContain(
      "text-primary",
    );

    await sourceItem(wrapper, "library").trigger("click");
    expect(state.setPreferenceSpy).toHaveBeenLastCalledWith("search.sources", [
      "spotify",
      "library",
    ]);
    expect(checkedSources(wrapper)).toEqual(["library", "Spotify"]);
    expect(sourcesTrigger(wrapper).attributes("title")).toBe(
      "search_sources: library, Spotify",
    );

    wrapper.unmount();
  });

  it("ignores a remembered service that is gone and drops it on the next write", async () => {
    state.prefs["search.sources"] = ["tidal"];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    expect(sourcesTrigger(wrapper).attributes("title")).toBe("search_sources");
    expect(sourcesTrigger(wrapper).get("svg").classes()).not.toContain(
      "text-primary",
    );
    await openSources(wrapper);
    expect(checkedSources(wrapper)).toEqual(["all_sources"]);

    await sourceItem(wrapper, "Spotify").trigger("click");
    expect(state.setPreferenceSpy).toHaveBeenCalledWith("search.sources", [
      "spotify",
    ]);

    wrapper.unmount();
  });

  it("goes back to every source from All sources without rewriting an empty pick", async () => {
    state.prefs["search.sources"] = ["spotify"];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await openSources(wrapper);
    await sourceItem(wrapper, "all_sources").trigger("click");

    expect(state.setPreferenceSpy).toHaveBeenCalledWith("search.sources", []);
    expect(state.providersRef?.value).toEqual([]);
    expect(checkedSources(wrapper)).toEqual(["all_sources"]);

    state.setPreferenceSpy.mockClear();
    await sourceItem(wrapper, "all_sources").trigger("click");
    expect(state.setPreferenceSpy).not.toHaveBeenCalled();
    expect(checkedSources(wrapper)).toEqual(["all_sources"]);

    wrapper.unmount();
  });

  it("copes with a stored null selection", async () => {
    state.prefs["search.sources"] = null;
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    expect(state.providersRef?.value).toEqual([]);
    await openSources(wrapper);
    expect(checkedSources(wrapper)).toEqual(["all_sources"]);

    wrapper.unmount();
  });

  it("hands focus back to the field when the sources menu closes", async () => {
    const wrapper = mountPalette(document.body);
    useCommandCenter().open();
    await flushPromises();

    await openSources(wrapper);
    const input = wrapper.get('[data-testid="palette-input"]')
      .element as HTMLInputElement;
    expect(document.activeElement).not.toBe(input);

    // reka's own default would put focus on the trigger button instead
    const closing = new Event("focusScope.autoFocusOnUnmount", {
      cancelable: true,
    });
    wrapper
      .findComponent(DropdownMenuContentStub)
      .vm.$emit("closeAutoFocus", closing);

    expect(closing.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input);

    wrapper.unmount();
  });

  it("selects the active player by name", async () => {
    state.players = [makePlayer("p1", "Kitchen"), makePlayer("p2", "Bedroom")];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "kitch");
    expect(wrapper.text()).toContain("players");
    expect(wrapper.text()).not.toContain("Bedroom");

    await itemByText(wrapper, "Kitchen").trigger("click");
    expect(state.storeMock.activePlayerId).toBe("p1");
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it("marks a player that is grouped with another one", async () => {
    state.players = [
      makePlayer("p1", "Kitchen"),
      { ...makePlayer("p2", "Kitchen shelf"), synced_to: "p1" },
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "kitch");
    const rows = wrapper
      .findAll('[data-testid="palette-item"]')
      .map((row) => row.text());
    expect(rows).toEqual(["Kitchen", "Kitchen shelfGrouped with p1"]);

    wrapper.unmount();
  });

  it("plays a live source found by name on the selected player", async () => {
    state.storeMock.activePlayerId = "p1";
    state.liveSources = [
      playerSource({ id: "phono", name: "Record player" }),
      playerSource({ id: "tv", name: "TV" }),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    // matched while typing, so there is no prompt to run the search
    await wrapper.get('[data-testid="palette-input"]').setValue("record");
    expect(wrapper.text()).toContain("live_sources");
    expect(wrapper.text()).toContain("Sendspin");
    expect(wrapper.text()).not.toContain("TV");
    expect(wrapper.text()).not.toContain("command_center_press_enter");

    await itemByText(wrapper, "Record player").trigger("click");
    expect(state.startLiveSourceSpy).toHaveBeenCalledWith(
      "p1",
      state.liveSources[0],
    );
    expect(state.setPreferenceSpy).toHaveBeenCalledWith("search.recent", [
      "record",
    ]);
    expect(wrapper.find('[data-testid="command-center"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it("opens the menu of a live source from its menu button", async () => {
    state.storeMock.activePlayerId = "p1";
    state.liveSources = [playerSource({ id: "phono", name: "Record player" })];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await wrapper.get('[data-testid="palette-input"]').setValue("record");
    await wrapper
      .get('button[aria-label="more_options: Record player"]')
      .trigger("click");
    expect(state.liveSourceMenuSpy).toHaveBeenCalledWith(
      state.liveSources[0],
      "p1",
      expect.any(Number),
      expect.any(Number),
    );
    expect(state.startLiveSourceSpy).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  it("leaves live sources out without a player", async () => {
    state.liveSources = [playerSource({ id: "phono", name: "Record player" })];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await wrapper.get('[data-testid="palette-input"]').setValue("record");
    expect(wrapper.text()).not.toContain("Record player");

    wrapper.unmount();
  });

  it("puts the on-screen keyboard away on enter instead of picking a result", async () => {
    state.storeMock.isTouchscreen = true;
    state.storeMock.mobileLayout = true;
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "bohemian");

    const input = wrapper.get('[data-testid="palette-input"]')
      .element as HTMLInputElement;
    const blurSpy = vi.spyOn(input, "blur");
    // reka's own enter handler sits on the input itself, so an enter that
    // reaches it would open the highlighted row
    const reachedInput: string[] = [];
    input.addEventListener("keydown", (event) => reachedInput.push(event.key));

    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );

    expect(blurSpy).toHaveBeenCalled();
    expect(reachedInput).not.toContain("Enter");

    wrapper.unmount();
  });

  it("skips the first-result highlight on the mobile sheet", async () => {
    state.storeMock.isTouchscreen = true;
    state.storeMock.mobileLayout = true;
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    const seen: string[] = [];
    (
      wrapper.get('[data-testid="palette-input"]').element as HTMLInputElement
    ).addEventListener("keydown", (event) => seen.push(event.key));

    await typeQuery(wrapper, "bohemian");
    expect(wrapper.text()).toContain("Bohemian Rhapsody");
    // no synthetic Home: there is no enter contract to prepare for
    expect(seen).not.toContain("Home");

    wrapper.unmount();
  });

  it("leaves the enter that commits an IME conversion to the composition", async () => {
    state.storeMock.isTouchscreen = true;
    state.storeMock.mobileLayout = true;
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "bohemian");

    const input = wrapper.get('[data-testid="palette-input"]')
      .element as HTMLInputElement;
    const blurSpy = vi.spyOn(input, "blur");
    const reachedInput: string[] = [];
    input.addEventListener("keydown", (event) => reachedInput.push(event.key));

    // this enter picks the IME candidate; it is not a return-key press
    input.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        isComposing: true,
      }),
    );

    expect(blurSpy).not.toHaveBeenCalled();
    expect(reachedInput).toContain("Enter");

    wrapper.unmount();
  });

  it("keeps the desktop enter contract on a touchscreen laptop", async () => {
    // a touch screen with the desktop dialog: the footer still advertises
    // enter, so it must keep opening the top hit
    state.storeMock.isTouchscreen = true;
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    const input = wrapper.get('[data-testid="palette-input"]')
      .element as HTMLInputElement;
    const seen: string[] = [];
    input.addEventListener("keydown", (event) => seen.push(event.key));

    await typeQuery(wrapper, "bohemian");
    expect(seen).toContain("Home");

    const blurSpy = vi.spyOn(input, "blur");
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(blurSpy).not.toHaveBeenCalled();
    expect(seen).toContain("Enter");

    wrapper.unmount();
  });

  it("highlights the first result on desktop and leaves focus alone on enter", async () => {
    state.resultsByType[MediaType.TRACK] = [
      makeTrack("t1", "Bohemian Rhapsody"),
    ];
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    const input = wrapper.get('[data-testid="palette-input"]')
      .element as HTMLInputElement;
    const seen: string[] = [];
    input.addEventListener("keydown", (event) => seen.push(event.key));

    await typeQuery(wrapper, "bohemian");
    // the synthetic Home that highlights the top hit for enter to open
    expect(seen).toContain("Home");

    const blurSpy = vi.spyOn(input, "blur");
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(blurSpy).not.toHaveBeenCalled();
    expect(seen).toContain("Enter");

    wrapper.unmount();
  });

  it("lets enter play a live source that loads after a reopen", async () => {
    state.storeMock.activePlayerId = "p1";
    // the real listbox, so the highlight and enter run as in the app
    const wrapper = mountWithRealList();
    // vue ignores a handler attached in the same instant as the event, and the
    // clock is frozen here
    const settleClock = () => vi.advanceTimersByTime(1);
    const pressEnter = async () => {
      wrapper
        .get('[data-slot="command-input"]')
        .element.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        );
      await flushPromises();
    };
    useCommandCenter().open();
    await flushPromises();
    await wrapper.get('[data-slot="command-input"]').setValue("record");
    await pressEnter();

    useCommandCenter().close();
    await flushPromises();
    useCommandCenter().open();
    await flushPromises();
    settleClock();
    // the list loads only once the palette is open again
    state.liveSources = [playerSource({ id: "phono", name: "Record player" })];
    await flushPromises();
    settleClock();

    await pressEnter();
    expect(state.startLiveSourceSpy).toHaveBeenCalledWith(
      "p1",
      state.liveSources[0],
    );

    wrapper.unmount();
  });

  it("keeps the search when the palette closes", async () => {
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();

    await typeQuery(wrapper, "bohemian");
    useCommandCenter().close();
    await flushPromises();

    // the search is not reset on close, so it is there on the next open
    expect(state.searchSpy).not.toHaveBeenCalledWith("");
    expect(state.storeMock.dialogActive).toBe(false);

    wrapper.unmount();
  });
});

describe("CommandCenter AI search", () => {
  const TYPED = "the theme song of Titanic";
  const HEART: AISearchSuggestion = {
    media_type: MediaType.TRACK,
    name: "My Heart Will Go On",
    artist: "Céline Dion",
    search_query: "my heart will go on céline dion",
  };
  const SOUNDTRACK: AISearchSuggestion = {
    media_type: MediaType.ALBUM,
    name: "Titanic",
    artist: null,
    search_query: "titanic soundtrack",
  };

  const AI_INFO: AISearchInfo = {
    engine_name: "Gemini",
    media_types: [MediaType.TRACK, MediaType.ALBUM, MediaType.ARTIST],
  };

  async function openWithAi(mountWindow = mountPalette) {
    state.aiInfoSpy.mockResolvedValue(AI_INFO);
    const wrapper = mountWindow();
    useCommandCenter().open();
    await flushPromises();
    return wrapper;
  }

  function aiButtons(wrapper: ReturnType<typeof mountPalette>) {
    return wrapper.findAll('button[title="ai_search_button_tooltip(Gemini)"]');
  }

  function inputText(wrapper: ReturnType<typeof mountPalette>) {
    return wrapper.get<HTMLInputElement>('[data-testid="palette-input"]')
      .element.value;
  }

  function aiLine(wrapper: ReturnType<typeof mountPalette>) {
    return wrapper.find('[data-testid="ai-search-line"]');
  }

  function aiHint(wrapper: ReturnType<typeof mountPalette>) {
    return wrapper.find('[data-testid="ai-search-hint"]');
  }

  function lineButton(wrapper: ReturnType<typeof mountPalette>, text: string) {
    const button = aiLine(wrapper)
      .findAll("button")
      .find((candidate) => candidate.text() === text);
    expect(button, `AI line button "${text}"`).toBeDefined();
    return button!;
  }

  /** Search for a text and ask the AI from the line below the results. */
  async function searchWithAi(wrapper: ReturnType<typeof mountPalette>) {
    await typeQuery(wrapper, TYPED);
    await askAi(wrapper);
  }

  async function askAi(wrapper: ReturnType<typeof mountPalette>) {
    await aiHint(wrapper).get("button").trigger("click");
    await flushPromises();
  }

  it.each<[string, () => void]>([
    ["there is no AI service", () => {}],
    [
      "the server gives an error",
      () => state.aiInfoSpy.mockRejectedValue(new Error("Invalid command")),
    ],
    [
      "the user is a party guest",
      () => {
        state.aiInfoSpy.mockResolvedValue(AI_INFO);
        state.isPartyGuest = true;
      },
    ],
  ])("shows nothing about AI when %s", async (_, prepare) => {
    prepare();
    const wrapper = mountPalette();
    useCommandCenter().open();
    await flushPromises();
    await typeQuery(wrapper, "nothing matches this");

    expect(wrapper.text()).toContain("no_content");
    expect(wrapper.html()).not.toContain("ai_search");

    wrapper.unmount();
  });

  it("names the AI service on its only button and never asks it by itself", async () => {
    const wrapper = await openWithAi();
    expect(aiButtons(wrapper)).toHaveLength(0);

    await typeQuery(wrapper, "ab");
    expect(aiButtons(wrapper)).toHaveLength(1);
    expect(aiHint(wrapper).get("button").text()).toBe("ai_search_button");
    expect(state.aiSuggestionsSpy).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  it.each([MediaType.PLAYLIST, MediaType.GENRE])(
    "offers no AI for %s, which it can not suggest",
    async (mediaType) => {
      state.aiInfoSpy.mockResolvedValue(AI_INFO);
      const wrapper = mountPalette();
      useCommandCenter().open({
        query: "nothing matches this",
        mediaTypes: [mediaType],
      });
      await flushPromises();
      expect(wrapper.text()).toContain("no_content");
      expect(aiButtons(wrapper)).toHaveLength(0);
      expect(aiHint(wrapper).exists()).toBe(false);

      await chooseFilter(wrapper, "tracks");
      expect(aiHint(wrapper).exists()).toBe(true);

      wrapper.unmount();
    },
  );

  it("searches for the first suggestion and offers the others", async () => {
    state.resultsByType[MediaType.TRACK] = [makeTrack("t1", "Track 1")];
    state.aiSuggestionsSpy.mockResolvedValue([HEART, SOUNDTRACK]);
    const wrapper = await openWithAi();

    await searchWithAi(wrapper);

    expect(state.aiSuggestionsSpy).toHaveBeenCalledExactlyOnceWith(TYPED, [
      MediaType.TRACK,
    ]);
    expect(inputText(wrapper)).toBe(TYPED);
    expect(state.searchSpy).toHaveBeenLastCalledWith(HEART.search_query);
    expect(trackRowCount(wrapper)).toBe(1);
    expect(aiLine(wrapper).text()).toContain(
      "ai_search_searched_for(My Heart Will Go On, Céline Dion)",
    );
    expect(
      aiLine(wrapper)
        .findAll("button")
        .map((button) => button.text()),
    ).toEqual(["Titanic", `ai_search_instead(${TYPED})`]);
    // the results of the AI's own search get no second offer
    expect(aiHint(wrapper).exists()).toBe(false);
    expect(state.playBtnSpy).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  it.each<[string, (wrapper: ReturnType<typeof mountPalette>) => unknown]>([
    ["another filter", (wrapper) => chooseFilter(wrapper, "searchtype_all")],
    [
      "a reopen",
      async () => {
        useCommandCenter().close();
        await flushPromises();
        useCommandCenter().open();
        await flushPromises();
      },
    ],
  ])("keeps the results of the AI after %s", async (_, change) => {
    state.resultsByType[MediaType.TRACK] = [makeTrack("t1", "Track 1")];
    state.aiSuggestionsSpy.mockResolvedValue([HEART]);
    const wrapper = await openWithAi();
    await searchWithAi(wrapper);

    await change(wrapper);

    expect(aiLine(wrapper).text()).toContain("ai_search_searched_for");
    await itemByText(wrapper, "Track 1").trigger("click");
    expect(state.prefs["search.recent"]).toEqual([HEART.search_query]);

    wrapper.unmount();
  });

  it("sends the media type of the chosen chip and leaves the chip as it is", async () => {
    state.aiSuggestionsSpy.mockResolvedValue([HEART]);
    state.aiInfoSpy.mockResolvedValue(AI_INFO);
    const wrapper = mountPalette();
    useCommandCenter().open({ mediaTypes: [MediaType.ALBUM] });
    await flushPromises();

    await searchWithAi(wrapper);

    expect(state.aiSuggestionsSpy).toHaveBeenCalledWith(TYPED, [
      MediaType.ALBUM,
    ]);
    expect(
      wrapper.get('.command-center-chip[aria-pressed="true"]').text(),
    ).toBe("albums");

    wrapper.unmount();
  });

  it("searches for another suggestion from its button", async () => {
    state.aiSuggestionsSpy.mockResolvedValue([HEART, SOUNDTRACK]);
    const wrapper = await openWithAi();
    await searchWithAi(wrapper);

    await lineButton(wrapper, "Titanic").trigger("click");
    await flushPromises();

    expect(inputText(wrapper)).toBe(TYPED);
    expect(state.searchSpy).toHaveBeenLastCalledWith(SOUNDTRACK.search_query);
    expect(aiLine(wrapper).text()).toContain("ai_search_searched_for(Titanic)");
    expect(
      lineButton(wrapper, "My Heart Will Go On, Céline Dion").exists(),
    ).toBe(true);
    expect(state.aiSuggestionsSpy).toHaveBeenCalledOnce();

    wrapper.unmount();
  });

  it.each<[string, (wrapper: ReturnType<typeof mountPalette>) => unknown]>([
    [
      "its button",
      (wrapper) =>
        lineButton(wrapper, `ai_search_instead(${TYPED})`).trigger("click"),
    ],
    ["the search button", submitSearch],
  ])("goes back to the typed text with %s", async (_, goBack) => {
    state.aiSuggestionsSpy.mockResolvedValue([HEART]);
    const wrapper = await openWithAi();
    await searchWithAi(wrapper);

    await goBack(wrapper);
    await flushPromises();

    expect(inputText(wrapper)).toBe(TYPED);
    expect(state.searchSpy).toHaveBeenLastCalledWith(TYPED);
    expect(aiLine(wrapper).exists()).toBe(false);
    expect(aiHint(wrapper).exists()).toBe(true);

    wrapper.unmount();
  });

  it("says when the AI found nothing better or did not answer", async () => {
    const wrapper = await openWithAi();

    await searchWithAi(wrapper);
    expect(aiLine(wrapper).text()).toBe("ai_search_no_suggestion");
    expect(aiHint(wrapper).exists()).toBe(false);
    expect(inputText(wrapper)).toBe(TYPED);

    state.aiSuggestionsSpy.mockRejectedValue(new Error("timeout"));
    await searchWithAi(wrapper);
    expect(aiLine(wrapper).text()).toBe("ai_search_failed");
    expect(inputText(wrapper)).toBe(TYPED);

    wrapper.unmount();
  });

  it("offers to ask the AI again after a failure", async () => {
    state.aiSuggestionsSpy.mockRejectedValueOnce(new Error("timeout"));
    state.aiSuggestionsSpy.mockResolvedValue([HEART]);
    const wrapper = await openWithAi();
    await searchWithAi(wrapper);
    expect(aiLine(wrapper).text()).toBe("ai_search_failed");

    await askAi(wrapper);

    expect(state.aiSuggestionsSpy).toHaveBeenCalledTimes(2);
    expect(aiLine(wrapper).text()).toContain("ai_search_searched_for");
    expect(aiHint(wrapper).exists()).toBe(false);

    wrapper.unmount();
  });

  it("shows the server's own reason when the AI was not asked", async () => {
    const reason = "The AI engine is busy. Please try again in a minute.";
    state.aiSuggestionsSpy.mockRejectedValue(
      new ApiCommandError(reason, 21, reason),
    );
    const wrapper = await openWithAi();

    await searchWithAi(wrapper);
    expect(aiLine(wrapper).text()).toBe(reason);

    wrapper.unmount();
  });

  it("skips a suggestion that is too short to search for", async () => {
    state.aiSuggestionsSpy.mockResolvedValue([
      { ...HEART, name: "X", artist: null, search_query: "X" },
      SOUNDTRACK,
    ]);
    const wrapper = await openWithAi();

    await searchWithAi(wrapper);

    expect(state.searchSpy).toHaveBeenLastCalledWith(SOUNDTRACK.search_query);
    expect(aiLine(wrapper).get('[role="status"]').text()).toBe(
      "ai_search_searched_for(Titanic)",
    );

    wrapper.unmount();
  });

  it("announces the text of the AI line without its buttons", async () => {
    state.aiSuggestionsSpy.mockResolvedValue([HEART, SOUNDTRACK]);
    const wrapper = await openWithAi();
    await searchWithAi(wrapper);

    const status = aiLine(wrapper).get('[role="status"]');
    expect(status.text()).toContain("ai_search_searched_for");
    expect(status.findAll("button")).toHaveLength(0);

    wrapper.unmount();
  });

  describe("with the keyboard", () => {
    function searchBox(wrapper: ReturnType<typeof mountPalette>) {
      return wrapper.get<HTMLInputElement>('[data-slot="command-input"]');
    }

    /** Press a button that was reached with the tab key. */
    async function pressFocused(button: HTMLElement) {
      button.focus();
      expect(document.activeElement).toBe(button);
      button.click();
      await flushPromises();
    }

    /** The palette with the real listbox and the AI line in it. */
    async function openWithAiLine(
      answer = Promise.resolve([HEART, SOUNDTRACK]),
    ) {
      state.aiSuggestionsSpy.mockReturnValue(answer);
      const wrapper = await openWithAi(mountWithRealList);
      // vue ignores an event in the same instant its handler was attached
      vi.advanceTimersByTime(1);
      await searchBox(wrapper).setValue(TYPED);
      await submitSearch(wrapper);
      vi.advanceTimersByTime(1);
      await askAi(wrapper);
      return wrapper;
    }

    it.each(["Titanic", `ai_search_instead(${TYPED})`])(
      "puts the focus back in the search box after %s",
      async (label) => {
        const wrapper = await openWithAiLine();

        await pressFocused(lineButton(wrapper, label).element);

        expect(document.activeElement).toBe(searchBox(wrapper).element);

        wrapper.unmount();
      },
    );

    it("puts the focus back in the search box after the button below the results", async () => {
      state.aiSuggestionsSpy.mockResolvedValue([HEART]);
      const wrapper = await openWithAi(mountWithRealList);
      await searchBox(wrapper).setValue(TYPED);
      await submitSearch(wrapper);

      await pressFocused(aiHint(wrapper).get("button").element);

      expect(document.activeElement).toBe(searchBox(wrapper).element);
      expect(aiLine(wrapper).exists()).toBe(true);

      wrapper.unmount();
    });

    it("opens no older result with enter while the AI is asked", async () => {
      state.resultsByType[MediaType.TRACK] = [makeTrack("t1", "Track 1")];
      const answer = Promise.withResolvers<AISearchSuggestion[]>();
      const wrapper = await openWithAiLine(answer.promise);
      expect(wrapper.find("[data-highlighted]").exists()).toBe(true);

      await searchBox(wrapper).trigger("keydown", { key: "Enter" });
      expect(state.routerPush).not.toHaveBeenCalled();
      expect(aiLine(wrapper).text()).toBe("ai_search_asking");

      answer.resolve([HEART]);
      await flushPromises();
      await searchBox(wrapper).trigger("keydown", { key: "Enter" });
      expect(state.routerPush).toHaveBeenCalledOnce();

      wrapper.unmount();
    });

    it("leaves the focus alone after a tap, which does not focus the button", async () => {
      const wrapper = await openWithAiLine();
      (document.activeElement as HTMLElement | null)?.blur();

      lineButton(wrapper, "Titanic").element.click();
      await flushPromises();

      expect(document.activeElement).not.toBe(searchBox(wrapper).element);

      wrapper.unmount();
    });

    it.each(["of the AI line", "below the results"])(
      "keeps enter on a button %s away from the results",
      async (place) => {
        state.resultsByType[MediaType.TRACK] = [makeTrack("t1", "Track 1")];
        const wrapper = await openWithAiLine();
        if (place === "below the results") await submitSearch(wrapper);
        const button =
          place === "below the results"
            ? aiHint(wrapper).get("button")
            : lineButton(wrapper, "Titanic");
        expect(wrapper.find("[data-highlighted]").exists()).toBe(true);
        vi.advanceTimersByTime(1);

        const enter = new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
          cancelable: true,
        });
        button.element.dispatchEvent(enter);
        await flushPromises();

        // the browser turns an enter that nobody handled into a click
        expect(enter.defaultPrevented).toBe(false);
        expect(state.routerPush).not.toHaveBeenCalled();

        wrapper.unmount();
      },
    );
  });

  it("says that the AI is asked, also when the same text is searched again", async () => {
    const answer = Promise.withResolvers<AISearchSuggestion[]>();
    state.aiSuggestionsSpy.mockReturnValue(answer.promise);
    const wrapper = await openWithAi();
    await typeQuery(wrapper, TYPED);
    expect(wrapper.text()).toContain("no_content");

    await askAi(wrapper);
    await submitSearch(wrapper);

    expect(aiLine(wrapper).text()).toBe("ai_search_asking");
    expect(aiHint(wrapper).exists()).toBe(false);
    expect(wrapper.text()).not.toContain("no_content");
    expect(wrapper.get('[data-testid="command-list"]').classes()).toContain(
      "[&_[data-slot=command-group]]:opacity-40",
    );
    expect(state.searchSpy).toHaveBeenCalledExactlyOnceWith(TYPED);

    answer.resolve([HEART]);
    await flushPromises();
    expect(state.searchSpy).toHaveBeenLastCalledWith(HEART.search_query);

    wrapper.unmount();
  });

  it("drops an answer for an older text", async () => {
    const answer = Promise.withResolvers<AISearchSuggestion[]>();
    state.aiSuggestionsSpy.mockReturnValue(answer.promise);
    const wrapper = await openWithAi();
    await searchWithAi(wrapper);

    // an ordinary search does not wait for the AI
    state.resultsByType[MediaType.TRACK] = [makeTrack("t1", "Waterloo")];
    await typeQuery(wrapper, "abba");
    expect(state.searchSpy).toHaveBeenLastCalledWith("abba");
    expect(wrapper.text()).toContain("Waterloo");
    expect(aiHint(wrapper).exists()).toBe(true);

    answer.resolve([HEART]);
    await flushPromises();

    expect(inputText(wrapper)).toBe("abba");
    expect(aiLine(wrapper).exists()).toBe(false);
    expect(state.searchSpy).not.toHaveBeenCalledWith(HEART.search_query);

    wrapper.unmount();
  });

  it.each([0, 1, 50])(
    "offers the AI below the list after a search with %i results",
    async (count) => {
      state.resultsByType[MediaType.TRACK] = Array.from(
        { length: count },
        (_, i) => makeTrack(`t${i}`, `Track ${i}`),
      );
      const wrapper = await openWithAi();

      await typeQuery(wrapper, "track");

      // not in the list, where it would scroll out of view
      const list = wrapper.get('[data-testid="command-list"]').element;
      expect(aiHint(wrapper).element.previousElementSibling).toBe(list);
      expect(aiHint(wrapper).text()).toContain("ai_search_hint");

      wrapper.unmount();
    },
  );

  it("asks the AI from the button below the results", async () => {
    state.aiSuggestionsSpy.mockResolvedValue([HEART]);
    const wrapper = await openWithAi();
    await typeQuery(wrapper, TYPED);

    await aiHint(wrapper).get("button").trigger("click");
    await flushPromises();

    expect(state.searchSpy).toHaveBeenLastCalledWith(HEART.search_query);
    expect(aiLine(wrapper).exists()).toBe(true);
    expect(aiHint(wrapper).exists()).toBe(false);

    wrapper.unmount();
  });

  it("offers the AI only for a finished search", async () => {
    const wrapper = await openWithAi();
    // typed, not submitted
    await wrapper.get('[data-testid="palette-input"]').setValue("track");
    expect(aiHint(wrapper).exists()).toBe(false);

    state.loading.value = true;
    await submitSearch(wrapper);
    expect(aiHint(wrapper).exists()).toBe(false);

    state.loading.value = false;
    await flushPromises();
    expect(aiHint(wrapper).exists()).toBe(true);

    wrapper.unmount();
  });
});
