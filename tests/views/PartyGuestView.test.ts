import PartyQueueSection from "@/components/party/PartyQueueSection.vue";
import PartyResultItem from "@/components/party/PartyResultItem.vue";
import MediaSearch from "@/components/MediaSearch.vue";
import api from "@/plugins/api";
import {
  type Artist,
  MediaType,
  type PartyConfig,
  type Track,
} from "@/plugins/api/interfaces";
import PartyGuestView from "@/views/PartyGuestView.vue";
import guestSource from "@/views/PartyGuestView.vue?raw";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { toast } from "vue-sonner";
import { artist } from "../fixtures/artist";
import { styleBlocks } from "../styles/cascade";

// Views left mounted keep their listeners and watchers running into later tests
enableAutoUnmount(afterEach);

// Tracks live subscriptions the way the api does, so one that outlives the
// view stays listed here.
const events = vi.hoisted(() => {
  const listeners: unknown[] = [];
  return {
    listeners,
    subscribe: (_type: unknown, handler: unknown) => {
      listeners.push(handler);
      return () => {
        const index = listeners.indexOf(handler);
        if (index !== -1) listeners.splice(index, 1);
      };
    },
  };
});

const guest = vi.hoisted(() => ({
  startCountdown: vi.fn(() => vi.fn()),
  subscribeToEvents: vi.fn(() => vi.fn()),
}));

// shared so tests can enable skipping and switch the playing track
const skipState = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return {
    skipSongEnabled: ref(false),
    currentQueue: ref<unknown>(null),
  };
});

// shared so tests can turn on rate limiting and check the skip tokens
const rateState = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return {
    rateLimitingEnabled: ref(false),
    skipSongTokens: ref(0),
    consumeSkipSongToken: vi.fn(),
  };
});

// shared so tests can drill into an artist
const artistState = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return { selectedArtist: ref<Artist | null>(null) };
});

// shared so tests can set the party config before mounting the view
const partyConfig = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return { config: ref<PartyConfig | null>(null) };
});

vi.mock("@/plugins/api", () => ({
  default: {
    baseUrl: "",
    players: {},
    providers: {},
    queues: {},
    sendCommand: vi.fn().mockResolvedValue(null),
    subscribe: vi.fn(events.subscribe),
    getPlayerQueueItems: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("@/plugins/router", () => ({ default: {} }));
vi.mock("@/plugins/auth", () => ({ authManager: {}, default: {} }));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-sonner", () => ({
  toast: { error: vi.fn(), info: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

vi.mock("@/composables/usePartyConfig", () => ({
  usePartyConfig: () => ({
    config: partyConfig.config,
    fetchConfig: vi.fn().mockResolvedValue(null),
  }),
}));

vi.mock("@/composables/useRateLimiting", () => ({
  useRateLimiting: () => ({
    rateLimitingEnabled: rateState.rateLimitingEnabled,
    boostEnabled: ref(false),
    addQueueEnabled: ref(true),
    skipSongEnabled: skipState.skipSongEnabled,
    requestBadgeColor: ref("#2196F3"),
    boostBadgeColor: ref("#FF5722"),
    boostTokens: ref(0),
    addQueueTokens: ref(0),
    skipSongTokens: rateState.skipSongTokens,
    BOOST_MAX_TOKENS: 3,
    ADD_QUEUE_MAX_TOKENS: 3,
    nextTokenCountdown: ref(""),
    addQueueTokenCountdown: ref(""),
    skipTokenCountdown: ref(""),
    consumeBoostToken: vi.fn(),
    consumeAddQueueToken: vi.fn(),
    consumeSkipSongToken: rateState.consumeSkipSongToken,
    getTimeUntilNextToken: vi.fn(),
    getTimeUntilNextAddQueueToken: vi.fn(),
    getTimeUntilNextSkipToken: vi.fn(),
    configure: vi.fn(),
    startCountdown: guest.startCountdown,
  }),
}));

vi.mock("@/composables/guest/useGuestQueue", () => ({
  useGuestQueue: () => ({
    queueItems: ref([]),
    queueFetchOffset: ref(0),
    loadingMoreQueueItems: ref(false),
    partyQueueId: ref(null),
    currentQueue: skipState.currentQueue,
    currentQueueIndex: ref(0),
    fetchQueueItems: vi.fn(),
    handleQueueScroll: vi.fn(),
    subscribeToEvents: guest.subscribeToEvents,
  }),
}));

vi.mock("@/composables/guest/useGuestArtistTracks", () => ({
  useGuestArtistTracks: () => ({
    selectedArtist: artistState.selectedArtist,
    artistTracks: ref([]),
    loadingArtistTracks: ref(false),
    selectArtist: vi.fn(),
    clearArtistSelection: vi.fn(),
  }),
}));

/**
 * Records window listeners while a view runs.
 *
 * `stop()` restores the originals and returns the event types still attached,
 * which is what tells a removed listener apart from one added back afterwards.
 */
function trackWindowListeners() {
  const attached = new Map<unknown, string>();
  const { addEventListener, removeEventListener } = window;
  window.addEventListener = ((type: string, handler: never) => {
    attached.set(handler, type);
    return addEventListener.call(window, type, handler);
  }) as never;
  window.removeEventListener = ((type: string, handler: never) => {
    attached.delete(handler);
    return removeEventListener.call(window, type, handler);
  }) as never;
  return {
    stop: () => {
      Object.assign(window, { addEventListener, removeEventListener });
      return [...attached.values()];
    },
  };
}

function mountViewRaw() {
  return mount(PartyGuestView, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        MediaSearch: true,
        PartyListenIn: true,
        PartyQueueSection: true,
        PartyResultItem: true,
        PartyTokensBadge: true,
        Spinner: true,
        Button: { template: "<button><slot /></button>" },
      },
    },
  });
}

describe("PartyGuestView startup cleanup", () => {
  beforeEach(() => {
    events.listeners.length = 0;
    guest.startCountdown.mockClear();
    guest.subscribeToEvents.mockClear();
    vi.mocked(api.subscribe).mockClear();
  });

  afterEach(() => {
    vi.mocked(api.sendCommand).mockResolvedValue(null as never);
  });

  it("undoes everything it set up when the guest page is closed", async () => {
    const live = trackWindowListeners();
    const view = mountViewRaw();
    await flushPromises();
    // pin that the startup really ran, so the teardown assertions below mean
    // something
    expect(events.listeners.length).toBeGreaterThan(0);
    const [stopCountdown] = guest.startCountdown.mock.results.map(
      (result) => result.value,
    );
    const [stopQueueEvents] = guest.subscribeToEvents.mock.results.map(
      (result) => result.value,
    );

    view.unmount();
    const remaining = live.stop();

    expect(events.listeners).toHaveLength(0);
    expect(remaining).not.toContain("popstate");
    expect(stopCountdown).toHaveBeenCalled();
    expect(stopQueueEvents).toHaveBeenCalled();
  });

  it("stops partway through when closed while resolving the party player", async () => {
    // the startup pauses twice, and by this one the countdown and the back
    // handler are already up, so only the second half must be skipped
    let resolvePlayer: (playerId: string | null) => void = () => {};
    vi.mocked(api.sendCommand).mockReturnValue(
      new Promise<string | null>((resolve) => {
        resolvePlayer = resolve;
      }) as never,
    );
    const live = trackWindowListeners();
    const view = mountViewRaw();
    await flushPromises();
    const [stopCountdown] = guest.startCountdown.mock.results.map(
      (result) => result.value,
    );

    view.unmount();
    resolvePlayer(null);
    await flushPromises();
    const remaining = live.stop();

    // what the first half set up is torn down, and the second half never runs
    expect(stopCountdown).toHaveBeenCalled();
    expect(remaining).not.toContain("popstate");
    expect(guest.subscribeToEvents).not.toHaveBeenCalled();
    expect(events.listeners).toHaveLength(0);
  });

  it("sets nothing up when the guest page is closed while still loading", async () => {
    const live = trackWindowListeners();
    const view = mountViewRaw();

    view.unmount();
    await flushPromises();
    const remaining = live.stop();

    expect(events.listeners).toHaveLength(0);
    expect(remaining).not.toContain("popstate");
    expect(guest.startCountdown).not.toHaveBeenCalled();
    expect(guest.subscribeToEvents).not.toHaveBeenCalled();
  });
});

function trackFixture(): Track {
  return {
    item_id: "1",
    provider: "test",
    name: "Test Track",
    version: "",
    uri: "test://track/1",
    external_ids: [],
    is_playable: true,
    media_type: MediaType.TRACK,
    provider_mappings: [],
    metadata: {},
    duration: 180,
    artists: [],
    disc_number: 1,
    track_number: 1,
  } as unknown as Track;
}

describe("PartyGuestView requesting the same track again", () => {
  beforeEach(() => {
    partyConfig.config.value = null;
    vi.mocked(api.sendCommand).mockImplementation(async (command: unknown) =>
      command === "party/add_to_queue"
        ? { success: true, boosted: false, started_playback: false }
        : null,
    );
  });

  afterEach(() => {
    vi.mocked(api.sendCommand).mockResolvedValue(null as never);
  });

  it("keeps a track requestable after adding it when duplicates are allowed", async () => {
    partyConfig.config.value = {
      prevent_duplicate_tracks: false,
    } as unknown as PartyConfig;
    const view = mountViewRaw();
    await flushPromises();

    const track = trackFixture();
    view.findComponent(MediaSearch).vm.$emit("select", track);
    await flushPromises();

    let resultItem = view.findComponent(PartyResultItem);
    expect(resultItem.props("addedItems").has(track.uri)).toBe(false);

    resultItem.vm.$emit("addToQueue", track, "end");
    await flushPromises();

    resultItem = view.findComponent(PartyResultItem);
    expect(resultItem.props("addedItems").has(track.uri)).toBe(false);
  });

  it("marks a track as added after requesting it when duplicates are prevented", async () => {
    partyConfig.config.value = {
      prevent_duplicate_tracks: true,
    } as unknown as PartyConfig;
    const view = mountViewRaw();
    await flushPromises();

    const track = trackFixture();
    view.findComponent(MediaSearch).vm.$emit("select", track);
    await flushPromises();

    const resultItem = view.findComponent(PartyResultItem);
    resultItem.vm.$emit("addToQueue", track, "end");
    await flushPromises();

    expect(
      view.findComponent(PartyResultItem).props("addedItems").has(track.uri),
    ).toBe(true);
  });
  it("lets a guest request an added track again once duplicates are allowed", async () => {
    partyConfig.config.value = {
      prevent_duplicate_tracks: true,
    } as unknown as PartyConfig;
    const view = mountViewRaw();
    await flushPromises();

    const track = trackFixture();
    view.findComponent(MediaSearch).vm.$emit("select", track);
    await flushPromises();
    view.findComponent(PartyResultItem).vm.$emit("addToQueue", track, "end");
    await flushPromises();

    partyConfig.config.value = {
      prevent_duplicate_tracks: false,
    } as unknown as PartyConfig;
    await flushPromises();

    expect(
      view.findComponent(PartyResultItem).props("addedItems").has(track.uri),
    ).toBe(false);
  });
});

describe("PartyGuestView skip voting", () => {
  const playItem = (queueItemId: string) => {
    skipState.currentQueue.value = {
      current_item: { queue_item_id: queueItemId, extra_attributes: {} },
    };
  };

  beforeEach(() => {
    vi.mocked(toast.info).mockClear();
    vi.mocked(toast.success).mockClear();
    vi.mocked(api.sendCommand).mockClear();
    skipState.skipSongEnabled.value = true;
    partyConfig.config.value = {
      skip_votes_required: 2,
    } as unknown as PartyConfig;
    vi.mocked(api.sendCommand).mockImplementation(async (command: unknown) =>
      command === "party/skip"
        ? {
            success: true,
            skipped: false,
            vote_counted: true,
            song_changed: false,
            votes: 1,
            votes_required: 2,
          }
        : null,
    );
  });

  afterEach(() => {
    rateState.rateLimitingEnabled.value = false;
    rateState.skipSongTokens.value = 0;
    rateState.consumeSkipSongToken.mockClear();
    skipState.skipSongEnabled.value = false;
    skipState.currentQueue.value = null;
    partyConfig.config.value = null;
    vi.mocked(api.sendCommand).mockResolvedValue(null as never);
  });

  it("does not vote before the playing track is known", async () => {
    const view = mountViewRaw();
    await flushPromises();

    const section = view.findComponent(PartyQueueSection);
    expect(section.props("hasCurrentItem")).toBe(false);
    section.vm.$emit("skip");
    await flushPromises();

    expect(api.sendCommand).not.toHaveBeenCalledWith(
      "party/skip",
      expect.anything(),
    );
  });

  it("tells the server which track the guest voted on", async () => {
    playItem("item_a");
    const view = mountViewRaw();
    await flushPromises();

    view.findComponent(PartyQueueSection).vm.$emit("skip");
    await flushPromises();

    expect(api.sendCommand).toHaveBeenCalledWith("party/skip", {
      queue_item_id: "item_a",
    });
  });

  it("does not count a vote for a track that already changed", async () => {
    vi.mocked(api.sendCommand).mockImplementation(async (command: unknown) =>
      command === "party/skip"
        ? {
            success: true,
            skipped: false,
            vote_counted: false,
            song_changed: true,
            votes: 0,
            votes_required: 2,
          }
        : null,
    );
    playItem("item_a");
    const view = mountViewRaw();
    await flushPromises();

    view.findComponent(PartyQueueSection).vm.$emit("skip");
    await flushPromises();

    expect(toast.info).toHaveBeenCalledWith(
      "providers.party.guest_page.skip_song_changed",
    );
    expect(view.findComponent(PartyQueueSection).props("hasVotedToSkip")).toBe(
      false,
    );
  });

  it("lets a guest vote again when the server drops the votes", async () => {
    playItem("item_a");
    const view = mountViewRaw();
    await flushPromises();

    view.findComponent(PartyQueueSection).vm.$emit("skip");
    await flushPromises();
    // the server stores the tally on the playing item
    skipState.currentQueue.value = {
      current_item: {
        queue_item_id: "item_a",
        extra_attributes: { party_skip_votes: 1 },
      },
    };
    await flushPromises();
    expect(view.findComponent(PartyQueueSection).props("hasVotedToSkip")).toBe(
      true,
    );

    // a reload of the Party plugin removes the tally while the track keeps playing
    playItem("item_a");
    await flushPromises();

    expect(view.findComponent(PartyQueueSection).props("hasVotedToSkip")).toBe(
      false,
    );
  });

  it("keeps the vote while the tally has not arrived yet", async () => {
    playItem("item_a");
    const view = mountViewRaw();
    await flushPromises();

    view.findComponent(PartyQueueSection).vm.$emit("skip");
    await flushPromises();

    expect(view.findComponent(PartyQueueSection).props("hasVotedToSkip")).toBe(
      true,
    );
  });

  it("lets a guest vote again when a voted track plays again", async () => {
    playItem("item_a");
    const view = mountViewRaw();
    await flushPromises();

    view.findComponent(PartyQueueSection).vm.$emit("skip");
    await flushPromises();
    expect(view.findComponent(PartyQueueSection).props("hasVotedToSkip")).toBe(
      true,
    );

    playItem("item_b");
    await flushPromises();
    playItem("item_a");
    await flushPromises();

    expect(view.findComponent(PartyQueueSection).props("hasVotedToSkip")).toBe(
      false,
    );
  });

  describe("with rate limiting", () => {
    const skipResult = (result: Record<string, unknown>) =>
      vi.mocked(api.sendCommand).mockImplementation(async (command: unknown) =>
        command === "party/skip"
          ? {
              success: true,
              skipped: false,
              vote_counted: true,
              song_changed: false,
              votes: 1,
              votes_required: 2,
              ...result,
            }
          : null,
      );
    const skipCalls = () =>
      vi
        .mocked(api.sendCommand)
        .mock.calls.filter(([command]) => command === "party/skip").length;

    beforeEach(() => {
      rateState.rateLimitingEnabled.value = true;
      rateState.skipSongTokens.value = 1;
    });

    it("uses one token for a newly counted vote", async () => {
      skipResult({});
      playItem("item_a");
      const view = mountViewRaw();
      await flushPromises();

      view.findComponent(PartyQueueSection).vm.$emit("skip");
      await flushPromises();

      expect(rateState.consumeSkipSongToken).toHaveBeenCalledTimes(1);
    });

    it("uses no token for a vote that was already counted", async () => {
      skipResult({ vote_counted: false });
      playItem("item_a");
      const view = mountViewRaw();
      await flushPromises();

      view.findComponent(PartyQueueSection).vm.$emit("skip");
      await flushPromises();

      expect(rateState.consumeSkipSongToken).not.toHaveBeenCalled();
    });

    it("does not vote without a skip token", async () => {
      rateState.skipSongTokens.value = 0;
      playItem("item_a");
      const view = mountViewRaw();
      await flushPromises();

      view.findComponent(PartyQueueSection).vm.$emit("skip");
      await flushPromises();

      expect(skipCalls()).toBe(0);
    });
  });
});

// happy-dom does no layout, so these pin the classes the spacing is built
// from; the resulting gaps were measured in a real browser
describe("PartyGuestView section spacing", () => {
  beforeEach(() => {
    artistState.selectedArtist.value = null;
  });

  it("spaces an artist's tracks from the search", () => {
    artistState.selectedArtist.value = artist({ name: "Kylie Minogue" });

    const view = mountViewRaw();

    expect(view.get(".results-section").classes()).toContain("mt-4");
  });

  it("spaces a picked track from the search and sizes it to its card", async () => {
    const view = mountViewRaw();
    await flushPromises();

    view.findComponent(MediaSearch).vm.$emit("select", trackFixture());
    await flushPromises();

    const picked = view.get(".picked-track-section");
    expect(picked.classes()).toContain("mt-4");
    expect(picked.classes()).toContain("flex-none");
  });

  // the results open 1rem below the search, so the header has to keep the same
  // 1rem under it at every width or the bar sits off-centre between the two
  it("keeps the section header's bottom margin at every width", () => {
    const styles = document.createElement("style");
    styles.textContent = styleBlocks(guestSource).join("\n");
    document.head.appendChild(styles);

    const margins = [...(styles.sheet?.cssRules ?? [])]
      .flatMap((rule) =>
        rule instanceof CSSMediaRule ? [...rule.cssRules] : [rule],
      )
      .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
      .filter((rule) => rule.selectorText === ".section-header")
      .map((rule) => rule.style.getPropertyValue("margin-bottom"))
      .filter((margin) => margin !== "");
    styles.remove();

    expect(margins).toEqual(["1rem"]);
  });
});
