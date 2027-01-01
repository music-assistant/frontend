import { EMPTY_COLOR_PALETTE } from "@/helpers/utils";
import BookmarkDialog from "@/components/BookmarkDialog.vue";
import LyricsViewer from "@/components/LyricsViewer.vue";
import MenuItemIcon from "@/components/MenuItemIcon.vue";
import type { ContextMenuItem } from "@/helpers/context_menu_item";
import { useLyricsOffset } from "@/composables/lyrics/useLyricsOffset";
import { registerPlayerClock } from "@/helpers/playerClock";
import PlayerFullscreen from "@/layouts/default/PlayerOSD/PlayerFullscreen.vue";
import QueueBookmarkRow from "@/layouts/default/PlayerOSD/QueueBookmarkRow.vue";
import RepeatBtn from "@/layouts/default/PlayerOSD/PlayerControlBtn/RepeatBtn.vue";
import ShuffleBtn from "@/layouts/default/PlayerOSD/PlayerControlBtn/ShuffleBtn.vue";
import SkipBtn from "@/layouts/default/PlayerOSD/PlayerControlBtn/SkipBtn.vue";
import type { MusicAssistantApi } from "@/plugins/api";
import {
  MediaType,
  type MediaItemLyrics,
  PlaybackState,
  PlayerFeature,
  ProviderFeature,
} from "@/plugins/api/interfaces";
import {
  flushPromises,
  mount,
  shallowMount,
  type VueWrapper,
} from "@vue/test-utils";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { h, nextTick } from "vue";
import { toast } from "vue-sonner";
import { providerInstance } from "../fixtures/providerInstance";

// Only the fields the lyrics clock and its gate read are mocked; the elapsed
// time resolver reaches the queue through the player's active_source, so both
// the api and the store are seeded.
vi.mock("@/plugins/api", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  const api = reactive({
    players: {},
    queues: {},
    queueElapsedTime: {},
    // the menu's ai dj entry derives availability from the provider list
    providers: {},
    subscribe: vi.fn(() => vi.fn()),
    subscribe_multi: vi.fn(() => vi.fn()),
    getTrackLyrics: vi
      .fn<MusicAssistantApi["getTrackLyrics"]>()
      .mockResolvedValue([null, null]),
    getTrackWordLyrics: vi
      .fn<MusicAssistantApi["getTrackWordLyrics"]>()
      .mockResolvedValue(null),
    getPodcastEpisodeTranscript: vi
      .fn<MusicAssistantApi["getPodcastEpisodeTranscript"]>()
      .mockResolvedValue([null, null]),
    playerCommandSeek: vi.fn<MusicAssistantApi["playerCommandSeek"]>(),
    playMedia: vi.fn<MusicAssistantApi["playMedia"]>(),
    getBookmarks: vi.fn<MusicAssistantApi["getBookmarks"]>(),
    setBookmark: vi.fn<MusicAssistantApi["setBookmark"]>(),
  });
  return { api, default: api };
});

vi.mock("@/plugins/store", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  return {
    store: reactive({
      activePlayer: undefined,
      activePlayerQueue: undefined,
      curQueueItem: undefined,
      showFullscreenPlayer: false,
      showPlayersMenu: false,
      showQueueItems: false,
      enabledPlugins: new Set<string>(),
    }),
  };
});

// signed in as a member
vi.mock("@/plugins/auth", async () => {
  const { BUILTIN_ROLE_SCOPES, scopeChecker } =
    await import("../fixtures/scopes");
  return {
    authManager: {
      hasScope: vi.fn(scopeChecker(BUILTIN_ROLE_SCOPES.user)),
      isDashboardViewer: () => false,
    },
  };
});

vi.mock("@/composables/useServerTime", () => ({
  // Date.now() is intentional here: the highlight test advances fake wall time.
  serverNow: () => Date.now() / 1000,
}));

// The queue list and the waveform are unrelated to the lyrics clock and pull in
// their own scrolling/loading machinery.
vi.mock("@/layouts/default/PlayerOSD/useFullscreenQueue", async () => {
  const { computed, ref: vueRef } =
    await vi.importActual<typeof import("vue")>("vue");
  const { store } = await import("@/plugins/store");
  const api = (await import("@/plugins/api")).default;
  return {
    useFullscreenQueue: () => ({
      queueScrollRef: vueRef(null),
      virtualRows: computed(() => {
        const item = store.curQueueItem;
        if (!item) return [];
        return [
          {
            index: 0,
            vItem: { start: 0 },
            state: "playing",
            item,
            divider: null,
          },
        ];
      }),
      totalItems: computed(() => (store.curQueueItem ? 1 : 0)),
      upNextCount: computed(() => 0),
      hasAutoplayItems: computed(() => false),
      playingFrom: computed(() => []),
      queueEnded: computed(() => false),
      totalSize: computed(() => 0),
      measureRow: vi.fn(),
      playerActive: computed(() => false),
      hoveredMarqueeSync: vueRef(undefined),
      requestBadgeColor: computed(() => ""),
      boostBadgeColor: computed(() => ""),
      queueTitleFontSize: computed(() => "1em"),
      queueSubtitleFontSize: computed(() => "1em"),
      openQueueItemMenu: vi.fn(),
      chapterClicked: vi.fn((_item: unknown, chapter: { start: number }) => {
        const player = (store as unknown as TestStore).activePlayer;
        if (player) {
          api.playerCommandSeek(player.player_id, chapter.start);
        }
      }),
      startItemDrag: vi.fn(),
      draggingIndex: vueRef(undefined),
      isDragging: vueRef(false),
      draggedItem: vueRef(undefined),
      ghostY: vueRef(0),
      rowOffset: () => 0,
    }),
  };
});

vi.mock("@/composables/useActiveTrackWaveform", async () => {
  const { ref: vueRef } = await vi.importActual<typeof import("vue")>("vue");
  return {
    useActiveTrackWaveform: () => ({ waveformBins: vueRef(undefined) }),
  };
});

const themeIsDark = vi.hoisted(() => ({ value: true }));

vi.mock("@/composables/useThemePreference", () => ({
  isDark: themeIsDark,
}));

vi.mock("@/plugins/router", () => ({ default: { push: vi.fn() } }));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-sonner", () => ({ toast: { success: vi.fn() } }));

vi.mock("@/helpers/players", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/helpers/players")>()),
  getPlayerDisplayName: (player: { name: string }) => player.name,
  getPlayerName: (player: { name: string }) => player.name,
}));

// the overflow menu is handed to the app-wide context menu over the event bus,
// which is where a test can read the entries it was built with
vi.mock("@/plugins/eventbus", () => ({
  eventbus: { emit: vi.fn(), on: vi.fn(), off: vi.fn() },
}));

const NOW = 1_700_000_000;
const QUEUE_ID = "q1";
const TITLE = '[data-testid="now-playing-title"]';
const SUBTITLE = '[data-testid="now-playing-subtitle"]';

interface Chapter {
  position: number;
  name: string;
  start: number;
  end: number | null;
}

interface TestStore {
  activePlayer?: {
    player_id: string;
    active_source?: string;
    name?: string;
    group_members?: string[];
    source_list?: unknown[];
    sound_mode_list?: unknown[];
    supported_features?: PlayerFeature[];
    playback_state?: PlaybackState;
    current_media?: {
      media_type?: MediaType;
      title?: string | null;
      artist?: string | null;
      album?: string | null;
      duration?: number | null;
      elapsed_time?: number | null;
      elapsed_time_last_updated?: number | null;
      queue_item_id?: string | null;
    };
  };
  activePlayerQueue?: {
    queue_id: string;
    state: PlaybackState;
    active: boolean;
  };
  curQueueItem?: {
    queue_item_id?: string;
    name?: string;
    media_item?: {
      item_id?: string;
      provider?: string;
      media_type: MediaType;
      metadata?: {
        chapters?: Chapter[];
        has_transcript?: boolean | null;
        lyrics?: string | null;
        lrc_lyrics?: string | null;
        word_lyrics?: MediaItemLyrics[] | null;
      };
      provider_mappings?: { provider_instance: string; item_id: string }[];
    };
    streamdetails?: { provider: string; item_id: string };
  };
  showFullscreenPlayer: boolean;
  showPlayersMenu: boolean;
  showQueueItems: boolean;
}

interface TestApi {
  getPodcastEpisodeTranscript: ReturnType<typeof vi.fn>;
  queues: Record<
    string,
    { queue_id: string; state: PlaybackState; active: boolean }
  >;
  queueElapsedTime: Record<
    string,
    { elapsed_time?: number; elapsed_time_last_updated?: number }
  >;
}

let wrapper: VueWrapper | undefined;

/** Put a playing queue on the active player, the way the store reports one. */
async function seedPlayingQueue(): Promise<void> {
  const { store } = await import("@/plugins/store");
  const api = (await import("@/plugins/api")).default;
  const testStore = store as unknown as TestStore;
  const testApi = api as unknown as TestApi;

  testApi.queues[QUEUE_ID] = {
    queue_id: QUEUE_ID,
    state: PlaybackState.PLAYING,
    active: true,
  };
  testApi.queueElapsedTime[QUEUE_ID] = {
    elapsed_time: 10,
    elapsed_time_last_updated: NOW,
  };
  testStore.activePlayer = {
    player_id: "p1",
    active_source: QUEUE_ID,
    group_members: [],
    playback_state: PlaybackState.PLAYING,
    current_media: {
      media_type: MediaType.AUDIOBOOK,
      title: "Book",
      queue_item_id: "item-1",
    },
  };
  testStore.curQueueItem = {
    queue_item_id: "item-1",
    media_item: {
      media_type: MediaType.AUDIOBOOK,
      metadata: {
        chapters: [
          { position: 1, name: "First", start: 0, end: 60 },
          { position: 2, name: "Second", start: 60, end: 120 },
        ],
      },
      provider_mappings: [
        { provider_instance: "audiobookshelf--1", item_id: "book1" },
      ],
    },
  };
  testStore.activePlayerQueue = {
    queue_id: QUEUE_ID,
    state: PlaybackState.PLAYING,
    active: true,
  };
}

afterEach(async () => {
  wrapper?.unmount();
  wrapper = undefined;

  const { store } = await import("@/plugins/store");
  const api = (await import("@/plugins/api")).default;
  const testStore = store as unknown as TestStore;
  const testApi = api as unknown as TestApi;
  testStore.activePlayer = undefined;
  testStore.activePlayerQueue = undefined;
  testStore.showFullscreenPlayer = false;
  testStore.showPlayersMenu = false;
  testStore.showQueueItems = false;
  testStore.curQueueItem = undefined;
  testApi.queues = {};
  testApi.queueElapsedTime = {};
  testApi.getPodcastEpisodeTranscript.mockReset();
});

describe("PlayerFullscreen chapter queue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW * 1000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function mountChapterQueue(showQueueItems = true): Promise<VueWrapper> {
    await seedPlayingQueue();
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    testStore.showFullscreenPlayer = true;
    testStore.showQueueItems = showQueueItems;
    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
          // rendered, so its chapter and bookmark rows can be checked here
          QueueChapterList: false,
          MarqueeText: { template: "<span><slot /></span>" },
        },
      },
    });
    await nextTick();
    return wrapper;
  }

  it("highlights the active chapter and moves at the next boundary", async () => {
    const fullscreen = await mountChapterQueue();
    const chapters = fullscreen.findAll(".queue-chapter");
    expect(chapters).toHaveLength(2);
    expect(chapters[0].classes()).toContain("queue-chapter--active");
    expect(chapters[0].attributes("aria-current")).toBe("true");
    expect(chapters[1].attributes("aria-current")).toBeUndefined();

    await vi.advanceTimersByTimeAsync(51_000);
    await nextTick();
    expect(fullscreen.findAll(".queue-chapter")[1].classes()).toContain(
      "queue-chapter--active",
    );
    expect(
      fullscreen.findAll(".queue-chapter")[0].attributes("aria-current"),
    ).toBeUndefined();
  });

  it("titles the playing chapter above the book with the queue hidden", async () => {
    const fullscreen = await mountChapterQueue(false);
    expect(fullscreen.get(TITLE).text()).toBe("First");
    expect(fullscreen.get(SUBTITLE).text()).toBe("Book");

    await vi.advanceTimersByTimeAsync(51_000);
    await nextTick();
    expect(fullscreen.get(TITLE).text()).toBe("Second");
  });

  it("seeks to a chapter start without reloading the media", async () => {
    const fullscreen = await mountChapterQueue();
    const api = (await import("@/plugins/api")).default as unknown as {
      playerCommandSeek: ReturnType<typeof vi.fn>;
      playMedia: ReturnType<typeof vi.fn>;
    };
    api.playerCommandSeek.mockClear();
    api.playMedia.mockClear();

    await fullscreen.findAll(".queue-chapter")[1].trigger("click");

    expect(api.playerCommandSeek).toHaveBeenCalledWith("p1", 60);
    expect(api.playMedia).not.toHaveBeenCalled();
  });

  // a bookmark of another copy of the book does not fit the one playing; a new
  // one goes on the playing copy, kept by its provider where it can
  it.each([
    [[ProviderFeature.AUDIOBOOK_BOOKMARKS_EDIT], "Audiobookshelf"],
    [[], "Music Assistant"],
  ])(
    "lists the playing copy's bookmarks and adds one",
    async (features, storedIn) => {
      const api = (await import("@/plugins/api")).default as unknown as {
        providers: Record<string, unknown>;
        playerCommandSeek: ReturnType<typeof vi.fn>;
        getBookmarks: ReturnType<typeof vi.fn>;
        setBookmark: ReturnType<typeof vi.fn>;
      };
      api.providers = {
        "audiobookshelf--1": providerInstance({
          domain: "audiobookshelf",
          name: "Audiobookshelf",
          instance_id: "audiobookshelf--1",
          supported_features: features,
        }),
      };
      const bookmark = {
        name: "In the second",
        start: 90,
        provider_instance: "audiobookshelf--1",
        item_id: "book1",
        stored_by_music_assistant: false,
      };
      api.getBookmarks.mockResolvedValue([
        { ...bookmark, name: "In the first", start: 30 },
        bookmark,
        { ...bookmark, name: "Other copy", item_id: "dune.m4b" },
      ]);
      api.playerCommandSeek.mockClear();

      const fullscreen = await mountChapterQueue();
      // the stream details arrive once the copy to play is chosen
      const { store } = await import("@/plugins/store");
      const queueItem = (store as unknown as TestStore).curQueueItem!;
      queueItem.media_item!.item_id = "1";
      queueItem.media_item!.provider = "library";
      queueItem.streamdetails = {
        provider: "audiobookshelf--1",
        item_id: "book1",
      };
      await nextTick();
      expect(api.getBookmarks).toHaveBeenCalledWith(
        MediaType.AUDIOBOOK,
        "1",
        "library",
      );
      // the clock is faked here, so let the fetch settle through it
      await vi.advanceTimersByTimeAsync(0);
      await nextTick();
      // in order: the action to add one, each chapter and the bookmarks in it
      const rows = fullscreen.findAll(
        ".queue-chapter, queue-bookmark-row-stub",
      );
      expect(
        rows.map((x) =>
          x.classes("queue-chapter")
            ? [
                x.get(".queue-chapter__name").text(),
                x.get(".queue-chapter__time").text(),
              ]
            : [
                x.findComponent(QueueBookmarkRow).props("bookmark").name,
                x.findComponent(QueueBookmarkRow).props("inChapter"),
                x.findComponent(QueueBookmarkRow).props("bookmark").start,
              ],
        ),
      ).toEqual([
        // with the position it takes, and the bookmarks within their chapter
        ["add_bookmark", "00:10"],
        ["First", "00:00"],
        ["In the first", true, 30],
        ["Second", "01:00"],
        ["In the second", true, 90],
      ]);
      const bookmarkRows = fullscreen.findAllComponents(QueueBookmarkRow);
      // edits where the provider takes them, or Music Assistant keeps them
      expect(bookmarkRows.map((x) => x.props("editable"))).toEqual([
        features.length > 0,
        features.length > 0,
      ]);
      bookmarkRows[1].vm.$emit("seek");
      expect(api.playerCommandSeek).toHaveBeenCalledWith("p1", 90);

      const dialogs = () => fullscreen.findAllComponents(BookmarkDialog);
      const dialogTitled = (title: string) =>
        dialogs().find((x) => x.props("title") === title)!;
      bookmarkRows[1].vm.$emit("rename");
      await nextTick();
      expect(dialogTitled("rename_bookmark").props()).toMatchObject({
        open: true,
        initialName: "In the second",
      });

      // a new one goes on the playing copy, at the playing position
      await fullscreen.get('[data-testid="add-bookmark"]').trigger("click");
      const dialog = dialogTitled("add_bookmark");
      expect(dialog.props()).toMatchObject({
        open: true,
        initialName: "00:10",
        storedIn,
      });
      dialog.vm.$emit("save", "Arrakis");
      expect(api.setBookmark).toHaveBeenCalledWith(
        MediaType.AUDIOBOOK,
        "audiobookshelf--1",
        "book1",
        10,
        "Arrakis",
      );
      await vi.advanceTimersByTimeAsync(0);
      expect(toast.success).toHaveBeenCalledWith("bookmark_added");
      api.providers = {};
    },
  );

  // the chapters shown may be those of another copy, with other boundaries
  it("lists the bookmarks apart from the chapters of a book with several copies", async () => {
    const api = (await import("@/plugins/api")).default as unknown as {
      getBookmarks: ReturnType<typeof vi.fn>;
    };
    api.getBookmarks.mockResolvedValue([
      {
        name: "Arrakis",
        start: 90,
        provider_instance: "audiobookshelf--1",
        item_id: "book1",
        stored_by_music_assistant: false,
      },
    ]);
    const fullscreen = await mountChapterQueue();
    const { store } = await import("@/plugins/store");
    const queueItem = (store as unknown as TestStore).curQueueItem!;
    queueItem.media_item!.item_id = "1";
    queueItem.media_item!.provider = "library";
    queueItem.media_item!.provider_mappings!.push({
      provider_instance: "filesystem--1",
      item_id: "dune.m4b",
    });
    queueItem.streamdetails = {
      provider: "audiobookshelf--1",
      item_id: "book1",
    };
    await vi.advanceTimersByTimeAsync(0);
    await nextTick();

    expect(fullscreen.findAll(".queue-chapter").length).toBe(3);
    expect(
      fullscreen
        .findAllComponents(QueueBookmarkRow)
        .map((x) => [x.props("inChapter"), x.props("bookmark").start]),
    ).toEqual([[false, 90]]);
    // the position it takes, in the whole book as well
    await vi.advanceTimersByTimeAsync(60_000);
    await nextTick();
    expect(
      fullscreen
        .get('[data-testid="add-bookmark"] .queue-chapter__time')
        .text(),
    ).toBe("01:10");
  });
});

describe("PlayerFullscreen lyrics clock", () => {
  it("only enables the lyrics clock while the lyrics panel is on screen", async () => {
    await seedPlayingQueue();
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    testStore.curQueueItem = {
      queue_item_id: "item-1",
      media_item: {
        item_id: "track-1",
        provider: "library",
        media_type: MediaType.TRACK,
        metadata: { lyrics: "hello" },
      },
    };
    testStore.showFullscreenPlayer = true;

    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        mocks: { $vuetify: { display: { height: 900, mdAndUp: true } } },
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
        },
      },
    });
    await nextTick();
    const viewer = () => wrapper!.findComponent(LyricsViewer);

    // Open, but showing the queue rather than the lyrics.
    expect(viewer().exists()).toBe(false);

    // The lyrics toggle lives on a header button inside the dialog, which a
    // shallow mount does not render, so the panel is opened through the binding
    // that button drives.
    const vm = wrapper.vm as unknown as { showLyrics: boolean };
    vm.showLyrics = true;
    await nextTick();
    expect(viewer().props("active")).toBe(true);
    expect(viewer().props("position")).toBeUndefined();

    testStore.showFullscreenPlayer = false;
    await nextTick();
    expect(viewer().props("active")).toBe(false);
  });
});

describe("PlayerFullscreen lyrics lookup", () => {
  it("shows the line lyrics and the word lyrics the server finds", async () => {
    await seedPlayingQueue();
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    const api = (await import("@/plugins/api")).default;
    const wordLyrics: MediaItemLyrics[] = [
      { lines: [{ text: "hello", start: 1 }] },
    ];
    vi.mocked(api.getTrackLyrics).mockResolvedValueOnce([
      "hello",
      "[00:01.00]hello",
    ]);
    vi.mocked(api.getTrackWordLyrics).mockResolvedValueOnce(wordLyrics);
    testStore.curQueueItem = {
      queue_item_id: "item-1",
      media_item: {
        item_id: "track-1",
        media_type: MediaType.TRACK,
        metadata: {},
      },
    };
    testStore.showFullscreenPlayer = true;

    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        mocks: { $vuetify: { display: { height: 900, mdAndUp: true } } },
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
        },
      },
    });
    const vm = wrapper.vm as unknown as { showLyrics: boolean };
    vm.showLyrics = true;
    await flushPromises();

    const viewer = wrapper.findComponent(LyricsViewer);
    expect(viewer.props("lyrics")).toBe("hello");
    expect(viewer.props("lrcLyrics")).toBe("[00:01.00]hello");
    expect(viewer.props("wordLyrics")).toEqual(wordLyrics);
  });

  it("keeps line lyrics when the word lyrics request fails", async () => {
    await seedPlayingQueue();
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    const api = (await import("@/plugins/api")).default;
    vi.mocked(api.getTrackLyrics).mockResolvedValueOnce([
      "hello",
      "[00:01.00]hello",
    ]);
    vi.mocked(api.getTrackWordLyrics).mockRejectedValueOnce(
      new Error("word lookup failed"),
    );
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      testStore.curQueueItem = {
        queue_item_id: "item-1",
        media_item: {
          item_id: "track-1",
          media_type: MediaType.TRACK,
          metadata: {},
        },
      };
      testStore.showFullscreenPlayer = true;

      wrapper = shallowMount(PlayerFullscreen, {
        props: { colorPalette: EMPTY_COLOR_PALETTE },
        global: {
          mocks: { $vuetify: { display: { height: 900, mdAndUp: true } } },
          stubs: {
            PlayerFullscreenPanel: { template: "<div><slot /></div>" },
          },
        },
      });
      const vm = wrapper.vm as unknown as { showLyrics: boolean };
      vm.showLyrics = true;
      await flushPromises();

      const viewer = wrapper.findComponent(LyricsViewer);
      expect(viewer.props("lyrics")).toBe("hello");
      expect(viewer.props("lrcLyrics")).toBe("[00:01.00]hello");
      expect(viewer.props("wordLyrics")).toBeNull();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("requests missing word lyrics when the track already has line lyrics", async () => {
    await seedPlayingQueue();
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    const api = (await import("@/plugins/api")).default;
    vi.mocked(api.getTrackLyrics).mockClear();
    vi.mocked(api.getTrackWordLyrics).mockClear();
    let resolveWords!: (value: MediaItemLyrics[] | null) => void;
    vi.mocked(api.getTrackWordLyrics).mockImplementationOnce(
      () =>
        new Promise<MediaItemLyrics[] | null>((resolve) => {
          resolveWords = resolve;
        }),
    );
    const wordLyrics: MediaItemLyrics[] = [
      { lines: [{ text: "hello", start: 1 }] },
    ];
    testStore.curQueueItem = {
      queue_item_id: "item-1",
      media_item: {
        item_id: "track-1",
        media_type: MediaType.TRACK,
        metadata: { lyrics: "hello", lrc_lyrics: "[00:01.00]hello" },
      },
    };
    testStore.showFullscreenPlayer = true;

    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        mocks: { $vuetify: { display: { height: 900, mdAndUp: true } } },
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
        },
      },
    });
    const vm = wrapper.vm as unknown as { showLyrics: boolean };
    vm.showLyrics = true;
    await flushPromises();

    const viewer = wrapper.findComponent(LyricsViewer);
    expect(viewer.props("lyrics")).toBe("hello");
    expect(viewer.props("lrcLyrics")).toBe("[00:01.00]hello");
    expect(viewer.props("wordLyrics")).toBeNull();
    expect(api.getTrackLyrics).not.toHaveBeenCalled();
    expect(api.getTrackWordLyrics).toHaveBeenCalledTimes(1);

    resolveWords(wordLyrics);
    await flushPromises();
    expect(viewer.props("wordLyrics")).toEqual(wordLyrics);
  });
});

describe("PlayerFullscreen word clock", () => {
  it("marks word lyrics accurate only while this client has a registered clock", async () => {
    await seedPlayingQueue();
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    testStore.activePlayer = {
      ...testStore.activePlayer!,
      supported_features: [PlayerFeature.ACCURATE_TIME],
    };
    testStore.curQueueItem = {
      queue_item_id: "item-1",
      media_item: {
        item_id: "track-1",
        media_type: MediaType.TRACK,
        metadata: {
          lyrics: null,
          lrc_lyrics: "[00:01.00]hello",
          word_lyrics: [
            {
              lines: [
                {
                  text: "hello",
                  start: 1,
                  words: [{ text: "hello", start: 1, end: 2 }],
                },
              ],
            },
          ],
        },
      },
    };
    testStore.showFullscreenPlayer = true;

    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        mocks: { $vuetify: { display: { height: 900, mdAndUp: true } } },
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
        },
      },
    });
    await nextTick();
    const vm = wrapper.vm as unknown as { showLyrics: boolean };
    vm.showLyrics = true;
    await nextTick();
    const viewer = () => wrapper!.findComponent(LyricsViewer);

    expect(viewer().props("accurateTime")).toBe(false);

    const unregister = registerPlayerClock("p1", () => 12);
    await nextTick();
    expect(viewer().props("accurateTime")).toBe(true);

    unregister();
    await nextTick();
    expect(viewer().props("accurateTime")).toBe(false);
  });
});

describe("PlayerFullscreen transcript", () => {
  /** Open the fullscreen player on a podcast episode and let its lookups settle. */
  async function openEpisode(hasTranscript: boolean | null): Promise<void> {
    await seedPlayingQueue();
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    testStore.curQueueItem = {
      queue_item_id: "item-1",
      media_item: {
        item_id: "podcast-1:episode-1",
        provider: "pocketcasts--abc",
        media_type: MediaType.PODCAST_EPISODE,
        metadata: { has_transcript: hasTranscript },
      },
    };
    testStore.showFullscreenPlayer = true;

    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
        },
      },
    });
    await nextTick();
    await nextTick();
  }

  /** Move the queue's reported position to `seconds`. */
  async function seekQueue(seconds: number): Promise<void> {
    const api = (await import("@/plugins/api")).default;
    (api as unknown as TestApi).queueElapsedTime[QUEUE_ID] = {
      elapsed_time: seconds,
      elapsed_time_last_updated: NOW,
    };
  }

  it("asks for the transcript", async () => {
    const api = (await import("@/plugins/api")).default;
    const testApi = api as unknown as TestApi;
    testApi.getPodcastEpisodeTranscript.mockResolvedValue([null, null]);

    await openEpisode(null);

    expect(testApi.getPodcastEpisodeTranscript).toHaveBeenCalledWith(
      "podcast-1:episode-1",
      "pocketcasts--abc",
    );
  });

  it("skips an episode the provider says has no transcript", async () => {
    const api = (await import("@/plugins/api")).default;
    const testApi = api as unknown as TestApi;

    await openEpisode(false);

    expect(testApi.getPodcastEpisodeTranscript).not.toHaveBeenCalled();
  });

  describe("sync toggle", () => {
    beforeEach(async () => {
      // only the clock, so flushPromises can still let the transcript load
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(NOW * 1000);
      const api = (await import("@/plugins/api")).default;
      (api as unknown as TestApi).getPodcastEpisodeTranscript.mockResolvedValue(
        ["Hello", [{ start: 0, text: "Hello" }]],
      );
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("stops following playback while unlinked", async () => {
      await openEpisode(null);
      await flushPromises();
      const vm = wrapper!.vm as unknown as {
        showLyrics: boolean;
        toggleTranscriptSync: () => void;
      };
      vm.showLyrics = true;
      await nextTick();
      const viewer = () => wrapper!.findComponent(LyricsViewer);
      expect(viewer().props("syncDisabled")).toBe(false);

      vm.toggleTranscriptSync();
      await nextTick();
      expect(viewer().props("syncDisabled")).toBe(true);

      vm.toggleTranscriptSync();
      await nextTick();
      expect(viewer().props("syncDisabled")).toBe(false);
    });

    it("shifts the transcript back by the time spent unlinked, even with the panel closed", async () => {
      await openEpisode(null);
      await flushPromises();
      const vm = wrapper!.vm as unknown as { toggleTranscriptSync: () => void };
      const { offset } = useLyricsOffset();

      vm.toggleTranscriptSync();
      await seekQueue(40);
      vm.toggleTranscriptSync();

      expect(offset.value).toBe(-30);
    });
  });
});

describe("PlayerFullscreen lyrics offset", () => {
  /** Make `media_type` the current queue item, as a new entry in the queue. */
  async function playNext(queueItemId: string, mediaType: MediaType) {
    const { store } = await import("@/plugins/store");
    (store as unknown as TestStore).curQueueItem = {
      queue_item_id: queueItemId,
      media_item: { item_id: queueItemId, media_type: mediaType },
    };
    await nextTick();
  }

  it("keeps a track's offset for the next track and resets it around an episode", async () => {
    await playNext("track-1", MediaType.TRACK);
    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
    });
    // the offset is shared module state, so start from a known value
    const { offset, adjust, reset } = useLyricsOffset();
    reset();
    adjust(1.5);

    await playNext("track-2", MediaType.TRACK);
    expect(offset.value).toBe(1.5);

    await playNext("episode-1", MediaType.PODCAST_EPISODE);
    expect(offset.value).toBe(0);

    adjust(-90);
    await playNext("track-3", MediaType.TRACK);
    expect(offset.value).toBe(0);
  });
});

describe("PlayerFullscreen player select button", () => {
  async function mountFullscreenDialog(
    extraStubs: Record<string, unknown> = {},
  ): Promise<VueWrapper> {
    const { store } = await import("@/plugins/store");
    (store as unknown as TestStore).showFullscreenPlayer = true;

    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        // the button lives inside the dialog, which a shallow mount leaves empty
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
          ...extraStubs,
        },
      },
    });
    await nextTick();
    return wrapper;
  }

  it("opens the player list on top of the fullscreen player", async () => {
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    const fullscreen = await mountFullscreenDialog();

    await fullscreen.find("#fullscreen-player-select-button").trigger("click");

    expect(testStore.showPlayersMenu).toBe(true);
    expect(testStore.showFullscreenPlayer).toBe(true);
  });

  it("announces the player list panel it opens", async () => {
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    const fullscreen = await mountFullscreenDialog();
    const selectButton = fullscreen.get("#fullscreen-player-select-button");

    expect(selectButton.attributes("aria-haspopup")).toBe("dialog");
    expect(selectButton.attributes("aria-expanded")).toBe("false");
    // no player selected, so the label carries no trailing player name
    expect(selectButton.attributes("aria-label")).toBe("tooltip.select_player");

    testStore.showPlayersMenu = true;
    await nextTick();

    expect(selectButton.attributes("aria-expanded")).toBe("true");
  });

  it("names the selected player it opens the list from", async () => {
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    testStore.activePlayer = {
      player_id: "p1",
      name: "Kitchen",
      group_members: [],
    };
    const fullscreen = await mountFullscreenDialog();

    expect(
      fullscreen
        .get("#fullscreen-player-select-button")
        .attributes("aria-label"),
    ).toBe("tooltip.select_player: Kitchen");
  });

  // Rendered through the real Button so the variant classes actually go through
  // class-variance-authority; a stub would only echo back the class prop.
  it("renders as an overlay button", async () => {
    const fullscreen = await mountFullscreenDialog({ Button: false });
    const classes = fullscreen
      .get("#fullscreen-player-select-button")
      .classes();

    expect(classes).toContain("bg-overlay-muted");
    expect(classes).toContain("text-overlay-foreground");
  });
});

describe("PlayerFullscreen overlay buttons", () => {
  afterEach(() => {
    themeIsDark.value = true;
  });

  async function mountCard(): Promise<VueWrapper> {
    const { store } = await import("@/plugins/store");
    (store as unknown as TestStore).showFullscreenPlayer = true;

    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
        },
      },
    });
    await nextTick();
    return wrapper;
  }

  it("sets the dark overlay values in the dark theme", async () => {
    const card = (await mountCard()).get("[data-player-panel]");

    expect(card.attributes("style")).toContain("--overlay-fg: #ffffff");
  });

  it("mirrors the overlay buttons for dark text on a light palette", async () => {
    themeIsDark.value = false;

    const card = (await mountCard()).get("[data-player-panel]");

    expect(card.attributes("style")).toContain("--overlay-fg: #000000");
  });
});

describe("PlayerFullscreen overflow menu", () => {
  async function openOverflowMenu(mediaType: MediaType) {
    const { store } = await import("@/plugins/store");
    const { eventbus } = await import("@/plugins/eventbus");
    const testStore = store as unknown as TestStore;
    testStore.activePlayer = {
      player_id: "p1",
      group_members: [],
      source_list: [],
      sound_mode_list: [],
    };
    // a track sends the view looking for lyrics on the way past
    testStore.curQueueItem = {
      media_item: { media_type: mediaType, metadata: {} },
    };
    testStore.showFullscreenPlayer = true;

    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
        },
      },
    });
    await nextTick();

    const emit = vi.mocked(eventbus.emit);
    emit.mockClear();
    await wrapper.get('[aria-label="tooltip.more_options"]').trigger("click");

    // the bus is typed per event, so the payload only takes a shape here
    const calls = emit.mock.calls as unknown as [
      string,
      { items: ContextMenuItem[] },
    ][];
    const call = calls.find(([event]) => event === "contextmenu");
    if (!call) throw new Error("the overflow button opened no menu");
    return call[1].items;
  }

  // the playback speed is a per-item setting, so it only belongs to the
  // spoken-word content that carries one
  it.each([
    { mediaType: MediaType.AUDIOBOOK, offered: true },
    { mediaType: MediaType.PODCAST_EPISODE, offered: true },
    { mediaType: MediaType.TRACK, offered: false },
  ])("offers the playback speed for $mediaType: $offered", async (testCase) => {
    const labels = (await openOverflowMenu(testCase.mediaType)).map(
      (item) => item.label,
    );

    expect(labels.includes("change_playback_speed")).toBe(testCase.offered);
  });

  it("renders the overflow action icons without Vuetify", async () => {
    const items = await openOverflowMenu(MediaType.AUDIOBOOK);
    const icons = items.filter((item) => item.icon);
    const rendered = mount({
      render: () =>
        h(
          "div",
          icons.map((item) => h(MenuItemIcon, { icon: item.icon })),
        ),
    });

    expect(rendered.findAll("svg")).toHaveLength(icons.length);
    expect(rendered.find(".mdi").exists()).toBe(false);
    rendered.unmount();
  });
});

describe("PlayerFullscreen controls row", () => {
  async function mountControls(
    mediaType: MediaType,
    isWide: boolean,
  ): Promise<VueWrapper> {
    vi.stubGlobal("innerWidth", isWide ? 1024 : 400);
    window.dispatchEvent(new Event("resize"));
    // runs after the afterEach that restores the real width
    onTestFinished(() => {
      window.dispatchEvent(new Event("resize"));
    });

    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    testStore.activePlayer = { player_id: "p1", group_members: [] };
    testStore.curQueueItem = {
      media_item: { media_type: mediaType, metadata: {} },
    };
    testStore.showFullscreenPlayer = true;

    const fullscreen = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
        },
      },
    });
    wrapper = fullscreen;
    await nextTick();
    return fullscreen;
  }

  const sideSlots = (fullscreen: VueWrapper) =>
    fullscreen.findAll(".media-controls > .side-slot");

  it.each([true, false])(
    "puts skip back and forward in the side slots of an audiobook (wide: %s)",
    async (isWide) => {
      const fullscreen = await mountControls(MediaType.AUDIOBOOK, isWide);

      const skips = fullscreen.findAllComponents(SkipBtn);
      expect(skips.map((skip) => skip.props("direction"))).toEqual([
        "back",
        "forward",
      ]);
      expect(fullscreen.findComponent(ShuffleBtn).exists()).toBe(false);
      expect(fullscreen.findComponent(RepeatBtn).exists()).toBe(false);
    },
  );

  it("keeps shuffle and repeat for a track on a wide screen", async () => {
    const fullscreen = await mountControls(MediaType.TRACK, true);

    expect(fullscreen.findComponent(SkipBtn).exists()).toBe(false);
    expect(fullscreen.findComponent(ShuffleBtn).exists()).toBe(true);
    expect(fullscreen.findComponent(RepeatBtn).exists()).toBe(true);
  });

  // the empty slots hold their place so the other buttons sit where they do
  // for an audiobook
  it("keeps the side slots empty for a track on a narrow screen", async () => {
    const fullscreen = await mountControls(MediaType.TRACK, false);

    const slots = sideSlots(fullscreen);
    expect(slots).toHaveLength(2);
    expect(slots.every((slot) => slot.element.children.length === 0)).toBe(
      true,
    );
  });
});

describe("PlayerFullscreen source badge", () => {
  beforeEach(async () => {
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    testStore.activePlayer = undefined;
    testStore.activePlayerQueue = undefined;
    testStore.curQueueItem = undefined;
    // the queue panel replaces the details column below bp7, which is where
    // the badge and the album line live
    testStore.showQueueItems = false;
  });

  async function mountDetails(): Promise<VueWrapper> {
    const { store } = await import("@/plugins/store");
    (store as unknown as TestStore).showFullscreenPlayer = true;

    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
      global: {
        stubs: {
          PlayerFullscreenPanel: { template: "<div><slot /></div>" },
          // the title and album lines are the assertion targets, and a
          // default stub renders no slot content
          MarqueeText: { template: "<span><slot /></span>" },
        },
      },
    });
    await nextTick();
    return wrapper;
  }

  function albumLine(fullscreen: VueWrapper) {
    return fullscreen.findAll(SUBTITLE)[0];
  }

  it("keeps the radio station name in the album line", async () => {
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    testStore.activePlayer = {
      player_id: "p1",
      name: "Kitchen",
      group_members: [],
      current_media: {
        media_type: MediaType.RADIO,
        title: "Live track",
        artist: "Artist",
        // the server puts the station name here when there is no real album
        album: "Radio 538",
      },
    };

    const fullscreen = await mountDetails();

    expect(albumLine(fullscreen).exists()).toBe(true);
    expect(albumLine(fullscreen).text()).toContain("Radio 538");
  });

  it("leaves a real album on its line", async () => {
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    testStore.activePlayer = {
      player_id: "p1",
      name: "Kitchen",
      group_members: [],
      current_media: { title: "Song", artist: "Artist", album: "Album" },
    };

    const fullscreen = await mountDetails();

    expect(albumLine(fullscreen).text()).toContain("Album");
  });

  // this replaced the "External source active: {0}" caption, so the title has
  // to fall through to something rather than render blank
  it("falls back to the player name when an external source sends no metadata", async () => {
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    testStore.activePlayer = {
      player_id: "p1",
      name: "Kitchen",
      group_members: [],
      active_source: "line-in",
      source_list: [{ id: "line-in", name: "Line In" }],
    };

    const fullscreen = await mountDetails();

    expect(fullscreen.get(TITLE).text()).toBe("Kitchen");
  });
});

describe("PlayerFullscreen Escape key", () => {
  const pressEscape = (target: HTMLElement) =>
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );

  it("closes the player, except when pressed inside an open menu or popover", async () => {
    const { store } = await import("@/plugins/store");
    const testStore = store as unknown as TestStore;
    wrapper = shallowMount(PlayerFullscreen, {
      props: { colorPalette: EMPTY_COLOR_PALETTE },
    });
    testStore.showFullscreenPlayer = true;
    await nextTick();

    const menu = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => menu.remove());
    menu.setAttribute("data-dismissable-layer", "");

    pressEscape(menu);
    expect(testStore.showFullscreenPlayer).toBe(true);

    pressEscape(document.body);
    expect(testStore.showFullscreenPlayer).toBe(false);
  });
});
